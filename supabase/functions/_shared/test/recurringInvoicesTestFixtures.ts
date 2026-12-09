// In-memory boundary fixtures only. No duplicate period, selection or money logic.
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.118.0";
import { buildSupabaseMock } from "./supabaseClientMock.ts";
import type { HistoricalInvoice } from "../../generate-recurring-invoices/invoiceHistory.ts";

export function bookingFixture(overrides: Record<string, unknown> = {}) {
  return {
    id: "booking-1",
    organization_id: "org-A",
    booking_number: "QA-1",
    customer_id: "customer-1",
    customer_name: "QA customer",
    quote_id: null,
    start_date: "2026-07-01",
    end_date: null,
    last_billed_date: null,
    monthly_rate: 3100,
    currency: "MXN",
    tipo_cambio: 1,
    updated_at: null,
    recurring_billing: true,
    status: "confirmed",
    forklifts: { name: "QA forklift", serial_number: "QA", monthly_rate: 9000 },
    quotes: null,
    ...overrides,
  };
}

export function invoiceFixture(
  overrides: Partial<HistoricalInvoice> = {},
): HistoricalInvoice {
  return {
    id: "invoice-1",
    invoice_number: "QA-INV-1",
    billing_period_start: "2026-06-01",
    billing_period_end: "2026-06-30",
    status: "draft",
    cfdi_status: null,
    occupies_booking_period: true,
    line_items: [],
    ...overrides,
  };
}

type Filters = Array<{ col: string; val: unknown }>;
export function planningFixture(options: {
  bookings?: ReturnType<typeof bookingFixture>[];
  linked?: Array<
    {
      booking_id?: string;
      invoices: (HistoricalInvoice & { organization_id?: string }) | null;
    }
  >;
  direct?: Array<
    HistoricalInvoice & { booking_id?: string; organization_id?: string }
  >;
  failTable?: string;
  effectiveExchangeRate?: number | null;
} = {}) {
  const queries: Array<{ table: string; filters: Filters }> = [];
  const bookings = options.bookings ?? [bookingFixture()];
  const response = (table: string, filters: Filters, data: unknown) => {
    queries.push({ table, filters });
    return {
      data,
      error: options.failTable === table ? new Error(`failed ${table}`) : null,
    };
  };
  const mock = buildSupabaseMock({
    selectsByFilter: {
      bookings: (filters) =>
        response(
          "bookings",
          filters,
          bookings.filter((row) =>
            filters.every(({ col, val }) =>
              row[col as keyof typeof row] === val
            )
          ),
        ),
      organization_customers: (filters) =>
        response(
          "organization_customers",
          filters,
          !filters.some((filter) =>
              filter.col === "customer_id" && Array.isArray(filter.val)
            )
            ? {
              tax_rate: filters.find((filter) =>
                  filter.col === "organization_id"
                )?.val === "org-B"
                ? 8
                : 16,
              uso_cfdi: "G03",
            }
            : [
              {
                organization_id: "org-A",
                customer_id: "customer-1",
                tax_rate: 16,
                uso_cfdi: "G03",
              },
              {
                organization_id: "org-B",
                customer_id: "customer-1",
                tax_rate: 8,
                uso_cfdi: "G03",
              },
            ].filter((row) =>
              filters.every(({ col, val }) =>
                Array.isArray(val)
                  ? val.includes(row[col as keyof typeof row])
                  : row[col as keyof typeof row] === val
              )
            ),
        ),
      invoice_bookings: (filters) =>
        response(
          "invoice_bookings",
          filters,
          (options.linked ?? []).map((row) => ({
            ...row,
            booking_id: row.booking_id ?? bookings[0]?.id,
            invoice_id: row.invoices?.id,
            invoices: row.invoices
              ? {
                organization_id: bookings[0]?.organization_id,
                ...row.invoices,
              }
              : null,
          })),
        ),
      invoices: (filters) =>
        response(
          "invoices",
          filters,
          (options.direct ?? []).map((row) => ({
            booking_id: bookings[0]?.id,
            organization_id: bookings[0]?.organization_id,
            ...row,
          })),
        ),
      organization_memberships: (filters) =>
        response("organization_memberships", filters, [{
          organization_id: "org-A",
        }]),
      organizations: (filters) =>
        response("organizations", filters, [{ id: "org-A", is_active: true }]),
    },
    rpcs: {
      get_effective_exchange_rate: {
        data:
          options.effectiveExchangeRate && options.effectiveExchangeRate > 0 &&
            options.effectiveExchangeRate !== 1
            ? [{
              series_id: "SF60653",
              currency: "USD",
              rate_date: "2026-07-21",
              rate: options.effectiveExchangeRate,
              source: "banxico",
              fetched_at: "2026-07-21T12:00:00Z",
            }]
            : [],
        error: null,
      },
      get_quote_charge_availability: {
        data: { complete: true, quotes: [] },
        error: null,
      },
      create_recurring_invoice: {
        data: { invoice_id: "created-1", invoice_number: "QA-NEW" },
        error: null,
      },
    },
  });
  return { ...mock, client: mock.client as unknown as SupabaseClient, queries };
}
