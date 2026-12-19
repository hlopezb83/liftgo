import { useEntityMutation } from "@/hooks/useEntityMutation";
import { createEntityKeys } from "@/lib/query/createEntityKeys";
import { invokeEdgeFunction } from "@/lib/supabase/invokeEdgeFunction";
import { notifyWarning } from "@/lib/ui/appFeedback";
import { formatRecurringFailure } from "../../lib/formatRecurringFailure";
import { invoiceKeys } from "../../lib/queryKeys";

export interface GenerateRecurringResponse {
  invoicesCreated?: number;
  bookingsBilled?: number;
  created?: Array<{
    bookingIds: string[];
    invoiceId: string;
    invoiceNumber: string | null;
  }>;
  alreadyExisting?: Array<{
    bookingIds: string[];
    invoiceId: string;
    invoiceNumber: string | null;
  }>;
  failed?: Array<{ bookingIds: string[]; error: string }>;
  /** R6-F5: periodos NO facturados porque la tarifa pudo cambiar. */
  skippedStaleRate?: Array<{
    bookingIds: string[];
    periodStart: string;
    periodEnd: string;
  }>;
}

export interface GenerateRecurringArgs {
  includeFuturePeriods?: boolean;
  futureThroughMonth?: string;
  bookingIds?: string[];
  /**
   * R9-18: combinaciones reserva + periodo seleccionadas. Cuando viene, el
   * edge factura EXCLUSIVAMENTE esos periodos (no todos los de la reserva).
   */
  selections?: Array<{ bookingId: string; periodStart: string; expectedFingerprint?: string }>;
  /** R6-F5: confirmación explícita para facturar periodos con tarifa dudosa. */
  allowStaleRate?: boolean;
}

function pluralize(count: number, singular: string, plural: string) {
  return count === 1 ? singular : `${count} ${plural}`;
}

function notifyRecurringOutcome(result: GenerateRecurringResponse, onShowDetails?: () => void) {
  // BL-008 + R6-F5: consolidar advertencias parciales en un solo toast para
  // evitar avisos apilados cuando hay fallas y periodos omitidos juntos.
  const failed = result?.failed ?? [];
  const skipped = result?.skippedStaleRate ?? [];
  if (failed.length === 0 && skipped.length === 0) return;

  const action = onShowDetails ? { action: { label: "Ver reservas", onClick: onShowDetails } } : {};
  const failedTitle = pluralize(failed.length, "1 reserva no se facturó", "reservas no se facturaron");
  const skippedTitle = pluralize(skipped.length, "1 periodo omitido por cambio de tarifa", "periodos omitidos por cambio de tarifa");
  if (failed.length > 0 && skipped.length > 0) {
    notifyWarning({
      title: `${failedTitle} y ${skippedTitle}`,
      description: formatRecurringFailure(failed[0]?.error).slice(0, 120),
      error: failed[0]?.error,
      context: { failed, skippedStaleRate: skipped },
      ...action,
    });
    return;
  }
  if (failed.length > 0) {
    notifyWarning({
      title: failedTitle,
      description: formatRecurringFailure(failed[0]?.error).slice(0, 140),
      error: failed[0]?.error,
      context: { failed },
      ...action,
    });
    return;
  }
  notifyWarning({
    title: pluralize(skipped.length, "1 periodo no facturado por cambio de tarifa", "periodos no facturados por cambio de tarifa"),
    description: "La reserva se actualizó después del periodo. Revisa la tarifa y confirma para facturarlos.",
    context: { skippedStaleRate: skipped },
  });
}

/**
 * Ejecuta la generación real de facturas recurrentes.
 * Si se pasan `bookingIds`, genera SOLO esas; si no, todas las elegibles.
 */
export function useGenerateRecurringInvoices(options?: { onShowDetails?: () => void }) {
  return useEntityMutation({
    mutationFn: async (
      args?: GenerateRecurringArgs,
    ): Promise<GenerateRecurringResponse> => {
      const result = await invokeEdgeFunction<GenerateRecurringResponse>(
        "generate-recurring-invoices",
        {
          body: {
            preview: false,
            includeFuturePeriods: args?.includeFuturePeriods === true,
            futureThroughMonth: args?.includeFuturePeriods ? args.futureThroughMonth : undefined,
            bookingIds: args?.bookingIds,
            selections: args?.selections,
            allowStaleRate: args?.allowStaleRate === true,
          },
        },
      );
      notifyRecurringOutcome(result, options?.onShowDetails);
      return result;
    },
    invalidateKeys: [invoiceKeys.all, createEntityKeys("bookings").all, createEntityKeys("cash_flow_projection").all],
    errorTitle: "Error al generar facturas",
  });
}
