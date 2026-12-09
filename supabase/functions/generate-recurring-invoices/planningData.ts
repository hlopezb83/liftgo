import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.118.0";
import { formatMonterreyYmd } from "../_shared/dateMty.ts";
import {
  MAX_PLANNING_PAGES,
  MAX_PLANNING_ROWS,
  PLANNING_BATCH_SIZE,
  readAll,
  type ReadBudget,
  unique,
} from "./keysetReader.ts";
import type { RecurringPerformance } from "./performance.ts";
import {
  loadFiscalSnapshots,
  loadInvoiceHistory,
  loadQuoteCharges,
} from "./planningReaders.ts";
import type { BookingSource, PlanningContext } from "./planTypes.ts";
import { recurringQuoteIssue } from "./quoteDiscountGuard.ts";

export { MAX_PLANNING_PAGES, MAX_PLANNING_ROWS, PLANNING_BATCH_SIZE };

const BOOKING_FIELDS =
  "id, organization_id, booking_number, customer_id, customer_name, quote_id, start_date, end_date, last_billed_date, monthly_rate, currency, tipo_cambio, updated_at, forklifts(name, monthly_rate, serial_number), quotes(organization_id, line_items, rental_meta)";
const BANXICO_SERIES_ID = "SF60653";

function normalizedCurrency(currency: string | null | undefined): string {
  return (currency ?? "MXN").toUpperCase().trim() || "MXN";
}

async function loadEffectiveExchangeRates(
  supabase: SupabaseClient,
  bookings: BookingSource[],
  contexts: Map<string, PlanningContext>,
  billingDate: string,
): Promise<void> {
  const currencies = unique(
    bookings.map((booking) => {
      const code = normalizedCurrency(booking.currency);
      return code === "USD" ? code : null;
    }),
  );
  if (currencies.length === 0) return;

  const ratesByCurrency = new Map<string, number | null>();
  await Promise.all(
    currencies.map(async (currency) => {
      if (typeof supabase.rpc !== "function") {
        ratesByCurrency.set(currency, null);
        return;
      }
      const { data, error } = await supabase.rpc(
        "get_effective_exchange_rate",
        {
          p_currency: currency,
          p_date: billingDate,
          p_series_id: BANXICO_SERIES_ID,
        },
      );
      if (error) {
        ratesByCurrency.set(currency, null);
        return;
      }
      const row = Array.isArray(data) ? data[0] : data;
      const numeric = row && typeof row === "object"
        ? Number((row as { rate?: unknown }).rate)
        : NaN;
      const valid = Number.isFinite(numeric) && numeric > 0 && numeric !== 1;
      ratesByCurrency.set(currency, valid ? numeric : null);
    }),
  );

  for (const booking of bookings) {
    const code = normalizedCurrency(booking.currency);
    if (code !== "USD") continue;
    const context = contexts.get(booking.id);
    if (context) {
      context.effectiveExchangeRate = ratesByCurrency.get(code) ?? null;
    }
  }
}

function groupBookingsByOrganization(
  bookings: BookingSource[],
  organizationId?: string | null,
) {
  const contexts = new Map<string, PlanningContext>();
  const byOrganization = new Map<string, BookingSource[]>();
  for (const booking of bookings) {
    if (
      !booking.id ||
      !booking.organization_id ||
      contexts.has(booking.id) ||
      (organizationId && booking.organization_id !== organizationId)
    ) {
      throw new Error(
        "La reserva no pertenece al contexto de facturación esperado",
      );
    }
    contexts.set(booking.id, {
      booking,
      invoices: [],
      fiscal: null,
      quoteIssue: recurringQuoteIssue(
        booking.quote_id,
        booking.organization_id,
        booking.quotes,
      ),
      chargeSnapshot: null,
    });
    const group = byOrganization.get(booking.organization_id) ?? [];
    group.push(booking);
    byOrganization.set(booking.organization_id, group);
  }
  return { contexts, byOrganization };
}

/** Read-only I/O boundary. Every batch is scoped to one source organization. */
export async function loadRecurringPlanningData(
  supabase: SupabaseClient,
  organizationId?: string | null,
  metrics?: RecurringPerformance,
  billingDate?: string,
): Promise<PlanningContext[]> {
  const budget: ReadBudget = { rows: 0, pages: 0 };
  const bookings = await readAll<BookingSource>(
    (last) => {
      let query = supabase.from("bookings").select(BOOKING_FIELDS, {
        count: "exact",
      })
        .eq("recurring_billing", true).eq("status", "confirmed").order("id");
      if (organizationId) query = query.eq("organization_id", organizationId);
      if (last) query = query.gt("id", last.id);
      return query;
    },
    budget,
    (row) => [row.id],
    "bookings",
    metrics,
  );
  const { contexts, byOrganization } = groupBookingsByOrganization(
    bookings,
    organizationId,
  );
  await loadEffectiveExchangeRates(
    supabase,
    bookings,
    contexts,
    billingDate ?? formatMonterreyYmd(),
  );
  for (const [org, group] of byOrganization) {
    const scope = { org, group, contexts, budget, metrics };
    // These reads share the same organization and depend only on the bookings.
    // Each branch retains sequential keyset pages and the global read budget.
    await Promise.all([
      loadFiscalSnapshots(supabase, scope),
      loadInvoiceHistory(supabase, scope),
      loadQuoteCharges(supabase, scope),
    ]);
  }
  return bookings.map((booking) => {
    const context = contexts.get(booking.id);
    if (!context) throw new Error("Contexto de reserva faltante");
    return context;
  });
}
