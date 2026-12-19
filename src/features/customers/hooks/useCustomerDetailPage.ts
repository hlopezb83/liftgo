import { useState } from "react";
import { useHasFinancialAccess, useUserRole } from "@/hooks/rbac";
import { isValidUuid } from "@/lib/isValidUuid";
import { useCustomerDetailActions } from "./customerDetail/useCustomerDetailActions";
import { useCustomerDetailDialogs } from "./customerDetail/useCustomerDetailDialogs";
import { useCustomerProfitability } from "./useCustomerProfitability";
import { useCustomer, useCustomerPortalAccount } from "./useCustomers";
import { useCustomerSummary } from "./useCustomerSummary";
import type { Customer } from "./customerQueries";

const EDIT_FIELDS = [
  "name", "email", "phone", "address", "notes", "website", "contact_person",
  "rfc", "regimen_fiscal", "uso_cfdi", "domicilio_fiscal_cp", "representante_legal",
] as const;

type EditField = (typeof EDIT_FIELDS)[number];

function buildEditInitialData(
  customer: Customer | undefined | null,
): (Record<EditField, string> & { tax_rate: string }) | undefined {
  if (!customer) return undefined;
  const result = {} as Record<EditField, string>;
  for (const k of EDIT_FIELDS) {
    const v = customer[k as keyof Customer];
    result[k] = typeof v === "string" ? v : "";
  }
  // FIX-3: la tasa de IVA se edita como texto (vacío = usar el 16% default).
  const rate = (customer as { tax_rate?: number | string | null }).tax_rate;
  return { ...result, tax_rate: rate == null ? "" : String(rate) };
}


type CustomerSummary = NonNullable<ReturnType<typeof useCustomerSummary>["data"]>;

// R7-21.5: reservas activas = estados que impiden archivar el cliente.
// Coherente con la máquina de estados de bookings (confirmed/active).
const ACTIVE_BOOKING_STATUSES = new Set(["confirmed", "active"]);

function computeCustomerTotals(summary: CustomerSummary | undefined) {
  const bookings = summary?.bookings ?? [];
  const invoices = summary?.invoices ?? [];
  const activeBookingsCount = bookings.filter((b) => ACTIVE_BOOKING_STATUSES.has(b.status)).length;
  const totalInvoiced = Number(summary?.totals.total_invoiced ?? 0);
  const totalPaid = Number(summary?.totals.total_paid ?? 0);
  // Saldo pendiente canónico: mismo cálculo que impone el backend al archivar
  // (`customer_outstanding_balance`). Fallback defensivo al neto facturado.
  const outstanding = summary?.totals.outstanding_revenue != null
    ? Number(summary.totals.outstanding_revenue)
    : totalInvoiced - totalPaid - Number(summary?.totals.total_credited ?? 0);
  return {
    bookings, invoices, activeBookingsCount, totalInvoiced, totalPaid, outstanding,
    hasDependencies: bookings.length > 0 || invoices.length > 0,
  };
}

export function useCustomerDetailPage(id: string | undefined) {
  // R9 (defensa): si el segmento de ruta no es un UUID válido (p. ej. "new"
  // colado por una ruta mal armada) no disparamos ningún fetch — se muestra
  // el estado "Cliente no encontrado" en vez de un error SQL crudo.
  const validId = isValidUuid(id) ? id : undefined;
  // E3: `isError`/`refetch` se exponen para que la página distinga "falló la
  // consulta" de "el cliente no existe" (antes ambos caían en el mismo vacío).
  const { data: customer, isLoading, isError, error, refetch } = useCustomer(validId);
  const summaryQuery = useCustomerSummary(validId);
  // A failed background refresh may retain data; it is no longer a valid summary.
  const summary = summaryQuery.isSuccess && !summaryQuery.isError ? summaryQuery.data : undefined;
  const summaryReady = !!summary;
  const canSeeFinancials = useHasFinancialAccess();
  const { data: profitability } = useCustomerProfitability(canSeeFinancials ? validId : undefined);
  const { data: role } = useUserRole();

  const dialogs = useCustomerDetailDialogs();
  // Snapshot de la relación comercial al ABRIR el diálogo de edición
  // (patrón R5-09 de facturas). Sin él, un refetch de `useCustomer` mientras el
  // diálogo está abierto actualiza `relation_updated_at` en vivo y el guardado
  // pisa cambios ajenos (lost update).
  // useState (no ref): el snapshot sólo se escribe en el handler de apertura
  // del diálogo y se lee como estado — leer un ref durante render está
  // prohibido por react-hooks/refs.
  const [relationUpdatedAt, setRelationUpdatedAt] = useState<string | null>(null);
  const setEditOpen = (open: boolean) => {
    if (open) setRelationUpdatedAt(customer?.relation_updated_at ?? null);
    dialogs.setEditOpen(open);
  };
  const actions = useCustomerDetailActions({
    id,
    expectedUpdatedAt: relationUpdatedAt,
    setInviteOpen: dialogs.setInviteOpen,
    setEditOpen: dialogs.setEditOpen,
  });

  const totals = computeCustomerTotals(summary);
  const { bookings, invoices, activeBookingsCount, totalInvoiced, totalPaid, outstanding, hasDependencies } = totals;
  // Tramo 9: el acceso al portal se decide por la cuenta de portal de ESTA
  // empresa (`customer_portal_accounts`), no por el vínculo global legado
  // `customers.user_id`, que un cliente compartido puede tener en otra empresa.
  const { data: portalAccount } = useCustomerPortalAccount(validId);
  const hasPortalAccess = !!portalAccount;

  return {
    isLoading, isError, error, refetch, customer: customer ?? undefined, summary, profitability, role,
    summaryReady, summaryLoading: summaryQuery.isPending,
    summaryIsError: summaryQuery.isError || (!summaryQuery.isPending && !summaryReady),
    summaryError: summaryQuery.error, summaryFetching: summaryQuery.isFetching,
    summaryActionsReady: summaryReady && !summaryQuery.isFetching, refetchSummary: summaryQuery.refetch,
    bookings, invoices, activeBookingsCount,
    totalInvoiced, totalPaid, outstanding,
    hasPortalAccess, hasDependencies,
    editInitialData: buildEditInitialData(customer),
    ...dialogs,
    setEditOpen,
    ...actions,
  };
}
