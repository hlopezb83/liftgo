import type { FacturapiMode } from "../client.ts";
import {
  type DocumentRow,
  type ProcessorContext,
  resolveProcessorDocument,
} from "./processorTypes.ts";
import {
  decideLookupOutcome,
  decideXmlFailure,
  MAX_LOOKUP_MISSES,
  MAX_STAMPING_ATTEMPTS,
} from "./decisions.ts";
import {
  applyCommonLookupOutcome,
  downloadAndArchiveCfdiFiles,
  handleMissingXmlResult,
  lookupPacSafe,
  runReconcileLoop,
} from "./reconcileRunner.ts";
import {
  processFolioPendingRow,
  recoverRepFolio,
  selectRepFolios,
  selectStuckPayments,
} from "./repFolioRecovery.ts";

export { selectRepFolios, selectStuckPayments };

function repIdentity(payment: DocumentRow) {
  return {
    mode: payment.rep_facturapi_env,
    documentId: payment.id as string,
    providerId: payment.rep_facturapi_id,
    uuid: payment.rep_cfdi_uuid,
    type: "P" as const,
  };
}

function createRepPersister(
  admin: ProcessorContext["admin"],
  results: ProcessorContext["results"],
  paymentId: string,
  orgId: unknown,
  claimedAt: string,
) {
  return async (patch: Record<string, unknown>, op: string): Promise<boolean> => {
    try {
      const { data, error } = await admin.from("payments")
        .update(patch)
        .eq("id", paymentId)
        .eq("organization_id", orgId)
        .eq("rep_cfdi_status", "stamping")
        .eq("rep_stamping_started_at", claimedAt)
        .select("id")
        .maybeSingle();
      if (!error && data) return true;
      results.push({
        invoice_id: paymentId,
        status: "rep_persistence_error",
        error: error?.message ?? `REP ${op} update affected no rows`,
      });
    } catch (err) {
      results.push({
        invoice_id: paymentId,
        status: "rep_persistence_error",
        error: err instanceof Error ? err.message : String(err),
      });
    }
    return false;
  };
}

async function resolveRepLookup(input: {
  p: DocumentRow;
  paymentId: string;
  mode: FacturapiMode;
  client: NonNullable<Awaited<ReturnType<typeof resolveProcessorDocument>>>["client"];
  persist: (patch: Record<string, unknown>, op: string) => Promise<boolean>;
  results: ProcessorContext["results"];
}): Promise<{ facturapiId: string; repUuid: string } | null> {
  const { p, paymentId, mode, client, persist, results } = input;
  const pac = await lookupPacSafe(
    client,
    paymentId,
    p.rep_facturapi_id as string | null,
    p.rep_cfdi_uuid as string | null,
    "REP",
  );
  const lookupAttempts = p.rep_lookup_attempts as number | null;
  const outcome = decideLookupOutcome(pac, lookupAttempts);

  if (outcome.kind === "recover") {
    if (
      (!p.rep_facturapi_id || !p.rep_cfdi_uuid) &&
      !(await persist({
        rep_facturapi_id: outcome.facturapi_id,
        rep_facturapi_env: mode,
        rep_cfdi_uuid: outcome.uuid,
        rep_lookup_attempts: 0,
      }, "recover identifiers"))
    ) return null;
    return {
      facturapiId: (p.rep_facturapi_id as string | null) ?? outcome.facturapi_id,
      repUuid: (p.rep_cfdi_uuid as string | null) ?? outcome.uuid,
    };
  }

  await applyCommonLookupOutcome(outcome, {
    documentId: paymentId,
    mode,
    cancelledKey: "rep",
    persist,
    results,
    statuses: {
      canceled: "rep_pac_canceled",
      pending: "rep_pac_pending",
      manualReview: "rep_pac_failed_manual_review",
      deferred: "rep_lookup_deferred",
      reverted: "rep_reverted_to_error",
    },
    messages: {
      pending: "Facturapi aceptó el REP; timbrado pendiente de resolución.",
      manualReview:
        "Facturapi confirmó fallo del REP. Revisar el comprobante antes de volver a emitir.",
      reverted:
        `Timbrado de REP interrumpido; Facturapi confirmó ${MAX_LOOKUP_MISSES} veces que el CFDI no existe. Puedes reintentar el timbrado.`,
    },
    canceledPatch: (fid, uuid, m) => ({
      rep_facturapi_id: fid,
      rep_facturapi_env: m,
      rep_cfdi_uuid: uuid,
      rep_error_message: null,
      rep_stamping_started_at: null,
      rep_lookup_attempts: 0,
      rep_stamping_attempts: 0,
    }),
    pendingPatch: (fid, m) => ({
      rep_facturapi_id: fid,
      rep_facturapi_env: m,
      rep_error_message: "Facturapi aceptó el REP; timbrado pendiente de resolución.",
    }),
    manualReviewPatch: (fid, m) => ({
      rep_facturapi_id: fid,
      rep_facturapi_env: m,
      rep_cfdi_status: "error",
      rep_error_message:
        "Facturapi confirmó fallo del REP. Revisar el comprobante antes de volver a emitir.",
    }),
    deferPatch: () => ({ rep_lookup_attempts: (lookupAttempts ?? 0) + 1 }),
    revertPatch: () => ({
      rep_cfdi_status: "error",
      rep_stamping_started_at: null,
      rep_lookup_attempts: (lookupAttempts ?? 0) + 1,
      rep_error_message:
        `Timbrado de REP interrumpido; Facturapi confirmó ${MAX_LOOKUP_MISSES} veces que el CFDI no existe. Puedes reintentar el timbrado.`,
    }),
  });
  return null;
}

async function archiveAndFinalizeRep(input: {
  admin: ProcessorContext["admin"];
  results: ProcessorContext["results"];
  p: DocumentRow;
  paymentId: string;
  provider: NonNullable<Awaited<ReturnType<typeof resolveProcessorDocument>>>;
  resolved: { facturapiId: string; repUuid: string };
  persist: (patch: Record<string, unknown>, op: string) => Promise<boolean>;
}) {
  const { admin, results, p, paymentId, provider, resolved, persist } = input;
  try {
    const { xmlPath, pdfPath } = await downloadAndArchiveCfdiFiles({
      admin,
      client: provider.client,
      organizationId: p.organization_id as string,
      documentId: paymentId,
      facturapiId: resolved.facturapiId,
      xmlRelativePath: `${p.invoice_id}/rep-${resolved.repUuid}.xml`,
      pdfRelativePath: `${p.invoice_id}/rep-${resolved.repUuid}.pdf`,
      logLabel: "REP",
    });

    if (!xmlPath) {
      await handleMissingXmlResult({
        documentId: paymentId,
        currentAttempts: p.rep_stamping_attempts as number | null,
        decideFailure: decideXmlFailure,
        persist,
        results,
        exhaustedStatus: "rep_stamped_xml_pending_manual",
        pendingStatus: "rep_xml_pending",
        buildPatch: (attempts, exhausted) => ({
          ...(exhausted
            ? {
              rep_cfdi_status: "stamped",
              rep_stamping_started_at: null,
              rep_xml_pending: true,
              rep_error_message:
                `Reconcile: REP timbrado pero la descarga de XML falló tras ${attempts} intentos. Sube el XML/PDF manualmente desde el portal de Facturapi y limpia rep_xml_pending.`,
            }
            : {
              rep_error_message:
                `Reconcile: descarga de XML del REP falló (intento ${attempts}/${MAX_STAMPING_ATTEMPTS}). Se reintentará automáticamente.`,
            }),
          rep_stamping_attempts: attempts,
          rep_facturapi_env: provider.mode,
        }),
      });
      return;
    }

    const finalized = await persist({
      rep_cfdi_status: "stamped",
      rep_facturapi_env: provider.mode,
      rep_stamping_started_at: null,
      rep_xml_url: xmlPath,
      rep_pdf_url: pdfPath,
      rep_error_message: null,
      rep_lookup_attempts: 0,
      rep_stamping_attempts: 0,
      rep_xml_pending: false,
    }, "finalization");
    if (!finalized) return;

    const folioStatus = await recoverRepFolio(admin, provider.client, p, resolved.facturapiId);
    results.push({ invoice_id: paymentId, status: folioStatus ?? "rep_reconciled" });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[reconcile-stamping] REP unexpected", { payment_id: paymentId, err: msg });
    results.push({ invoice_id: paymentId, status: "rep_exception", error: msg });
  }
}

async function processSingleStuckPayment(
  context: ProcessorContext,
  p: DocumentRow,
): Promise<"continue" | "abort"> {
  const { admin, outOfBudget, results } = context;
  const paymentId = p.id as string;
  const claimedAt = new Date().toISOString();
  const { data: claimedPayment, error: claimError } = await admin
    .from("payments")
    .update({ rep_stamping_started_at: claimedAt })
    .eq("id", paymentId)
    .eq("organization_id", p.organization_id)
    .eq("rep_cfdi_status", "stamping")
    .eq("rep_stamping_started_at", p.rep_stamping_started_at)
    .select("id")
    .maybeSingle();
  if (claimError || !claimedPayment) {
    results.push({
      invoice_id: paymentId,
      status: claimError ? "rep_persistence_error" : "claimed_by_other_run",
      ...(claimError ? { error: claimError.message } : {}),
    });
    return "continue";
  }

  const persistRepState = createRepPersister(admin, results, paymentId, p.organization_id, claimedAt);
  const provider = await resolveProcessorDocument(context, repIdentity(p));
  if (outOfBudget()) return "abort";
  if (!provider) return "continue";

  const resolved = await resolveRepLookup({
    p,
    paymentId,
    mode: provider.mode,
    client: provider.client,
    persist: persistRepState,
    results,
  });
  if (!resolved) return "continue";

  await archiveAndFinalizeRep({
    admin,
    results,
    p,
    paymentId,
    provider,
    resolved,
    persist: persistRepState,
  });
  return "continue";
}

/** REP stamping recovery precedes folio-only recovery, with one shared budget. */
export async function processPaymentComplements(
  context: ProcessorContext,
  payments: DocumentRow[],
  folioPending: DocumentRow[],
): Promise<boolean> {
  const { outOfBudget } = context;
  if (await runReconcileLoop(payments, outOfBudget, (p) => processSingleStuckPayment(context, p))) {
    return true;
  }
  return await runReconcileLoop(
    folioPending,
    outOfBudget,
    (p) => processFolioPendingRow(context, p, repIdentity(p)),
  );
}
