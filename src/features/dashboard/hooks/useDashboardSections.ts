
import { differenceInDays, parseISO } from "date-fns";
import { useInsuranceAlerts } from "@/features/fleet";
import { useUpcomingInvoices } from "@/features/invoices";
import { useHasModuleAccess, useUserRole } from "@/hooks/rbac";
import { toMxn } from "@/lib/money";
import { hasFinancialAccess } from "@/lib/rbac";
import { nowMty } from "@/lib/utils";
import { dashboardPriority } from "../lib/dashboardPriority";
import {
  EMPTY_COUNTS,
  buildPieData,
  buildStatCards,
  mapMaintenanceAlerts,
  mapInvoiceBreakdown,
  mapMonthlyUtilization,
  mapRevenuePerUnit,
  mapCashFlow,
  buildFinancials,
  buildAlertsProps,
  dashboardAlertState,
  computeUtilizationPercent,
  financialSectionState,
} from "../lib/dashboardSectionHelpers";
import { useDashboardStats } from "./useDashboardStats";
import { useFinancialKpis } from "./useFinancialKpis";

function bucketFor(days: number): "0-30" | "31-60" | "61-90" | "90+" {
  if (days <= 30) return "0-30";
  if (days <= 60) return "31-60";
  if (days <= 90) return "61-90";
  return "90+";
}

function computeAgingBuckets(
  overdueInvoices: Array<{
    due_date: string;
    total: number | string;
    balance?: number | string | null;
    balance_mxn?: number | string | null;
    moneda?: string | null;
    tipo_cambio?: number | string | null;
    fx_missing?: boolean | null;
  }>,
) {
  const buckets = { "0-30": 0, "31-60": 0, "61-90": 0, "90+": 0 };
  const today = nowMty();
  for (const inv of overdueInvoices) {
    const days = differenceInDays(today, parseISO(inv.due_date));
    // BL-1.1 R5: usar balance_mxn calculado en `v_invoices_with_balance`
    // para no sumar USD como si fueran MXN.
    // FIX-FE-08: el fallback también debe convertir — sin toMxn una factura en
    // USD sin balance_mxn entraba al bucket como si fueran pesos (~18× menos).
    // H-2: factura en divisa sin tipo de cambio → se excluye del bucket en
    // vez de sumarse 1:1 como si fueran pesos.
    if (inv.fx_missing === true) continue;
    const amount = inv.balance_mxn != null
      ? Number(inv.balance_mxn)
      : toMxn(
          inv.balance != null ? Number(inv.balance) : Number(inv.total),
          inv.moneda,
          inv.tipo_cambio,
        );
    buckets[bucketFor(days)] += amount;
  }
  return Object.entries(buckets).map(([range, total]) => ({ range, total })).filter((b) => b.total > 0);
}

/**
 * Centraliza derivaciones del dashboard. Toda la lógica de mapping pura vive
 * en `dashboardSectionHelpers` para mantener este hook declarativo.
 */
/** Roles con acceso a KPIs financieros y a alertas de seguros (espejo de las RPC). */
function dashboardAccess(
  query: Pick<ReturnType<typeof useUserRole>, "data" | "isError" | "isLoading">,
  canReadInvoices: boolean,
) {
  const role = query.isError || query.isLoading ? undefined : query.data;
  const canSeeFinancials = role === "admin" || role === "administrativo" || role === "auditor";
  const canViewCollection = canSeeFinancials && canReadInvoices;
  return {
    priority: dashboardPriority(role, canViewCollection),
    canSeeFinancials,
    canViewFinancialCharts: hasFinancialAccess(role),
    canViewCollection,
    // R6-FE-03: get_insurance_alerts admite además dispatcher/mechanic. Ventas queda fuera.
    canSeeInsuranceAlerts: canSeeFinancials || role === "dispatcher" || role === "mechanic",
  };
}

export function useDashboardSections() {
  const { data: stats, isLoading, isError, error, isFetching, refetch } = useDashboardStats();
  // R14-L: mismos roles que admite get_financial_kpis (20260725050634).
  const roleQuery = useUserRole();
  const canReadInvoices = useHasModuleAccess("Facturas");
  const { priority, canSeeFinancials, canSeeInsuranceAlerts, canViewFinancialCharts, canViewCollection } = dashboardAccess(roleQuery, canReadInvoices);
  // Bug 6: exponer loading/error de los KPIs financieros — su query es
  // independiente de `useDashboardStats` y sin guard propio la sección
  // Finanzas renderizaba ceros falsos ($0) durante carga o fallo del RPC.
  const kpisQuery = useFinancialKpis(canSeeFinancials);
  const kpis = canSeeFinancials ? kpisQuery.data : undefined;
  const insuranceQuery = useInsuranceAlerts(canSeeInsuranceAlerts);
  // GUI-FE-05: ventas no consulta facturas (rol SELECT-only-denied → toast Forbidden).
  const upcomingInvoicesQuery = useUpcomingInvoices(canViewCollection);

  // La RPC cuenta toda la flota visible con la fecha de Monterrey y RLS por
  // empresa. Los listados de reservas y unidades tienen un límite de 500.
  const counts = stats?.fleet_counts ?? EMPTY_COUNTS;
  const activeFleet = counts.total - counts.retired - counts.sold;
  const utilizationPercent = computeUtilizationPercent(counts, activeFleet);

  // Do not reuse financial payloads cached by an earlier authorized session.
  const financialStats = canViewFinancialCharts ? stats : undefined;
  const overdueInvoices = canViewCollection ? financialStats?.overdue_invoices ?? [] : [];


  return {
    isLoading,
    priority,
    isError,
    error,
    isFetching,
    refetch,
    insuranceAlert: dashboardAlertState(canSeeInsuranceAlerts, insuranceQuery),
    collectionForecast: dashboardAlertState(canViewCollection, upcomingInvoicesQuery),
    utilizationPercent,
    overdueInvoices,
    canSeeFinancials,
    canViewFinancialCharts,
    outstandingRevenue: financialStats?.invoice_stats?.outstanding_revenue ?? 0,
    statCards: buildStatCards(counts, activeFleet),
    pieData: buildPieData(counts),
    agingBuckets: computeAgingBuckets(overdueInvoices),
    maintenanceAlerts: mapMaintenanceAlerts(stats?.maintenance_alerts),
    monthlyUtilization: mapMonthlyUtilization(stats),
    revenuePerUnit: mapRevenuePerUnit(financialStats),
    invoiceBreakdown: mapInvoiceBreakdown(financialStats?.invoice_stats?.breakdown),
    cashFlowData: mapCashFlow(financialStats),
    financials: buildFinancials(kpis),
    // Bug 6: la página decide skeleton/error para la sección Finanzas.
    financialsState: financialSectionState({
      isError: kpisQuery.isError,
      isLoading: kpis === undefined,
    }),
    financialsError: kpisQuery.error,
    financialsIsFetching: kpisQuery.isFetching,
    refetchFinancials: kpisQuery.refetch,
    pendingDeliveriesCount: stats ? stats.pending_deliveries_count : 0,
    alertsProps: buildAlertsProps(stats, kpis),
  };
}
