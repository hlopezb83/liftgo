import { useQueryClient } from "@tanstack/react-query";
import { useEntityMutation } from "@/hooks/useEntityMutation";
import { bookingKeys } from "@/lib/query/entityKeys";
import { invokeEdgeFunction } from "@/lib/supabase/invokeEdgeFunction";
import { notifyInfo, notifySuccess, notifyWarning } from "@/lib/ui/appFeedback";
import { setExtensionRebillAuthorization, type ExtensionRebillChoice } from "../../lib/extensionRebillRpc";
import { notifyCfdiError } from "../../lib/notifyCfdiError";
import { invoiceBookingKeys, invoiceKeys } from "../../lib/queryKeys";
interface CancelCfdiVars {
  invoiceId: string;
  motive: string;
  substitutionUuid?: string | null;
  cancellationReason?: string | null;
  /**
   * Solo cuando la factura cobra una extensión de reserva: decisión de
   * liberarla (o no) en cuanto la cancelación quede confirmada.
   */
  rebill?: ExtensionRebillChoice | null;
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
const PAC_UNCERTAIN_CANCEL_TITLE = "Cancelación en verificación";
const PAC_UNCERTAIN_CANCEL_DESCRIPTION =
  "El PAC no confirmó el resultado. La factura quedó con cancelación pendiente y el sistema consultará su estado automáticamente. No vuelvas a cancelar; revisa en unos minutos.";

export function useCancelCfdi() {
  const queryClient = useQueryClient();
  return useEntityMutation({
    mutationFn: async ({ invoiceId, motive, substitutionUuid, cancellationReason, rebill }: CancelCfdiVars): Promise<CancelCfdiResponse> => {
      if (rebill?.authorize) {
        // Se registra ANTES de cancelar: la respuesta del SAT puede llegar de
        // inmediato y la liberación ocurre en la misma confirmación.
        await setExtensionRebillAuthorization(invoiceId, rebill);
      } else if (rebill) {
        // Sin autorización: se retira cualquiera anterior. No debe impedir cancelar.
        await setExtensionRebillAuthorization(invoiceId, rebill).catch(() => undefined);
      }
      try {
        return await invokeEdgeFunction<CancelCfdiResponse>("cancel-cfdi", {
          body: {
            invoice_id: invoiceId,
            motive,
            substitution_uuid: substitutionUuid || undefined,
            cancellation_reason: cancellationReason || undefined,
          },
        });
      } catch (error) {
        // PAC_UNCERTAIN deja la cancelación pendiente: la autorización sigue
        // vigente. Cualquier otra falla la retira para que no se aplique a una
        // cancelación posterior que nadie autorizó.
        if (rebill?.authorize && (error as Error & { code?: string }).code !== "PAC_UNCERTAIN") {
          await setExtensionRebillAuthorization(invoiceId, { authorize: false, reason: "" }).catch(() => undefined);
        }
        throw error;
      }
    },
    // N-B2: al cancelar hay que refrescar también el pivote, si no la reserva
    // sigue bloqueada para re-facturar hasta que expire el caché.
    invalidateKeys: [invoiceKeys.all, invoiceBookingKeys.all, bookingKeys.all],
    invalidateKeysFn: (_data, { invoiceId }) => [invoiceKeys.detail(invoiceId)],
    errorTitle: "Error al cancelar",
    // PAC_UNCERTAIN no es una falla: el backend dejó la cancelación pendiente
    // y pide no reintentar. Se muestra como aviso, no como error.
    onError: (error, { invoiceId }) => {
      if ((error as Error & { code?: string }).code !== "PAC_UNCERTAIN") {
        notifyCfdiError({ error, phase: "Cancelación CFDI" });
        return true;
      }
      notifyWarning(
        { title: PAC_UNCERTAIN_CANCEL_TITLE, description: PAC_UNCERTAIN_CANCEL_DESCRIPTION },
        { durationMs: 15000 },
      );
      void queryClient.invalidateQueries({ queryKey: invoiceKeys.detail(invoiceId) });
      void queryClient.invalidateQueries({ queryKey: invoiceKeys.all });
      return true;
    },
    onSuccess: (data, { rebill }) => {
      if (data?.accepted) {
        notifySuccess(
          rebill?.authorize
            ? "CFDI cancelado ante el SAT. La extensión quedó lista para refacturar"
            : "CFDI cancelado ante el SAT",
        );
      } else {
        notifyInfo(
          rebill?.authorize
            ? "Solicitud de cancelación enviada al SAT. La extensión se liberará al confirmarse"
            : "Solicitud de cancelación enviada al SAT",
        );
      }
      if (data?.warning) notifyWarning({ title: data.warning });
    },
  });
}
