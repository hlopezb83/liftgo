import { strict as assert } from "node:assert";
import { handleRequest, type HandleRequestDeps } from "./index.ts";
import {
  ORG_B,
  testDatabase,
} from "../_shared/test/cfdiRetryQueueTestDatabase.ts";

function fixture() {
  const database = testDatabase();
  let lookups = 0;
  let invocations = 0;
  const deps: HandleRequestDeps = {
    admin: database.admin,
    env: (key) =>
      key === "SUPABASE_SERVICE_ROLE_KEY"
        ? "synthetic-service"
        : key === "SUPABASE_PROJECT_ID"
        ? "synthetic-project"
        : undefined,
    authenticate: () => Promise.resolve({ ok: true, via: "cron_secret" }),
    lookup: () => {
      lookups++;
      return Promise.resolve({
        kind: "pending",
        facturapi_id: "provider-pending",
      });
    },
    fetch: () => {
      invocations++;
      return Promise.resolve(new Response("{}", { status: 200 }));
    },
  };
  const run = async () => {
    const response = await handleRequest(
      new Request("https://example.invalid/queue", { method: "POST" }),
      deps,
    );
    assert.equal(response.status, 200);
    return await response.json() as { results: Array<{ status: string }> };
  };
  return { ...database, deps, run, calls: () => ({ lookups, invocations }) };
}

Deno.test("queue handler: factura recuperada guardada antes de cerrar la cola, sin otro timbrado", async () => {
  const f = fixture();
  const result = await f.run();
  assert.equal(result.results[0].status, "succeeded_pac_pending");
  assert.equal(f.tables.cfdi_retry_queue[0].status, "succeeded");
  assert.equal(f.tables.invoices[0].cfdi_status, "stamping");
  assert.equal(f.tables.invoices[0].facturapi_env, "test");
  assert.equal(f.tables.invoices[0].cfdi_uuid, null);
  assert.deepEqual(f.calls(), { lookups: 1, invocations: 0 });
});

const stampReplyCases = [
  {
    http: 409,
    body: { error: "Invoice already stamped or in progress" },
    queue: "pending",
    result: "stamp_recovery_pending",
  },
  {
    http: 409,
    body: { stamp_outcome: { kind: "in_progress" } },
    queue: "pending",
    result: "stamp_recovery_pending",
  },
  {
    http: 503,
    body: {
      stamp_outcome: { kind: "recovery_required", reference: "unconfirmed" },
    },
    queue: "pending",
    result: "stamp_recovery_pending",
  },
  {
    http: 202,
    body: { code: "PAC_PENDING" },
    queue: "pending",
    result: "stamp_recovery_pending",
  },
  {
    http: 202,
    body: { stamp_outcome: { kind: "recovery_required", reference: "saved" } },
    queue: "succeeded",
    result: "succeeded_recovery_handoff",
  },
  {
    http: 409,
    body: {
      stamp_outcome: {
        kind: "already_issued",
        cfdi_uuid: "55555555-5555-4555-8555-555555555555",
      },
    },
    queue: "succeeded",
    result: "succeeded",
  },
  {
    http: 409,
    body: { stamp_outcome: { kind: "rejected" } },
    queue: "exhausted",
    result: "exhausted",
  },
];

for (const { http, body, queue, result } of stampReplyCases) {
  Deno.test(`queue handler: stamp reply ${http} ${JSON.stringify(body)} → ${queue}`, async () => {
    const f = fixture();
    f.deps.lookup = () => Promise.resolve({ kind: "miss" });
    f.deps.fetch = () => Promise.resolve(Response.json(body, { status: http }));
    const response = await f.run();
    assert.equal(response.results[0].status, result);
    assert.equal(f.tables.cfdi_retry_queue[0].status, queue);
    if (queue === "pending") {
      assert.equal(f.tables.cfdi_retry_queue[0].attempts, 2);
    }
  });
}

Deno.test("queue handler: fallo al guardar recuperación no cierra la cola ni consume intento", async () => {
  const f = fixture();
  f.failQuery((query) => query.table === "invoices" && !!query.patch);
  const result = await f.run();
  assert.equal(result.results[0].status, "recovery_write_error");
  assert.equal(f.tables.cfdi_retry_queue[0].status, "pending");
  assert.equal(f.tables.cfdi_retry_queue[0].attempts, 2);
  assert.equal(f.tables.invoices[0].facturapi_invoice_id, null);
  assert.deepEqual(f.calls(), { lookups: 1, invocations: 0 });
});

Deno.test("queue handler: cambio de dueño durante lookup conserva la nueva reserva y el documento", async () => {
  const f = fixture();
  f.deps.lookup = () => {
    Object.assign(f.tables.cfdi_retry_queue[0], {
      status: "processing",
      updated_at: "2026-10-03T14:00:00Z",
      attempts: 4,
    });
    return Promise.resolve({ kind: "pending", facturapi_id: "old-result" });
  };
  const result = await f.run();
  assert.equal(result.results[0].status, "lease_lost");
  assert.equal(f.tables.cfdi_retry_queue[0].attempts, 4);
  assert.equal(f.tables.cfdi_retry_queue[0].status, "processing");
  assert.equal(f.tables.invoices[0].facturapi_invoice_id, null);
});

Deno.test("queue handler: referencia de factura de otra empresa termina antes de secretos o PAC", async () => {
  const f = fixture();
  f.tables.invoices[0].organization_id = ORG_B;
  const result = await f.run();
  assert.equal(result.results[0].status, "exhausted");
  assert.equal(
    f.queries.some((query) => query.table === "billing_secrets"),
    false,
  );
  assert.deepEqual(f.calls(), { lookups: 0, invocations: 0 });
});

Deno.test("queue handler: una terminación rechazada no se anuncia como éxito ni se repite", async () => {
  const f = fixture();
  f.tables.cfdi_retry_queue[0].operation = "cancel";
  f.tables.platform_fiscal_jobs[0].operation = "cancel";
  f.tables.invoices[0].facturapi_env = "test";
  f.failQuery((query) =>
    query.table === "cfdi_retry_queue" && query.patch?.status === "succeeded"
  );
  const result = await f.run();
  assert.equal(result.results[0].status, "queue_write_error");
  assert.equal(f.tables.cfdi_retry_queue[0].status, "processing");
  assert.deepEqual(f.calls(), { lookups: 0, invocations: 1 });
});

Deno.test("queue handler: cancelaciones rechazan el documento de otra empresa antes de llamar a la función", async () => {
  for (
    const [operation, table] of [["cancel", "invoices"], [
      "cancel_nc",
      "credit_notes",
    ], ["cancel_rep", "payments"]]
  ) {
    const f = fixture();
    f.tables.cfdi_retry_queue[0].operation = operation;
    f.tables.platform_fiscal_jobs[0].operation = operation;
    f.tables[table] = [{ ...f.tables.invoices[0], organization_id: ORG_B }];
    assert.equal((await f.run()).results[0].status, "document_unavailable");
    assert.deepEqual(f.calls(), { lookups: 0, invocations: 0 });
  }
});

Deno.test("queue handler: captura queue_write_error, exhausted y no captura reintentos normales", async () => {
  const captures: Array<{ status?: number; stage?: string }> = [];
  const jobs: Array<Record<string, unknown>> = [];
  const diag = {
    identify: () => {},
    capture: (_err: unknown, status?: number, stage?: string) => {
      captures.push({ status, stage });
    },
    withJob: <T>(
      identity: Record<string, unknown>,
      work: () => T | Promise<T>,
    ) => {
      jobs.push({ ...identity });
      return Promise.resolve().then(work);
    },
  };

  // Exhausted
  const exhausted = fixture();
  exhausted.deps.diagnostics = diag;
  exhausted.tables.invoices[0].organization_id = ORG_B;
  assert.equal((await exhausted.run()).results[0].status, "exhausted");
  assert.deepEqual(captures, [{ status: 500, stage: "retry_queue_exhausted" }]);
  assert.equal(jobs.length, 1);

  // Queue write error
  captures.length = 0;
  const writeFail = fixture();
  writeFail.deps.diagnostics = diag;
  writeFail.tables.cfdi_retry_queue[0].operation = "cancel";
  writeFail.tables.platform_fiscal_jobs[0].operation = "cancel";
  writeFail.tables.invoices[0].facturapi_env = "test";
  writeFail.failQuery((query) =>
    query.table === "cfdi_retry_queue" && query.patch?.status === "succeeded"
  );
  assert.equal((await writeFail.run()).results[0].status, "queue_write_error");
  assert.deepEqual(captures, [{ status: 500, stage: "retry_queue_write" }]);

  // Normal retryable deferral does NOT capture
  captures.length = 0;
  const retryable = fixture();
  retryable.deps.diagnostics = diag;
  retryable.deps.lookup = () => Promise.resolve({ kind: "miss" });
  retryable.deps.fetch = () =>
    Promise.resolve(
      Response.json({ code: "PAC_PENDING" }, { status: 202 }),
    );
  assert.equal(
    (await retryable.run()).results[0].status,
    "stamp_recovery_pending",
  );
  assert.deepEqual(captures, []);
});
