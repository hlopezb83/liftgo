import { useQueryClient } from "@tanstack/react-query";
import { useRef } from "react";
import { satStatusLabel } from "@/features/feedback";
import { useEntityMutation } from "@/hooks/useEntityMutation";
import { supabase } from "@/integrations/supabase/client";
import type { TablesInsert } from "@/integrations/supabase/types";
import { cashFlowProjectionKeys, incomeStatementKeys, reportKeys } from "@/lib/query/entityKeys";
import { operationSummaryKeys } from "@/lib/query/operationSummaryKeys";
import { invokeEdgeFunction } from "@/lib/supabase/invokeEdgeFunction";
import { notifyInfo, notifySuccess, notifyWarning } from "@/lib/ui/appFeedback";
import { notifyCfdiError } from "../../lib/notifyCfdiError";
import { isPacPending } from "../../lib/pacPending";
import { creditNoteKeys, invoiceKeys } from "../../lib/queryKeys";

/**
 * Keys invalidadas tras cualquier mutación de nota de crédito:
 * el árbol de credit_notes + invoices y el estado de resultados.
 */
const CREDIT_NOTE_INVALIDATIONS = [
  creditNoteKeys.all,
  invoiceKeys.all,
  incomeStatementKeys.all,
  reportKeys.all,
  cashFlowProjectionKeys.all,
  operationSummaryKeys.dashboardFinancialKpis.all,
] as const;

export function useCreateCreditNote() {
  const queryClient = useQueryClient();
  const stampContextRef = useRef<{ folio?: string | null } | null>(null);
  return useEntityMutation({
    // Multi-organización: organization_id lo resuelve la base, el cliente no lo envía.
    mutationFn: async (input: Omit<TablesInsert<"credit_notes">, "credit_note_number" | "organization_id"> & { stamp?: boolean }) => {
      stampContextRef.current = null;
      const { stamp, ...payload } = input;
      const { data: numberData, error: numErr } = await supabase.rpc("next_draft_credit_note_number");
      if (numErr) throw numErr;
      // organization_id lo asigna la base (default/trigger), no el formulario.
      const insertPayload = {
        ...payload,
        credit_note_number: numberData as string,
      } as TablesInsert<"credit_notes">;
      const { data: created, error } = await supabase
        .from("credit_notes")
        .insert(insertPayload)
        .select()
        .single();
      if (error) throw error;
      if (stamp) {
        stampContextRef.current = { folio: created.credit_note_number };
        try {
          await invokeEdgeFunction("stamp-credit-note", {
            body: { credit_note_id: created.id },
          });
          stampContextRef.current = null;
        } catch (stampErr) {
          // A timeout or 202 can mean the PAC owns a live CFDI. Retain the
          // local note so the reconciler has its external_id and organization.
          await Promise.all(CREDIT_NOTE_INVALIDATIONS.map((queryKey) =>
            queryClient.invalidateQueries({ queryKey })
          ));
          throw stampErr;
        }
      }

      return { created, stamped: !!stamp };
    },
    invalidateKeys: CREDIT_NOTE_INVALIDATIONS,
    errorTitle: "Error al crear nota de crédito",
    // Toast condicional según si se timbró — no encaja en `successMsg` fijo.
    onSuccess: ({ stamped }) => {
      notifySuccess(stamped ? "Nota de crédito timbrada" : "Nota de crédito creada");
    },
    onError: (error) => {
      const stampContext = stampContextRef.current;
      stampContextRef.current = null;
      if (isPacPending(error)) {
        notifyInfo("Nota de crédito creada; Facturapi aceptó el timbrado y espera el UUID.", { durationMs: 10_000 });
        return true;
      }
      if (stampContext) {
        notifyCfdiError({ error, phase: "Timbrado nota de crédito", folio: stampContext.folio });
        return true;
      }
    },
  });
}

export function useStampCreditNote() {
  const queryClient = useQueryClient();
  return useEntityMutation({
    mutationFn: async (creditNoteId: string) => {
      return await invokeEdgeFunction("stamp-credit-note", {
        body: { credit_note_id: creditNoteId },
      });
    },
    invalidateKeys: CREDIT_NOTE_INVALIDATIONS,
    successMsg: "Nota de crédito timbrada",
    errorTitle: "Error al timbrar nota de crédito",
    onError: (error) => {
      if (isPacPending(error)) {
        notifyInfo("Solicitud de timbrado recibida. La nota de crédito sigue pendiente; consulta su estado para confirmar el resultado.", { durationMs: 10_000 });
        void queryClient.invalidateQueries({ queryKey: creditNoteKeys.all });
        return true;
      }
      notifyCfdiError({ error, phase: "Timbrado nota de crédito" });
      return true;
    },
  });
}

export function useCancelCreditNote() {
  const queryClient = useQueryClient();
  return useEntityMutation({
    mutationFn: async (input: { creditNoteId: string; motive: string; substitutionUuid?: string | null }) => {
      return await invokeEdgeFunction<{ cancellation_status: string }>(
        "cancel-credit-note",
        {
          body: {
            credit_note_id: input.creditNoteId,
            motive: input.motive,
            substitution_uuid: input.substitutionUuid ?? undefined,
          },
        },
      );
    },
    invalidateKeys: CREDIT_NOTE_INVALIDATIONS,
    errorTitle: "Error al cancelar nota de crédito",
    onError: (error) => {
      if ((error as Error & { code?: string }).code !== "PAC_UNCERTAIN") {
        notifyCfdiError({ error, phase: "Cancelación nota de crédito" });
        return true;
      }
      notifyWarning(
        { title: "Cancelación en verificación", description: "El PAC no confirmó el resultado. La nota de crédito quedó con cancelación pendiente y el sistema consultará su estado automáticamente. No vuelvas a cancelar; revisa en unos minutos." },
        { durationMs: 15000 },
      );
      for (const queryKey of CREDIT_NOTE_INVALIDATIONS) void queryClient.invalidateQueries({ queryKey });
      return true;
    },
    // El SAT puede devolver `accepted`, `in_progress`, etc. — mostramos toast
    // diferenciado según el estado real de la cancelación.
    onSuccess: (data) => {
      const s = data?.cancellation_status;
      if (s === "accepted") notifySuccess("Nota de crédito cancelada");
      else notifyInfo(satStatusLabel(s));
    },
  });
}

export function useDeleteCreditNote() {
  return useEntityMutation({
    mutationFn: async (creditNoteId: string) => {
      const { error } = await supabase.from("credit_notes").delete().eq("id", creditNoteId);
      if (error) throw error;
    },
    invalidateKeys: [creditNoteKeys.all],
    successMsg: "Nota de crédito eliminada",
    errorTitle: "Error al eliminar",
  });
}
