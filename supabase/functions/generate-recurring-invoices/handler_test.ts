import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  buildPlan,
  executePlan,
  type HandlerDependencies,
  handleRequest,
} from "./handler.ts";
import { dateOnlyToMty } from "./periods.ts";
import {
  bookingFixture,
  invoiceFixture,
  planningFixture,
} from "../_shared/test/recurringInvoicesTestFixtures.ts";

function request(body: unknown) {
  return new Request("http://localhost/generate-recurring-invoices", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

function dependencies(
  mock: ReturnType<typeof planningFixture>,
  cron = false,
): HandlerDependencies {
  return {
    authenticateCronRequest: () =>
      Promise.resolve(
        cron
          ? { ok: true, via: "cron_secret" }
          : { ok: false, status: 401, error: "Unauthorized" },
      ),
    getAdminClient: () => mock.client,
    requireServiceOrRole: () =>
      Promise.resolve({
        ok: true,
        role: "admin",
        userId: "operator",
        email: null,
        adminClient: mock.client,
      }),
    planningDate: dateOnlyToMty("2026-07-21"),
  };
}

Deno.test("handler: cron generation is a no-op before any planning or write", async () => {
  const mock = planningFixture();
  const response = await handleRequest(
    request({ bookingIds: ["booking-1"], allowStaleRate: true }),
    dependencies(mock, true),
  );
  assertEquals(response.status, 200);
  assertEquals(
    (await response.json()).skipped,
    "automatic_generation_disabled",
  );
  assertEquals(mock.queries, []);
  assertEquals(mock.rpcCalls, []);
});

Deno.test("handler: cron preview remains read-only", async () => {
  const mock = planningFixture();
  const response = await handleRequest(
    request({ preview: true }),
    dependencies(mock, true),
  );
  assertEquals(response.status, 200);
  const body = await response.json();
  assertEquals(body.lines.length, 1);
  assertEquals(body.lines[0].eligible, true);
  assertEquals(mock.rpcCalls, []);
});

Deno.test("handler: quote without extra charges permits preview and selected rental generation despite legacy history", async () => {
  const quoteId = "10700000-0000-4000-8000-000000000001";
  const mock = planningFixture({
    bookings: [bookingFixture({
      quote_id: quoteId,
      quotes: {
        organization_id: "org-A",
        line_items: [{ line_kind: "rental", description: "QA rental" }],
        rental_meta: [],
      },
    })],
  });
  const originalRpc = mock.client.rpc;
  mock.client.rpc =
    ((name: string, payload: unknown) =>
      name === "get_quote_charge_availability"
        ? Promise.resolve({
          data: {
            complete: true,
            quotes: [{
              quote_id: quoteId,
              legacy_review_required: true,
              lines: [],
            }],
          },
          error: null,
        })
        : originalRpc(
          name,
          payload as Record<string, unknown>,
        )) as typeof mock.client.rpc;
  const preview = await handleRequest(
    request({ preview: true }),
    dependencies(mock),
  );
  assertEquals(preview.status, 200);
  assertEquals((await preview.json()).lines[0].eligible, true);
  const generated = await handleRequest(
    request({
      selections: [{ bookingId: "booking-1", periodStart: "2026-07-01" }],
    }),
    dependencies(mock),
  );
  const result = await generated.json();
  assertEquals(result.invoicesCreated, 1);
  assertEquals(result.failed, []);
  const writes = mock.rpcCalls.filter((call) =>
    call.fn === "create_recurring_invoice"
  );
  assertEquals(writes.length, 1);
  assertEquals(
    (writes[0].args?.p_line_items as Array<{ line_kind: string }>).map((line) =>
      line.line_kind
    ),
    ["rental"],
  );
  const rental =
    (writes[0].args?.p_line_items as Array<Record<string, unknown>>)[0];
  assertEquals(rental.clave_prod_serv, "78121604");
  assertEquals(rental.clave_unidad, "MON");
});

Deno.test("handler: incomplete empty-charge response still blocks rental preview and generation", async () => {
  const quoteId = "10700000-0000-4000-8000-000000000001";
  const mock = planningFixture({
    bookings: [bookingFixture({
      quote_id: quoteId,
      quotes: { organization_id: "org-A", line_items: [], rental_meta: [] },
    })],
  });
  const originalRpc = mock.client.rpc;
  mock.client.rpc =
    ((name: string, payload: unknown) =>
      name === "get_quote_charge_availability"
        ? Promise.resolve({
          data: {
            complete: false,
            quotes: [{
              quote_id: quoteId,
              legacy_review_required: true,
              lines: [],
            }],
          },
          error: null,
        })
        : originalRpc(
          name,
          payload as Record<string, unknown>,
        )) as typeof mock.client.rpc;
  const preview = await handleRequest(
    request({ preview: true }),
    dependencies(mock),
  );
  assertEquals((await preview.json()).lines[0].reason, "quote_charge_review");
  const generated = await handleRequest(
    request({
      selections: [{ bookingId: "booking-1", periodStart: "2026-07-01" }],
    }),
    dependencies(mock),
  );
  assertEquals((await generated.json()).invoicesCreated, 0);
  assertEquals(
    mock.rpcCalls.filter((call) => call.fn === "create_recurring_invoice"),
    [],
  );
});

Deno.test("handler: server membership scopes manual preview, not payload tenant", async () => {
  const mock = planningFixture({
    bookings: [
      bookingFixture(),
      bookingFixture({ id: "foreign", organization_id: "org-B" }),
    ],
  });
  const response = await handleRequest(
    request({ preview: true, organizationId: "org-B" }),
    dependencies(mock),
  );
  assertEquals(response.status, 200);
  const body = await response.json();
  assertEquals(
    body.lines.map((line: { bookingId: string }) => line.bookingId),
    ["booking-1"],
  );
  assertEquals(mock.rpcCalls, []);
});

for (
  const selector of [{ selections: [], bookingIds: ["booking-1"] }, {
    bookingIds: [],
  }]
) {
  Deno.test(`handler: explicit empty selection never writes ${JSON.stringify(selector)}`, async () => {
    const mock = planningFixture();
    const response = await handleRequest(request(selector), dependencies(mock));
    assertEquals(response.status, 200);
    assertEquals((await response.json()).invoicesCreated, 0);
    assertEquals(mock.rpcCalls, []);
  });
}

Deno.test("handler: absent selector fails closed with 400", async () => {
  const mock = planningFixture();
  const response = await handleRequest(request({}), dependencies(mock));
  assertEquals(response.status, 400);
  assertEquals(mock.rpcCalls, []);
});

Deno.test("handler: explicit booking + period writes only selected catch-up item", async () => {
  const mock = planningFixture({
    bookings: [bookingFixture({ start_date: "2026-05-01" })],
  });
  const response = await handleRequest(
    request({
      selections: [{ bookingId: "booking-1", periodStart: "2026-06-01" }],
    }),
    dependencies(mock),
  );
  assertEquals(response.status, 200);
  assertEquals((await response.json()).invoicesCreated, 1);
  const writes = mock.rpcCalls.filter((call) =>
    call.fn === "create_recurring_invoice"
  );
  assertEquals(writes.length, 1);
  assertEquals(writes[0].args?.p_billing_period_start, "2026-06-01");
  assertEquals(writes[0].args?.p_billing_period_end, "2026-06-30");
});

Deno.test("executor: stale-rate periods need explicit operator opt-in", async () => {
  const mock = planningFixture({
    bookings: [
      bookingFixture({
        start_date: "2026-06-01",
        updated_at: "2026-07-15T00:00:00Z",
      }),
    ],
  });
  const plan = await buildPlan(
    mock.client,
    "org-A",
    dateOnlyToMty("2026-07-21"),
  );
  const result = await executePlan(mock.client, plan.items);
  assertEquals(result.skippedStaleRate, [{
    bookingIds: ["booking-1"],
    periodStart: "2026-06-01",
    periodEnd: "2026-06-30",
  }]);
  assertEquals(result.created.length, 1);
  const allowed = await executePlan(mock.client, [plan.items[0]], true);
  assertEquals(allowed.created.length, 1);
  assertEquals(allowed.rateWarnings.length, 1);
});

Deno.test("executor: RPC remains authority for concurrent idempotency and errors", async () => {
  const mock = planningFixture({ direct: [invoiceFixture()] });
  const plan = await buildPlan(
    mock.client,
    "org-A",
    dateOnlyToMty("2026-07-21"),
  );
  const originalRpc = mock.client.rpc;
  const args: unknown[] = [];
  mock.client.rpc = ((name: string, payload: unknown) => {
    if (name === "create_recurring_invoice") {
      args.push(payload);
      return Promise.resolve({
        data: { invoice_id: "concurrent-winner", already_existed: true },
        error: null,
      });
    }
    return originalRpc(name, payload as Record<string, unknown>);
  }) as unknown as typeof mock.client.rpc;
  const result = await executePlan(mock.client, plan.items);
  assertEquals(result.created, []);
  assertEquals(result.alreadyExisting.map((row) => row.invoiceId), [
    "concurrent-winner",
  ]);
  assertEquals(args.length, 1);
  mock.client.rpc =
    ((name: string, payload: unknown) =>
      name === "create_recurring_invoice"
        ? Promise.resolve({
          data: null,
          error: { message: "atomic guard rejected" },
        })
        : originalRpc(
          name,
          payload as Record<string, unknown>,
        )) as typeof mock.client.rpc;
  const rejected = await executePlan(mock.client, plan.items);
  assertEquals(rejected.created, []);
  assertEquals(rejected.failed[0].error, "atomic guard rejected");
  assertEquals(mock.inserts, []);
  assertEquals(mock.updates, []);
});

Deno.test("handler: authentication failure returns before reads or writes", async () => {
  const mock = planningFixture();
  const response = await handleRequest(request({ bookingIds: ["booking-1"] }), {
    ...dependencies(mock),
    requireServiceOrRole: () =>
      Promise.resolve({
        ok: false,
        response: new Response("Unauthorized", { status: 401 }),
      }),
  });
  assertEquals(response.status, 401);
  assertEquals(mock.queries, []);
  assertEquals(mock.rpcCalls, []);
});

Deno.test("executor: availability is rechecked after planning and fails closed if changed", async () => {
  const quoteId = "10700000-0000-4000-8000-000000000001";
  const mock = planningFixture({
    bookings: [
      bookingFixture({
        quote_id: quoteId,
        quotes: { organization_id: "org-A", line_items: [], rental_meta: [] },
      }),
    ],
  });
  let reads = 0;
  let writes = 0;
  mock.client.rpc = ((name: string) => {
    if (name === "get_quote_charge_availability") {
      reads++;
      return Promise.resolve(
        reads === 1
          ? {
            data: {
              complete: true,
              quotes: [{
                quote_id: quoteId,
                legacy_review_required: false,
                lines: [],
              }],
            },
            error: null,
          }
          : { data: null, error: { message: "availability changed" } },
      );
    }
    writes++;
    throw new Error("No write permitted after failed availability recheck");
  }) as unknown as typeof mock.client.rpc;
  const plan = await buildPlan(
    mock.client,
    "org-A",
    dateOnlyToMty("2026-07-21"),
  );
  assertEquals(plan.items.length, 1);
  const result = await executePlan(mock.client, plan.items);
  assertEquals(reads, 2);
  assertEquals(writes, 0);
  assertEquals(result.failed[0].error, "availability changed");
});

Deno.test("executor: captura error de grupo dentro de withJob con org y rol", async () => {
  const mock = planningFixture({ direct: [invoiceFixture()] });
  const jobs: Array<Record<string, unknown>> = [];
  const captures: Array<{ status?: number; stage?: string }> = [];
  const originalRpc = mock.client.rpc;
  mock.client.rpc =
    ((name: string, payload: unknown) =>
      name === "create_recurring_invoice"
        ? Promise.resolve({ data: null, error: { message: "rpc boom" } })
        : originalRpc(
          name,
          payload as Record<string, unknown>,
        )) as typeof mock.client.rpc;
  const response = await handleRequest(
    request({
      selections: [{ bookingId: "booking-1", periodStart: "2026-07-01" }],
    }),
    {
      ...dependencies(mock),
      diagnostics: {
        identify: () => {},
        capture: (_err, status, stage) => captures.push({ status, stage }),
        withJob: (identity, work) => {
          jobs.push({ ...identity });
          return Promise.resolve().then(work);
        },
      },
    },
  );
  assertEquals(response.status, 200);
  assertEquals(jobs, [{ organizationId: "org-A", role: "admin" }]);
  assertEquals(captures, [{
    status: 500,
    stage: "recurring_invoice_group_failed",
  }]);
});
