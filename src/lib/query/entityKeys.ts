import { createEntityKeys } from "./createEntityKeys";

/**
 * Centralized cross-feature query key registry for React Query cache reads & invalidation.
 * Keeps features from importing each other's barrels solely to invalidate or share query keys.
 */

const bookingBaseKeys = createEntityKeys("bookings");

export const bookingKeys = {
  ...bookingBaseKeys,
  list: (filters: Record<string, unknown>) => bookingBaseKeys.byFilter(filters),
  byCustomer: (customerId: string) =>
    [...bookingBaseKeys.all, "customer", customerId] as const,
  byForklift: (forkliftId: string) =>
    [...bookingBaseKeys.all, "forklift", forkliftId] as const,
  /** M-17: prefijo para invalidar TODOS los listados por montacargas. */
  byForkliftAll: () => [...bookingBaseKeys.all, "forklift"] as const,
  /** Selector de entregas: incluye todas las variantes de visibilidad. */
  deliveryConfirmedAll: () => [...bookingBaseKeys.all, "delivery-confirmed"] as const,
  deliveryConfirmed: (visibility: string) =>
    [...bookingBaseKeys.all, "delivery-confirmed", visibility] as const,
  /** Prefijo del listado por rango de fechas (drilldown de utilización / calendario). */
  range: () => [...bookingBaseKeys.all, "range"] as const,
  extensions: (bookingId: string) =>
    [...bookingBaseKeys.detail(bookingId), "extensions"] as const,
  auditLogs: (bookingId: string) =>
    [...bookingBaseKeys.detail(bookingId), "audit-logs"] as const,
} as const;

export const fleetKeys = {
  all: ["fleet"] as const,
  occupiedForkliftIdsToday: () => [...fleetKeys.all, "occupied-forklift-ids-today"] as const,
} as const;

export const forkliftKeys = {
  all: ["forklifts"] as const,
  lists: () => [...forkliftKeys.all, "list"] as const,
  list: (filters: Record<string, unknown>) =>
    [...forkliftKeys.lists(), filters] as const,
  available: (params: Record<string, unknown>) =>
    [...forkliftKeys.all, "available", params] as const,
  saleAvailable: () => [...forkliftKeys.all, "sale-available"] as const,
  details: () => [...forkliftKeys.all, "detail"] as const,
  detail: (id: string) => [...forkliftKeys.details(), id] as const,
  financials: (id: string) => [...forkliftKeys.detail(id), "financials"] as const,
  location: (id: string) => [...forkliftKeys.detail(id), "location"] as const,
  map: () => [...forkliftKeys.all, "map"] as const,
} as const;

export const statusLogKeys = createEntityKeys("status_logs");
export const quoteAssignedForkliftKeys = createEntityKeys("quote_assigned_forklifts");

export const incomeStatementKeys = createEntityKeys("income_statement");

const baseReportKeys = createEntityKeys("report");

export const reportKeys = {
  ...baseReportKeys,
  utilizationByUnit: (start: string, end: string) =>
    [...baseReportKeys.all, "utilization-by-unit", start, end] as const,
  utilizationByModel: (start: string, end: string) =>
    [...baseReportKeys.all, "utilization-by-model", start, end] as const,
  profitByModel: (start: string, end: string) =>
    [...baseReportKeys.all, "profit-by-model", start, end] as const,
  revenueByMonth: (start: string, end: string) =>
    [...baseReportKeys.all, "revenue-by-month", start, end] as const,
  revenueMonthInvoices: (monthKey: string | null) =>
    [...baseReportKeys.all, "revenue-month-invoices", monthKey] as const,
  maintenanceCostByUnit: (start: string, end: string) =>
    [...baseReportKeys.all, "maintenance-cost-by-unit", start, end] as const,
} as const;

const invoiceBase = createEntityKeys("invoices");

export const invoiceKeys = {
  ...invoiceBase,
  byFilter: (filters: Record<string, unknown>) => invoiceBase.byFilter(filters),
  /** Alias retro-compatible para consumidores que usan `invoiceKeys.list(...)`. */
  list: (filters: Record<string, unknown>) => invoiceBase.byFilter(filters),
  withBalance: (params: {
    statuses?: readonly string[];
    dueFrom?: string | null;
    dueTo?: string | null;
    withBalanceOnly?: boolean;
    limit?: number | null;
    offset?: number | null;
  }) =>
    [
      ...invoiceBase.all,
      "with-balance",
      params.statuses ?? null,
      params.dueFrom ?? null,
      params.dueTo ?? null,
      params.withBalanceOnly ?? null,
      params.limit ?? null,
      params.offset ?? null,
    ] as const,
  upcoming: () => [...invoiceBase.all, "upcoming"] as const,
  nextNumber: () => [...invoiceBase.all, "next-number"] as const,
  byQuote: (quoteId: string) => [...invoiceBase.all, "quote", quoteId] as const,
  reconciliation: (filters: {
    from: string;
    to: string;
    fiscalState: string;
    env: string;
  }) => [...invoiceBase.all, "reconciliation", filters] as const,
} as const;

const quoteBase = createEntityKeys("quotes");

export const quoteKeys = {
  ...quoteBase,
  /** Lote C · DIFF 9c: query key para el siguiente folio de cotización. */
  nextNumber: () => [...quoteBase.all, "next-number"] as const,
} as const;

export const supplierBillKeys = createEntityKeys("supplier_bills");
export const cashFlowProjectionKeys = createEntityKeys("cash_flow_projection");
export const maintenanceLogKeys = createEntityKeys("maintenance_logs");
export const prospectKeys = createEntityKeys("prospects");
