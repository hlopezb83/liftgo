import { assertEquals } from "@std/assert";
import type { getAdminClient } from "../_shared/supabaseClients.ts";
import type { WebhookBinding } from "../_shared/facturapi/reconciliation/bindings.ts";
import { handleFacturapiWebhook, type WebhookDependencies } from "./handler.ts";
import { claimWebhookEvent, finishWebhookEvent } from "./receipt.ts";
import { verifyFacturapiSignature } from "./signature.ts";

const binding: WebhookBinding = {
  facturapiOrganizationId: "organization-test",
  organizationId: "00000000-0000-4000-8000-000000000003",
  mode: "test",
  signingSecret: "test-only-signature-for-fixtures",
};

const document = {
  id: "event-test",
  organization: binding.facturapiOrganizationId,
  created_at: "2026-11-29T19:55:00.000Z",
  livemode: false,
  type: "invoice.status_updated",
  data: {
    type: "invoice",
    object: {
      id: "invoice-test",
      livemode: false,
      type: "I",
      status: "valid",
      // Detect accidental serialization and full payload storage.
      comments: "Información de prueba ficticia",
    },
  },
};

const encoding = new TextEncoder();

async function sign(raw: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    encoding.encode(binding.signingSecret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const hash = await crypto.subtle.sign("HMAC", key, encoding.encode(raw));
  return Array.from(
    new Uint8Array(hash),
    (byte) => byte.toString(16).padStart(2, "0"),
  ).join("");
}

async function request(raw: string, signedBody = raw): Promise<Request> {
  return new Request("http://127.0.0.1/facturapi-webhook", {
    method: "POST",
    headers: { "Facturapi-Signature": await sign(signedBody) },
    body: raw,
  });
}

type Row = Record<string, unknown>;

function isolatedLedger() {
  let row: Row | null = null;
  const builder = (mutation?: Row) => {
    const filters = new Map<string, unknown>();
    const query = {
      match(scope: Row) {
        for (const [key, value] of Object.entries(scope)) {
          filters.set(key, value);
        }
        return query;
      },
      eq(column: string, value: unknown) {
        filters.set(column, value);
        return query;
      },
      select() {
        return query;
      },
      maybeSingle() {
        const found = row;
        if (!found) return Promise.resolve({ data: null, error: null });
        for (const [column, value] of filters) {
          const actual = column === "payload->>lease_token"
            ? (found.payload as Row).lease_token
            : found[column];
          if (value !== actual) {
            return Promise.resolve({ data: null, error: null });
          }
        }
        if (mutation) row = { ...found, ...mutation };
        return Promise.resolve({ data: structuredClone(row), error: null });
      },
    };
    return query;
  };
  const admin = {
    from(table: string) {
      assertEquals(table, "webhook_events");
      return {
        insert(insert: Row) {
          if (row) return Promise.resolve({ error: { code: "23505" } });
          row = { ...insert, id: "receipt-test" };
          return Promise.resolve({ error: null });
        },
        select: () => builder(),
        update: (patch: Row) => builder(patch),
      };
    },
  } as unknown as ReturnType<typeof getAdminClient>;
  return { admin, read: () => row ? structuredClone(row) : null };
}

function dependencies(
  admin: ReturnType<typeof getAdminClient>,
  synchronize: WebhookDependencies["synchronize"],
  now = () => Date.now(),
): WebhookDependencies {
  return {
    resolveBinding: (organization, mode) =>
      Promise.resolve(
        organization === binding.facturapiOrganizationId && mode === "test"
          ? binding
          : null,
      ),
    verify: verifyFacturapiSignature,
    claim: (event, scope) => claimWebhookEvent(admin, event, scope, now()),
    finish: (event, scope, token, status) =>
      finishWebhookEvent(admin, event, scope, token, status),
    synchronize,
  };
}

Deno.test("los dos eventos Test autentican el JSON original y guardan sólo metadatos", async () => {
  for (
    const type of [
      "invoice.status_updated",
      "invoice.cancellation_status_updated",
    ] as const
  ) {
    const { admin, read } = isolatedLedger();
    let effects = 0;
    const deps = dependencies(admin, (event, scope) => {
      assertEquals(event.type, type);
      assertEquals(scope.organizationId, binding.organizationId);
      effects++;
      return Promise.resolve("processed");
    });
    const raw = JSON.stringify({ ...document, type }, null, 2) + "\n";
    const delivered = await handleFacturapiWebhook(await request(raw), deps);
    assertEquals(delivered.status, 200);
    assertEquals(await delivered.json(), { code: "PROCESSED" });
    const repeat = await handleFacturapiWebhook(await request(raw), deps);
    assertEquals(await repeat.json(), { code: "DUPLICATE" });
    assertEquals(effects, 1);
    assertEquals(read()?.status, "processed");
    assertEquals(read()?.organization_id, binding.organizationId);
    assertEquals(
      Object.keys(read()?.payload as Row).sort(),
      [
        "facturapi_organization_id",
        "invoice_id",
        "invoice_type",
        "lease_token",
        "leased_at",
        "mode",
      ],
    );
  }
});

Deno.test("firma serializada, otro tenant, Live y el modo interno inconsistente no producen efectos", async () => {
  const { admin, read } = isolatedLedger();
  const deps = dependencies(admin, () => {
    throw new Error("unexpected effect");
  });
  const canonical = JSON.stringify(document);
  const scenarios: [Request, number][] = [
    [await request(JSON.stringify(document, null, 2), canonical), 401],
    [
      await request(
        JSON.stringify({ ...document, organization: "other-test" }),
      ),
      401,
    ],
    [await request(JSON.stringify({ ...document, livemode: true })), 401],
    [
      await request(JSON.stringify({
        ...document,
        data: {
          ...document.data,
          object: { ...document.data.object, livemode: true },
        },
      })),
      400,
    ],
  ];
  for (const [incoming, status] of scenarios) {
    assertEquals((await handleFacturapiWebhook(incoming, deps)).status, status);
    assertEquals(read(), null);
  }
});

Deno.test("un segundo intento en vuelo no repite efectos y entrega con fallo es recuperable", async () => {
  const { admin, read } = isolatedLedger();
  const raw = JSON.stringify(document);
  const firstReq = await request(raw);
  const secondReq = await request(raw);
  const thirdReq = await request(raw);
  const started = Promise.withResolvers<void>();
  const gate = Promise.withResolvers<void>();
  let effects = 0;
  const deps = dependencies(admin, async () => {
    if (++effects === 1) {
      started.resolve();
      await gate.promise;
      throw new Error("fallo transitorio simulado");
    }
    return "processed";
  });

  const running = handleFacturapiWebhook(firstReq, deps);
  await started.promise;
  const busy = await handleFacturapiWebhook(secondReq, deps);
  assertEquals(busy.status, 503);
  assertEquals(await busy.json(), { code: "EVENT_BUSY" });
  gate.resolve();
  assertEquals((await running).status, 503);
  assertEquals(read()?.status, "failed");

  const recovered = await handleFacturapiWebhook(thirdReq, deps);
  assertEquals(recovered.status, 200);
  assertEquals(read()?.status, "processed");
  assertEquals(effects, 2);
});

Deno.test("un recibo abandonado cambia de lease y su dueño anterior no puede finalizarlo", async () => {
  const { admin, read } = isolatedLedger();
  let now = Date.now();
  const raw = JSON.stringify(document);
  const firstReq = await request(raw);
  const secondReq = await request(raw);
  const entered = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();
  let effects = 0;
  const deps = dependencies(admin, async () => {
    if (++effects === 1) {
      entered.resolve();
      await release.promise;
    }
    return "processed";
  }, () => now);
  const abandoned = handleFacturapiWebhook(firstReq, deps);
  await entered.promise;
  now += 180_001;
  assertEquals((await handleFacturapiWebhook(secondReq, deps)).status, 200);
  release.resolve();
  assertEquals((await abandoned).status, 503);
  assertEquals(read()?.status, "processed");
});

Deno.test("rechaza payload sobredimensionado sin resolver su organización", async () => {
  const { admin } = isolatedLedger();
  const deps = dependencies(admin, () => {
    throw new Error("unexpected effect");
  });
  const raw = " ".repeat(8 * 1024 * 1024 + 1);
  assertEquals(
    (await handleFacturapiWebhook(await request(raw), {
      ...deps,
      resolveBinding: () => {
        throw new Error("unexpected lookup");
      },
    })).status,
    413,
  );
});

Deno.test("acepta el evento documentado cuyo objeto de factura sólo contiene id", async () => {
  const { admin } = isolatedLedger();
  const raw = JSON.stringify({
    ...document,
    data: { type: "invoice", object: { id: "invoice-test" } },
  });
  const deps = dependencies(admin, (event) => {
    assertEquals(event.invoiceType, null);
    assertEquals(event.livemode, false);
    return Promise.resolve("processed");
  });
  assertEquals(
    (await handleFacturapiWebhook(await request(raw), deps)).status,
    200,
  );
});

Deno.test("EVENT_BUSY suprime captura 5xx y error de procesamiento captura con stage", async () => {
  const { admin } = isolatedLedger();
  const raw = JSON.stringify(document);
  const started = Promise.withResolvers<void>();
  const gate = Promise.withResolvers<void>();
  const captured: Array<{ status?: number; stage?: string }> = [];
  let suppressed = 0;
  let effects = 0;
  const deps: WebhookDependencies = {
    ...dependencies(admin, async () => {
      if (++effects === 1) {
        started.resolve();
        await gate.promise;
        throw new Error("boom");
      }
      return "processed";
    }),
    capture: (_err, status, stage) => captured.push({ status, stage }),
    suppressStatusCapture: () => {
      suppressed++;
    },
  };
  const running = handleFacturapiWebhook(await request(raw), deps);
  await started.promise;
  const busy = await handleFacturapiWebhook(await request(raw), deps);
  assertEquals(busy.status, 503);
  assertEquals(busy.headers.get("Retry-After"), "15");
  assertEquals(suppressed, 1);
  assertEquals(captured.length, 0);
  gate.resolve();
  const failed = await running;
  assertEquals(failed.status, 503);
  assertEquals(failed.headers.get("Retry-After"), "15");
  assertEquals(captured, [{
    status: 503,
    stage: "facturapi_webhook_processing",
  }]);
});
