import { assertEquals, assertRejects } from "@std/assert";
import type { getAdminClient } from "../_shared/supabaseClients.ts";
import type { WebhookScope } from "../_shared/facturapi/reconciliation/bindings.ts";
import type { WebhookEvent } from "./handler.ts";
import { refreshPendingFacturapiCancellations } from "../_shared/facturapi/reconciliation/pendingCancellations.ts";
import { synchronizeWebhook } from "./reconcile.ts";

type RecordData = Record<string, unknown>;
const scope: WebhookScope = {
  organizationId: "00000000-0000-4000-8000-000000000003",
  facturapiOrganizationId: "synthetic-facturapi-org",
  mode: "test",
};
const localId = "00000000-0000-4000-8000-000000000004";
const fiscalUuid = "00000000-0000-4000-8000-000000000005";
const initialTimestamp = "2026-11-29T12:00:00.000003+00:00";
const event: WebhookEvent = {
  id: "synthetic-event",
  type: "invoice.cancellation_status_updated",
  facturapiOrganizationId: scope.facturapiOrganizationId,
  livemode: false,
  invoiceId: "synthetic-cfdi",
  invoiceType: "I",
};

const localRow = {
  id: localId,
  organization_id: scope.organizationId,
  facturapi_invoice_id: event.invoiceId,
  facturapi_env: "test",
  cfdi_status: "stamped",
  cancellation_status: "pending",
  cfdi_uuid: fiscalUuid,
  updated_at: initialTimestamp,
};

function fakeDb(tableName: string, start: RecordData, cron = false) {
  let row = { ...start };
  const writes: RecordData[] = [];
  const objects: string[] = [];
  const finalized: RecordData[] = [];
  const builder = (patch?: RecordData, empty = false) => {
    const filters = new Map<string, unknown>();
    const query = {
      select: () => query,
      is(column: string, value: unknown) {
        filters.set(column, value);
        return query;
      },
      match(scope: RecordData) {
        for (const [column, value] of Object.entries(scope)) {
          filters.set(column, value);
        }
        return query;
      },
      or(_conditions: string) {
        return query;
      },
      not: (_key: string, _op: string, _value: unknown) => query,
      order: (_key: string, _options: unknown) => query,
      limit: (_size: number) =>
        Promise.resolve({ count: empty ? 0 : 1, error: null }),
      range: (_from: number, _to: number) =>
        Promise.resolve({ data: empty ? [] : [row], error: null }),
      eq(key: string, value: unknown) {
        filters.set(key, value);
        return query;
      },
      maybeSingle() {
        for (const [key, value] of filters) {
          if (row[key] !== value) {
            return Promise.resolve({ data: null, error: null });
          }
        }
        if (patch) {
          writes.push(patch);
          row = {
            ...row,
            ...patch,
            updated_at: "2026-11-29T12:00:01.000004+00:00",
          };
        }
        return Promise.resolve({ data: { ...row }, error: null });
      },
    };
    return query;
  };
  const admin = {
    storage: {
      from(bucket: string) {
        assertEquals(bucket, "cfdi-files");
        return {
          upload(path: string) {
            objects.push(path);
            return Promise.resolve({ error: null });
          },
        };
      },
    },
    rpc(name: string, params: RecordData) {
      assertEquals(name, "reconcile_stamping_invoice");
      assertEquals(params.p_invoice_id, row.id);
      finalized.push(params);
      row = { ...row, cfdi_status: "stamped" };
      return Promise.resolve({ error: null });
    },
    from(name: string) {
      if (cron && name !== tableName) {
        return { select: () => builder(undefined, true) };
      }
      assertEquals(name, tableName);
      return {
        select: () => builder(),
        update: (patch: RecordData) => builder(patch),
      };
    },
  } as unknown as ReturnType<typeof getAdminClient>;

  return {
    admin,
    writes,
    stored: () => objects,
    finalized: () => finalized,
    concurrentWrite: (patch: RecordData) => {
      row = { ...row, ...patch };
    },
  };
}

function fakeProvider(values: RecordData, onGet?: () => void) {
  let gets = 0;
  const doc = {
    id: event.invoiceId,
    type: "I",
    livemode: false,
    status: "canceled",
    cancellation_status: "accepted",
    uuid: fiscalUuid,
    external_id: localId,
    ...values,
  };
  return {
    reads: () => gets,
    load: (_db: unknown, _env: unknown, selected: WebhookScope) => {
      assertEquals(selected, scope);
      return Promise.resolve({
        invoices: {
          downloadXml: () => Promise.resolve("<test/>"),
          downloadPdf: () => Promise.resolve(new Uint8Array([37, 80, 68, 70])),
          client: {
            request(path: string, options: RecordData) {
              assertEquals(path, "/invoices/" + event.invoiceId);
              assertEquals(options.method, "GET");
              onGet?.();
              gets++;
              return Promise.resolve(doc);
            },
          },
          retrieve(
            this: {
              client: {
                request: (p: string, o: RecordData) => Promise<RecordData>;
              };
            },
            id: string,
          ) {
            return this.client.request("/invoices/" + id, { method: "GET" });
          },
        },
      });
    },
  };
}

const noEnv = () => undefined;

Deno.test("el estado vigente cancela factura, nota de crédito y REP por sus identificadores exactos", async () => {
  for (
    const { type, table } of [
      { type: "I", table: "invoices" },
      { type: "E", table: "credit_notes" },
      { type: "P", table: "payments" },
    ] as const
  ) {
    const local = type === "P"
      ? {
        ...localRow,
        rep_facturapi_id: event.invoiceId,
        rep_cfdi_uuid: fiscalUuid,
        rep_cancellation_status: "pending",
        rep_cfdi_status: "stamped",
      }
      : localRow;
    const db = fakeDb(table, local);
    const pac = fakeProvider({ type });
    assertEquals(
      await synchronizeWebhook(
        db.admin,
        noEnv,
        { ...event, invoiceType: type },
        scope,
        pac.load,
      ),
      "processed",
    );
    assertEquals(pac.reads(), 1);
    assertEquals(db.writes.length, 1);
    assertEquals(
      db.writes[0][type === "P" ? "rep_cfdi_status" : "cfdi_status"],
      "cancelled",
    );
    assertEquals(
      db.writes[0][
        type === "P" ? "rep_cancellation_status" : "cancellation_status"
      ],
      "accepted",
    );
  }
});

Deno.test("un evento de timbrado atrasado consulta la cancelación actual y no activa el CFDI", async () => {
  const db = fakeDb("invoices", {
    ...localRow,
    cfdi_status: "stamping",
    cfdi_uuid: null,
    cancellation_status: "none",
  });
  const pac = fakeProvider({});
  assertEquals(
    await synchronizeWebhook(
      db.admin,
      noEnv,
      { ...event, type: "invoice.status_updated" },
      scope,
      pac.load,
    ),
    "processed",
  );
  assertEquals(db.writes.map((row) => row.cfdi_status), ["cancelled"]);
  assertEquals(db.writes[0].cfdi_uuid, fiscalUuid);
});

Deno.test("verifying conserva pending y un evento atrasado no revierte una cancelación aceptada", async () => {
  const pendingDb = fakeDb("invoices", localRow);
  const verifying = fakeProvider({
    status: "valid",
    cancellation_status: "verifying",
  });
  assertEquals(
    await synchronizeWebhook(
      pendingDb.admin,
      noEnv,
      event,
      scope,
      verifying.load,
    ),
    "ignored",
  );
  assertEquals(pendingDb.writes, []);
  const acceptedDb = fakeDb("invoices", {
    ...localRow,
    cfdi_status: "cancelled",
    cancellation_status: "accepted",
  });
  assertEquals(
    await synchronizeWebhook(
      acceptedDb.admin,
      noEnv,
      event,
      scope,
      verifying.load,
    ),
    "ignored",
  );
  assertEquals(acceptedDb.writes, []);
});

Deno.test("documentos ajenos, sin vínculo remoto y de otro ambiente se descartan sin llamar al PAC", async () => {
  for (
    const row of [
      { ...localRow, organization_id: "otra-empresa" },
      { ...localRow, facturapi_invoice_id: null },
      { ...localRow, facturapi_env: "live" },
    ]
  ) {
    const db = fakeDb("invoices", row);
    const pac = fakeProvider({});
    assertEquals(
      await synchronizeWebhook(db.admin, noEnv, event, scope, pac.load),
      "ignored",
    );
    assertEquals(pac.reads(), 0);
    assertEquals(db.writes, []);
  }
});

Deno.test("una discrepancia del PAC o cambio local concurrente se difiere sin escribir", async () => {
  for (
    const payload of [
      { livemode: true },
      { id: "otro-cfdi" },
      { uuid: "00000000-0000-4000-8000-000000000006" },
    ]
  ) {
    const db = fakeDb("invoices", localRow);
    const pac = fakeProvider(payload);
    await assertRejects(() =>
      synchronizeWebhook(db.admin, noEnv, event, scope, pac.load)
    );
    assertEquals(db.writes, []);
  }
  const db = fakeDb("invoices", localRow);
  const pac = fakeProvider(
    {},
    () =>
      db.concurrentWrite({ updated_at: "2026-11-29T12:00:00.000004+00:00" }),
  );
  await assertRejects(() =>
    synchronizeWebhook(db.admin, noEnv, event, scope, pac.load)
  );
  assertEquals(db.writes, []);
});

Deno.test("timbrado Test asíncrono pasa de stamping a reconciliado y archiva sólo el CFDI vinculado", async () => {
  const db = fakeDb("invoices", {
    ...localRow,
    cfdi_status: "stamping",
    cfdi_uuid: null,
    cancellation_status: "none",
    stamping_attempts: 0,
    serie: null,
    folio: null,
  });
  const pac = fakeProvider({ status: "valid", cancellation_status: "none" });
  assertEquals(
    await synchronizeWebhook(
      db.admin,
      noEnv,
      { ...event, type: "invoice.status_updated" },
      scope,
      pac.load,
    ),
    "processed",
  );
  assertEquals(db.stored(), [
    scope.organizationId + "/" + localId + "/" + fiscalUuid + ".xml",
    scope.organizationId + "/" + localId + "/" + fiscalUuid + ".pdf",
  ]);
  assertEquals(db.finalized().length, 1);
  assertEquals(db.finalized()[0].p_invoice_id, localId);
  assertEquals(db.finalized()[0].p_cfdi_uuid, fiscalUuid);
  assertEquals(db.finalized()[0].p_facturapi_env, "test");
});

Deno.test("la consulta programada usa GET de Test, actualiza los pendientes vinculados y salta Live", async () => {
  const db = fakeDb("invoices", localRow, true);
  const pac = fakeProvider({});
  const results = await refreshPendingFacturapiCancellations(
    db.admin,
    (name) => name === "FACTURAPI_WEBHOOK_TEST_ONLY" ? "true" : undefined,
    [{ ...scope, mode: "live" }, scope],
    () => false,
    pac.load,
  );
  assertEquals(pac.reads(), 1);
  assertEquals(db.writes.length, 1);
  assertEquals(db.writes[0].cancellation_status, "accepted");
  assertEquals(results, [{
    invoice_id: localId,
    organization_id: scope.organizationId,
    status: "cancel_status_reconciled",
  }]);
});

Deno.test("deriva tipo del GET para evento mínimo y recupera el vínculo de una factura Test en stamping", async () => {
  const minimal = {
    ...event,
    type: "invoice.status_updated",
    invoiceType: null,
  } as const;
  const pending = {
    ...localRow,
    facturapi_invoice_id: null,
    cfdi_uuid: null,
    cfdi_status: "stamping",
    cancellation_status: "none",
  };
  const db = fakeDb("invoices", pending);
  const pac = fakeProvider({
    status: "pending",
    cancellation_status: "none",
    uuid: null,
  });
  assertEquals(
    await synchronizeWebhook(db.admin, noEnv, minimal, scope, pac.load),
    "processed",
  );
  assertEquals(db.writes[0].facturapi_invoice_id, event.invoiceId);
  assertEquals(
    db.writes.some((patch) => patch.cfdi_status === "stamped"),
    false,
  );

  const unknown = fakeDb("invoices", { ...pending, facturapi_env: null });
  assertEquals(
    await synchronizeWebhook(unknown.admin, noEnv, minimal, scope, pac.load),
    "ignored",
  );
  assertEquals(unknown.writes, []);
});

Deno.test("el ambiente histórico de nota de crédito y REP evita consultas y actualizaciones de otro ambiente", async () => {
  const nc = fakeDb("credit_notes", { ...localRow, facturapi_env: "live" });
  const rep = fakeDb("payments", {
    ...localRow,
    rep_facturapi_id: event.invoiceId,
    rep_facturapi_env: "live",
  });
  const pac = fakeProvider({});
  assertEquals(
    await synchronizeWebhook(
      nc.admin,
      noEnv,
      { ...event, invoiceType: "E" },
      scope,
      pac.load,
    ),
    "ignored",
  );
  assertEquals(
    await synchronizeWebhook(
      rep.admin,
      noEnv,
      { ...event, invoiceType: "P" },
      scope,
      pac.load,
    ),
    "ignored",
  );
  assertEquals(pac.reads(), 0);
  assertEquals(nc.writes, []);
  assertEquals(rep.writes, []);
});
