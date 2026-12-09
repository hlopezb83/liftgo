import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { planRecurringInvoices } from "./planner.ts";
import { anniversaryCycleEnd } from "./periods.ts";
import {
  bookingFixture,
  invoiceFixture,
} from "../_shared/test/recurringInvoicesTestFixtures.ts";
import type { PlanningContext } from "./planTypes.ts";

const fiscal = { tax_rate: 16 };
function context(
  booking: Record<string, unknown>,
  invoices = [invoiceFixture({
    billing_period_start: "2026-09-11",
    billing_period_end: "2026-11-10",
  })],
): PlanningContext {
  return {
    booking: bookingFixture({
      start_date: "2026-09-11",
      end_date: "2027-01-10",
      monthly_rate: 27000,
      ...booking,
    }) as unknown as PlanningContext["booking"],
    invoices,
    fiscal,
    quoteIssue: null,
    chargeSnapshot: [],
  };
}
const now = new Date(Date.UTC(2026, 11, 20));
const periods = (plan: Awaited<ReturnType<typeof planRecurringInvoices>>) =>
  plan.items.map((i) => [i.startStr, i.endStr, i.billedAmount, i.isProrated]);

Deno.test("RSV-0046: continues anniversary cycles at the full monthly rate", async () => {
  const plan = await planRecurringInvoices([context({})], now);
  assertEquals(periods(plan), [
    ["2026-11-11", "2026-12-10", 27000, false],
    ["2026-12-11", "2027-01-10", 27000, false],
  ]);
  assertEquals(plan.lines.every((l) => l.eligible), true);
});

Deno.test("history ending at month end keeps calendar months", async () => {
  const plan = await planRecurringInvoices([
    context({ start_date: "2026-09-01" }, [invoiceFixture({
      billing_period_start: "2026-09-01",
      billing_period_end: "2026-10-31",
    })]),
  ], now);
  assertEquals(periods(plan)[0].slice(0, 2), ["2026-11-01", "2026-11-30"]);
});

Deno.test("a gap in history still blocks for review", async () => {
  const plan = await planRecurringInvoices([
    context({}, [
      invoiceFixture({
        id: "a",
        billing_period_start: "2026-09-11",
        billing_period_end: "2026-10-10",
      }),
      invoiceFixture({
        id: "b",
        billing_period_start: "2026-10-20",
        billing_period_end: "2026-11-10",
      }),
    ]),
  ], now);
  assertEquals(plan.lines.some((l) => !l.eligible), true);
});

Deno.test("contract ending mid-cycle prorates the final fragment", async () => {
  const plan = await planRecurringInvoices([
    context({ end_date: "2026-11-25" }),
  ], now);
  // 15 of 30 cycle days.
  assertEquals(periods(plan), [["2026-11-11", "2026-11-25", 13500, true]]);
});

Deno.test("day-31 anniversaries clamp to short months", () => {
  assertEquals(anniversaryCycleEnd("2027-01-31"), "2027-02-27");
  assertEquals(anniversaryCycleEnd("2026-11-11"), "2026-12-10");
});
