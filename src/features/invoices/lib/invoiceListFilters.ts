import { INVOICE_FISCAL_LABELS, type InvoiceFiscalFilter } from "./invoiceFiscalStatus";

export type InvoiceStatusFilter = "all" | "draft" | "sent" | "partial" | "paid" | "overdue";

export const INVOICE_STATUS_FILTERS: readonly InvoiceStatusFilter[] = [
  "all",
  "draft",
  "sent",
  "partial",
  "paid",
  "overdue",
];

export type InvoiceCfdiFilter = "all" | InvoiceFiscalFilter;

export const INVOICE_CFDI_FILTERS: readonly InvoiceCfdiFilter[] = [
  "all",
  "pending",
  "stamping",
  "stamped",
  "error",
  "cancellation_pending",
  "cancelled",
];

export const INVOICE_CFDI_LABELS: Record<InvoiceCfdiFilter, string> = {
  all: "Todos",
  ...INVOICE_FISCAL_LABELS,
  stamping: "Timbrado en proceso",
};

export interface InvoiceListFilters extends Record<string, unknown> {
  search: string;
  status: InvoiceStatusFilter;
  cfdi: InvoiceCfdiFilter;
  from?: string;
  to?: string;
}

const ISO_DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

export function normalizeInvoiceStatusFilter(value: string | null | undefined): InvoiceStatusFilter {
  switch (value) {
    case "draft":
      return "draft";
    case "sent":
      return "sent";
    case "partial":
      return "partial";
    case "paid":
      return "paid";
    case "overdue":
      return "overdue";
    default:
      return "all";
  }
}

export function normalizeInvoiceCfdiFilter(value: string | null | undefined): InvoiceCfdiFilter {
  switch (value) {
    case "pending":
      return "pending";
    case "stamping":
      return "stamping";
    case "cancellation_pending":
      return "cancellation_pending";
    case "stamped":
      return "stamped";
    case "error":
      return "error";
    case "cancelled":
      return "cancelled";
    default:
      return "all";
  }
}

export function normalizeInvoiceSearch(value: string | null | undefined): string {
  return (value ?? "").trim();
}

export function normalizeInvoiceDateParam(value: string | null | undefined): string | undefined {
  if (!value || !ISO_DAY_RE.test(value)) return undefined;
  return value;
}

export function createInvoiceListFilters(input?: Partial<InvoiceListFilters>): InvoiceListFilters {
  const filters: InvoiceListFilters = {
    search: normalizeInvoiceSearch(input?.search),
    status: normalizeInvoiceStatusFilter(input?.status),
    cfdi: normalizeInvoiceCfdiFilter(input?.cfdi),
  };

  const from = normalizeInvoiceDateParam(input?.from);
  const to = normalizeInvoiceDateParam(input?.to);

  if (from) filters.from = from;
  if (to) filters.to = to;

  return filters;
}

export function createInvoiceListFilterKey(input?: Partial<InvoiceListFilters>): string {
  const filters = createInvoiceListFilters(input);
  return [filters.status, filters.cfdi, filters.search, filters.from ?? "", filters.to ?? ""].join("|");
}

export function createInvoiceListQueryKey(input?: Partial<InvoiceListFilters>): unknown[] {
  const filters = createInvoiceListFilters(input);
  return [
    "invoices",
    "list",
    "filters",
    filters.status,
    filters.cfdi,
    filters.search,
    filters.from ?? null,
    filters.to ?? null,
  ];
}

/**
 * B5-06: `_` también es comodín en `ilike` (coincide con cualquier carácter),
 * por eso se neutraliza junto con `%`, comas y paréntesis del filtro `or()`.
 */
export function sanitizeInvoiceSearchForQuery(value: string): string {
  return value.replace(/[%_,()]/g, " ").trim();
}

