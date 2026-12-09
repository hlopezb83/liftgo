import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.118.0";
import {
  type HistoricalInvoice,
  mergeLiveInvoiceHistory,
} from "./invoiceHistory.ts";
import {
  batches,
  type PlanningReadScope,
  readAll,
  unique,
} from "./keysetReader.ts";
import { recurringQuoteCharges } from "./quoteCharges.ts";
import type { RecurringPerformance } from "./performance.ts";

// History only needs coverage/cancellation metadata. Keep quote line_items and
// charge-availability RPCs intact: their source quantities are fiscal evidence.
const INVOICE_FIELDS =
  "id, invoice_number, billing_period_start, billing_period_end, status, cfdi_status, cfdi_uuid, cancellation_status, occupies_booking_period:invoice_occupies_booking_period";
const FISCAL_FIELDS =
  "organization_id, customer_id, tax_rate, rfc, razon_social, regimen_fiscal, domicilio_fiscal_cp, uso_cfdi";

type ScopedInvoice = HistoricalInvoice & {
  organization_id: string;
  booking_id: string;
};
type LinkedInvoice = {
  invoice_id: string;
  booking_id: string;
  invoices: ScopedInvoice | null;
};

export async function loadFiscalSnapshots(
  supabase: SupabaseClient,
  { org, group, contexts, budget, metrics }: PlanningReadScope,
): Promise<void> {
  const fiscal = new Map<string, Record<string, unknown>>();
  for (const ids of batches(unique(group.map((b) => b.customer_id)))) {
    const requested = new Set(ids);
    const rows = await readAll<Record<string, unknown>>(
      (last) => {
        let query = supabase.from("organization_customers")
          .select(FISCAL_FIELDS, { count: "exact" })
          .eq("organization_id", org)
          .in("customer_id", ids)
          .order("customer_id");
        if (last) query = query.gt("customer_id", last.customer_id);
        return query;
      },
      budget,
      (row) => [row.customer_id as string],
      "fiscal",
      metrics,
    );
    for (const row of rows) {
      const id = String(row.customer_id);
      if (row.organization_id !== org || !requested.has(id) || fiscal.has(id)) {
        throw new Error("Contexto fiscal de cliente inconsistente");
      }
      fiscal.set(id, row);
    }
  }
  for (const booking of group) {
    const context = contexts.get(booking.id);
    if (context) context.fiscal = fiscal.get(booking.customer_id ?? "") ?? null;
  }
}

function groupLinkedInvoices(
  linked: LinkedInvoice[],
  requested: ReadonlySet<string>,
  org: string,
): Map<string, LinkedInvoice[]> {
  const byBooking = new Map<string, LinkedInvoice[]>();
  const seenKeys = new Set<string>();
  for (const row of linked) {
    const key = `${row.booking_id}|${row.invoices?.id}`;
    if (
      !requested.has(row.booking_id) ||
      !row.invoices ||
      row.invoice_id !== row.invoices.id ||
      row.invoices.organization_id !== org ||
      seenKeys.has(key) ||
      typeof row.invoices.occupies_booking_period !== "boolean"
    ) {
      throw new Error("Historial vinculado incompleto o inconsistente");
    }
    seenKeys.add(key);
    const bucket = byBooking.get(row.booking_id) ?? [];
    bucket.push(row);
    byBooking.set(row.booking_id, bucket);
  }
  return byBooking;
}

function groupDirectInvoices(
  direct: ScopedInvoice[],
  requested: ReadonlySet<string>,
  org: string,
): Map<string, ScopedInvoice[]> {
  const byBooking = new Map<string, ScopedInvoice[]>();
  const seenKeys = new Set<string>();
  for (const row of direct) {
    if (
      !requested.has(row.booking_id) ||
      row.organization_id !== org ||
      seenKeys.has(row.id) ||
      typeof row.occupies_booking_period !== "boolean"
    ) {
      throw new Error("Historial directo incompleto o inconsistente");
    }
    seenKeys.add(row.id);
    const bucket = byBooking.get(row.booking_id) ?? [];
    bucket.push(row);
    byBooking.set(row.booking_id, bucket);
  }
  return byBooking;
}

export async function loadInvoiceHistory(
  supabase: SupabaseClient,
  { org, group, contexts, budget, metrics }: PlanningReadScope,
): Promise<void> {
  for (const ids of batches(group.map((booking) => booking.id))) {
    const requested = new Set(ids);
    const [linked, direct] = await Promise.all([
      readAll<LinkedInvoice>(
        (last) => {
          let query = supabase.from("invoice_bookings")
            .select(
              `booking_id, invoice_id, invoices!inner(${INVOICE_FIELDS}, organization_id)`,
              { count: "exact" },
            )
            .in("booking_id", ids)
            .eq("invoices.organization_id", org)
            .order("booking_id")
            .order("invoice_id");
          if (last) {
            const booking = JSON.stringify(last.booking_id);
            const invoice = JSON.stringify(last.invoice_id);
            query = query.or(
              `booking_id.gt.${booking},and(booking_id.eq.${booking},invoice_id.gt.${invoice})`,
            );
          }
          return query;
        },
        budget,
        (row) => [row.booking_id, row.invoice_id],
        "history_linked",
        metrics,
      ),
      readAll<ScopedInvoice>(
        (last) => {
          let query = supabase.from("invoices")
            .select(`${INVOICE_FIELDS}, organization_id, booking_id`, {
              count: "exact",
            })
            .in("booking_id", ids)
            .eq("organization_id", org)
            .order("id");
          if (last) query = query.gt("id", last.id);
          return query;
        },
        budget,
        (row) => [row.id],
        "history_direct",
        metrics,
      ),
    ]);
    const linkedByBooking = groupLinkedInvoices(linked, requested, org);
    const directByBooking = groupDirectInvoices(direct, requested, org);
    for (const id of ids) {
      const context = contexts.get(id);
      if (context) {
        context.invoices = mergeLiveInvoiceHistory(
          linkedByBooking.get(id) ?? [],
          directByBooking.get(id) ?? [],
        );
      }
    }
  }
}

function resolveQuoteChargeSnapshot(
  id: string,
  complete: boolean,
  rows: Array<Record<string, unknown>>,
  rawResponse: unknown,
): { snapshot: unknown; invalid: boolean } {
  const snapshot = complete
    ? { complete: true, quotes: [rows.find((row) => row.quote_id === id)] }
    : rawResponse;
  let invalid = !complete;
  if (complete) {
    try {
      recurringQuoteCharges(snapshot, [id]);
    } catch {
      invalid = true;
    }
  }
  return { snapshot, invalid };
}

async function fetchQuoteChargeBatch(
  supabase: SupabaseClient,
  ids: string[],
  chargeByQuote: Map<string, { snapshot: unknown; invalid: boolean }>,
  metrics?: RecurringPerformance,
): Promise<void> {
  metrics?.count("charge_batches", 1);
  const readCharges = () =>
    supabase.rpc("get_quote_charge_availability", { p_quote_ids: ids });
  const { data, error } = metrics
    ? await metrics.measure("charges", readCharges)
    : await readCharges();
  if (error) throw error;
  const response = data as {
    complete?: unknown;
    quotes?: Array<Record<string, unknown>>;
  } | null;
  const rows = Array.isArray(response?.quotes) ? response.quotes : [];
  const seen = new Set(
    rows.map((row) => (row && typeof row === "object" ? row.quote_id : null)),
  );
  const complete = response?.complete === true &&
    rows.length === ids.length &&
    seen.size === ids.length &&
    ids.every((id) => seen.has(id));
  for (const id of ids) {
    chargeByQuote.set(id, resolveQuoteChargeSnapshot(id, complete, rows, data));
  }
}

export async function loadQuoteCharges(
  supabase: SupabaseClient,
  { group, contexts, metrics }: PlanningReadScope,
): Promise<void> {
  const quoteIds = unique(
    group
      .filter((booking) => !contexts.get(booking.id)?.quoteIssue)
      .map((booking) => booking.quote_id),
  );
  const chargeByQuote = new Map<
    string,
    { snapshot: unknown; invalid: boolean }
  >();
  metrics?.count("quote_ids", quoteIds.length);
  for (const ids of batches(quoteIds)) {
    await fetchQuoteChargeBatch(supabase, ids, chargeByQuote, metrics);
  }
  for (const booking of group) {
    const context = contexts.get(booking.id);
    const charge = chargeByQuote.get(booking.quote_id ?? "");
    if (context && charge && !context.quoteIssue) {
      context.chargeSnapshot = charge.snapshot;
      if (charge.invalid) context.quoteIssue = "quote_charge_review";
    }
  }
}
