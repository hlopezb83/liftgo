import { useEntityMutation } from "@/lib/hooks/useEntityMutation";
import { invokeEdgeFunction } from "@/lib/supabase/invokeEdgeFunction";
import { notifyInfo, notifySuccess, notifyWarning } from "@/lib/ui/appFeedback";
import { useQueryClient } from "@tanstack/react-query";
import { invoiceBookingKeys, invoiceKeys } from "../../lib/queryKeys";
interface CancelCfdiVars {
  invoiceId: string;
  motive: string;
  substitutionUuid?: string | null;
  cancellationReason?: string | null;
}

interface CancelCfdiResponse {
  warning?: string;
  cancellation_status?: string;
  accepted?: boolean;
  error?: string;
}

/**
 * Cancela un CFDI timbrado vía edge function `cancel-cfdi`.
 */
export const PAC_UNCERTAIN_CANCEL_TITLE = "Cancelación en verificación";
export const PAC_UNCERTAIN_CANCEL_DESCRIPTION =
  "El PAC no confirmó el resultado. La factura quedó con cancelación pendiente y el sistema consultará su estado automáticamente. No vuelvas a cancelar; revisa en unos minutos.";

export function useCancelCfdi() {
  const queryClient = useQueryClient();
  return useEntityMutation({
    mutationFn: async ({ invoiceId, motive, substitutionUuid, cancellationReason }: CancelCfdiVars): Promise<CancelCfdiResponse> => {
      return await invokeEdgeFunction<CancelCfdiResponse>("cancel-cfdi", {
        body: {
          invoice_id: invoiceId,
          motive,
          substitution_uuid: substitutionUuid || undefined,
          cancellation_reason: cancellationReason || undefined,
        },
      });
    },
    // N-B2: al cancelar hay que refrescar también el pivote, si no la reserva
    // sigue bloqueada para re-facturar hasta que expire el caché.
    invalidateKeys: [invoiceKeys.all, invoiceBookingKeys.all],
    invalidateKeysFn: (_data, { invoiceId }) => [invoiceKeys.detail(invoiceId)],
    errorTitle: "Error al cancelar",
    // PAC_UNCERTAIN no es una falla: el backend dejó la cancelación pendiente
    // y pide no reintentar. Se muestra como aviso, no como error.
    onError: (error, { invoiceId }) => {
      if ((error as Error & { code?: string }).code !== "PAC_UNCERTAIN") return false;
      notifyWarning(
        { title: PAC_UNCERTAIN_CANCEL_TITLE, description: PAC_UNCERTAIN_CANCEL_DESCRIPTION },
        { durationMs: 15000 },
      );
      void queryClient.invalidateQueries({ queryKey: invoiceKeys.detail(invoiceId) });
      void queryClient.invalidateQueries({ queryKey: invoiceKeys.all });
      return true;
    },
    onSuccess: (data) => {
      if (data?.accepted) {
        notifySuccess("CFDI cancelado ante el SAT");
      } else {
        notifyInfo("Solicitud de cancelación enviada al SAT");
      }
      if (data?.warning) notifyWarning({ title: data.warning });
    },
  });
}
