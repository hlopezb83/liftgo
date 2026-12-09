import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.118.0";
import { buildSupabaseMock } from "../_shared/test/supabaseClientMock.ts";
import { buildPlan, executePlan } from "./handler.ts";
import { dateOnlyToMty } from "./periods.ts";
import {
  bookingFixture,
  planningFixture,
} from "../_shared/test/recurringInvoicesTestFixtures.ts";

Deno.test("USD recurring invoice uses authoritative Banxico SF60653 rate over stale booking rate", async () => {
  const mock = planningFixture({
    bookings: [
      bookingFixture({ id: "usd-stale", currency: "USD", tipo_cambio: 17.5 }),
    ],
    effectiveExchangeRate: 20.35,
  });

  const plan = await buildPlan(
    mock.client,
    "org-A",
    dateOnlyToMty("2026-07-21"),
  );

  assertEquals(plan.lines.length, 1);
  assertEquals(plan.lines[0].eligible, true);
  assertEquals(plan.lines[0].reason, undefined);
  assertEquals(plan.items.length, 1);
  assertEquals(plan.items[0].currency, "USD");
  assertEquals(plan.items[0].tipoCambio, 20.35);

  const fxRpc = mock.rpcCalls.find((call) =>
    call.fn === "get_effective_exchange_rate"
  );
  assertEquals(fxRpc?.args, {
    p_currency: "USD",
    p_date: "2026-07-21",
    p_series_id: "SF60653",
  });

  const result = await executePlan(mock.client, plan.items);
  assertEquals(result.failed, []);
  const write = mock.rpcCalls.find((call) =>
    call.fn === "create_recurring_invoice"
  );
  assertEquals(write?.args?.p_moneda, "USD");
  assertEquals(write?.args?.p_tipo_cambio, 20.35);
});

Deno.test("USD recurring invoice blocks with no_exchange_rate without Banxico", async () => {
  const mock = planningFixture({
    bookings: [
      bookingFixture({
        id: "usd-no-banxico",
        currency: "USD",
        tipo_cambio: 18,
      }),
    ],
    effectiveExchangeRate: null,
  });

  const plan = await buildPlan(
    mock.client,
    "org-A",
    dateOnlyToMty("2026-07-21"),
  );

  assertEquals(plan.items, []);
  assertEquals(plan.lines.length, 1);
  assertEquals(plan.lines[0].eligible, false);
  assertEquals(plan.lines[0].reason, "no_exchange_rate");
});

Deno.test("USD recurring invoice blocks with no_exchange_rate when Banxico RPC errors", async () => {
  const mock = buildSupabaseMock({
    selects: {
      bookings: {
        data: [
          bookingFixture({
            id: "usd-rpc-err",
            currency: "USD",
            tipo_cambio: 19,
          }),
        ],
        error: null,
        count: 1,
      },
      organization_customers: {
        data: [{
          organization_id: "org-A",
          customer_id: "customer-1",
          tax_rate: 16,
          uso_cfdi: "G03",
        }],
        error: null,
        count: 1,
      },
      invoice_bookings: { data: [], error: null, count: 0 },
      invoices: { data: [], error: null, count: 0 },
    },
    rpcs: {
      get_effective_exchange_rate: {
        data: null,
        error: new Error("db timeout"),
      },
      get_quote_charge_availability: {
        data: { complete: true, quotes: [] },
        error: null,
      },
    },
  });

  const plan = await buildPlan(
    mock.client as unknown as SupabaseClient,
    "org-A",
    dateOnlyToMty("2026-07-21"),
  );

  assertEquals(plan.items, []);
  assertEquals(plan.lines[0].eligible, false);
  assertEquals(plan.lines[0].reason, "no_exchange_rate");
});

Deno.test("MXN recurring invoice does not query Banxico exchange_rates", async () => {
  const mock = planningFixture({
    bookings: [
      bookingFixture({ id: "mxn-only", currency: "MXN", tipo_cambio: 1 }),
    ],
  });

  const plan = await buildPlan(
    mock.client,
    "org-A",
    dateOnlyToMty("2026-07-21"),
  );

  assertEquals(plan.items.length, 1);
  assertEquals(plan.items[0].currency, "MXN");
  assertEquals(plan.items[0].tipoCambio, 1);
  assertEquals(
    mock.rpcCalls.filter((call) => call.fn === "get_effective_exchange_rate"),
    [],
  );
});

Deno.test("non-USD foreign currency (EUR) keeps booking.tipo_cambio without SF60653 lookup", async () => {
  const mock = planningFixture({
    bookings: [
      bookingFixture({ id: "eur-1", currency: "EUR", tipo_cambio: 21.4 }),
    ],
  });

  const plan = await buildPlan(
    mock.client,
    "org-A",
    dateOnlyToMty("2026-07-21"),
  );

  assertEquals(plan.items.length, 1);
  assertEquals(plan.items[0].currency, "EUR");
  assertEquals(plan.items[0].tipoCambio, 21.4);
  assertEquals(
    mock.rpcCalls.filter((call) => call.fn === "get_effective_exchange_rate"),
    [],
  );
});
