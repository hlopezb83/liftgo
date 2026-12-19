import type { FacturapiMode } from "../client.ts";
import {
  type DocumentRow,
  type ProcessorContext,
  resolveProcessorDocument,
} from "./processorTypes.ts";
import {
  selectCreditNotePdfs,
  selectStuckCreditNotes,
} from "./creditNoteQueries.ts";

export { selectCreditNotePdfs, selectStuckCreditNotes };
import type { SupabaseLike } from "../../types.ts";
import { recoverCreditNotePdf } from "./recoverCreditNotePdf.ts";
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

function ncIdentity(nc: DocumentRow) {
  return {
    mode: nc.facturapi_env,
    documentId: nc.id as string,
    providerId: nc.facturapi_invoice_id,
    uuid: nc.cfdi_uuid,
    type: "E" as const,
  };
}

function recordNcPersistFailure(
  results: ProcessorContext["results"],
  ncId: string,
  op: string,
  claiming: boolean,
  error: { message?: string } | null,
  hasRow: boolean,
  diag?: ProcessorContext["diag"],
): void {
  const claimedElsewhere = claiming && !error && !hasRow;
  if (!claimedElsewhere && error) {
    diag?.capture(error, 500, "reconcile_credit_note_error");
  }
  results.push({
    invoice_id: ncId,
    status: claimedElsewhere ? "claimed_by_other_run" : "nc_persistence_error",
    ...(claimedElsewhere
      ? {}
      : { error: error?.message ?? `NC ${op} update was not confirmed` }),
  });
}

function createNcPersister(
  admin: ProcessorContext["admin"],
  results: ProcessorContext["results"],
  ncId: string,
  organizationId: string,
  initialTimestamp: unknown,
  diag?: ProcessorContext["diag"],
) {
  let ncClaimTimestamp = initialTimestamp;
  return async (
    patch: Record<string, unknown>,
    op: string,
    claiming = false,
  ): Promise<boolean> => {
    try {
      if (typeof ncClaimTimestamp !== "string") {
        throw new Error("NC claim timestamp is missing");
      }
      const { data, error } = await admin.from("credit_notes")
        .update(patch).eq("id", ncId).eq("organization_id", organizationId)
        .eq("cfdi_status", "stamping").eq("updated_at", ncClaimTimestamp)
        .select("id, updated_at").maybeSingle();
      if (!error && data && typeof data.updated_at === "string") {
        ncClaimTimestamp = data.updated_at;
        return true;
      }
      recordNcPersistFailure(results, ncId, op, claiming, error, !!data, diag);
    } catch (err) {
      diag?.capture(err, 500, "reconcile_credit_note_error");
      const error = err instanceof Error ? err.message : String(err);
      results.push({ invoice_id: ncId, status: "nc_persistence_error", error });
    }
    return false;
  };
}

async function resolveNcLookup(input: {
  nc: DocumentRow;
  ncId: string;
  mode: FacturapiMode;
  client: NonNullable<
    Awaited<ReturnType<typeof resolveProcessorDocument>>
  >["client"];
  persist: (patch: Record<string, unknown>, op: string) => Promise<boolean>;
  results: ProcessorContext["results"];
}): Promise<{ facturapiId: string; ncUuid: string } | null> {
  const { nc, ncId, mode, client, persist, results } = input;
  const pac = await lookupPacSafe(
    client,
    ncId,
    nc.facturapi_invoice_id as string | null,
    nc.cfdi_uuid as string | null,
    "NC",
  );
  const lookupAttempts = nc.lookup_attempts as number | null;
  const outcome = decideLookupOutcome(pac, lookupAttempts);

  if (outcome.kind === "recover") {
    if (
      (!nc.facturapi_invoice_id || !nc.cfdi_uuid) &&
      !(await persist({
        facturapi_invoice_id: outcome.facturapi_id,
        facturapi_env: mode,
        cfdi_uuid: outcome.uuid,
        lookup_attempts: 0,
      }, "recover identifiers"))
    ) return null;
    return {
      facturapiId: (nc.facturapi_invoice_id as string | null) ??
        outcome.facturapi_id,
      ncUuid: (nc.cfdi_uuid as string | null) ?? outcome.uuid,
    };
  }

  await applyCommonLookupOutcome(outcome, {
    documentId: ncId,
    mode,
    cancelledKey: "credit_note",
    persist,
    results,
    statuses: {
      canceled: "nc_pac_canceled",
      pending: "nc_pac_pending",
      manualReview: "nc_pac_failed_manual_review",
      deferred: "nc_lookup_deferred",
      reverted: "nc_reverted_to_error",
    },
    canceledPatch: (fid, uuid, m) => ({
      facturapi_invoice_id: fid,
      facturapi_env: m,
      cfdi_uuid: uuid,
      cfdi_error_message: null,
      lookup_attempts: 0,
      stamping_attempts: 0,
    }),
    pendingPatch: (fid, m) => ({
      facturapi_invoice_id: fid,
      facturapi_env: m,
      cfdi_error_message:
        "Facturapi aceptó la NC; timbrado pendiente de resolución.",
    }),
    manualReviewPatch: (fid, m) => ({
      facturapi_invoice_id: fid,
      facturapi_env: m,
      cfdi_status: "error",
      cfdi_error_message:
        "Facturapi confirmó fallo de la NC. Revisar el comprobante antes de volver a emitir.",
    }),
    deferPatch: () => ({ lookup_attempts: (lookupAttempts ?? 0) + 1 }),
    revertPatch: () => ({
      cfdi_status: "error",
      lookup_attempts: (lookupAttempts ?? 0) + 1,
      cfdi_error_message:
        `Timbrado de NC interrumpido; Facturapi confirmó ${MAX_LOOKUP_MISSES} veces que el CFDI no existe. Puedes reintentar el timbrado.`,
    }),
  });
  return null;
}

async function processSingleStuckCreditNote(
  context: ProcessorContext,
  nc: DocumentRow,
): Promise<"continue" | "abort"> {
  const { admin, organizationId, outOfBudget, results } = context;
  const ncId = nc.id as string;
  const persistNcState = createNcPersister(
    admin,
    results,
    ncId,
    organizationId,
    nc.updated_at,
    context.diag,
  );
  const claimed = await persistNcState(
    { updated_at: new Date().toISOString() },
    "claim",
    true,
  );
  if (!claimed) return "continue";

  const provider = await resolveProcessorDocument(context, ncIdentity(nc));
  if (outOfBudget()) return "abort";
  if (!provider) return "continue";

  const resolved = await resolveNcLookup({
    nc,
    ncId,
    mode: provider.mode,
    client: provider.client,
    persist: persistNcState,
    results,
  });
  if (!resolved) return "continue";

  try {
    const { xmlPath, pdfPath } = await downloadAndArchiveCfdiFiles({
      admin,
      client: provider.client,
      organizationId: nc.organization_id as string,
      documentId: ncId,
      facturapiId: resolved.facturapiId,
      xmlRelativePath: `credit-notes/${ncId}/${resolved.ncUuid}.xml`,
      pdfRelativePath: `credit-notes/${ncId}/${resolved.ncUuid}.pdf`,
      logLabel: "NC",
    });

    if (!xmlPath) {
      await handleMissingXmlResult({
        documentId: ncId,
        currentAttempts: nc.stamping_attempts as number | null,
        decideFailure: decideXmlFailure,
        persist: persistNcState,
        results,
        exhaustedStatus: "nc_stamped_xml_pending_manual",
        pendingStatus: "nc_xml_pending",
        buildPatch: (attempts, exhausted) => ({
          ...(exhausted
            ? {
              cfdi_status: "stamped",
              status: "stamped",
              cfdi_xml_pending: true,
              cfdi_error_message:
                `Reconcile: NC timbrada pero la descarga de XML falló tras ${attempts} intentos. Sube el XML/PDF manualmente desde el portal de Facturapi y limpia cfdi_xml_pending.`,
            }
            : {
              cfdi_error_message:
                `Reconcile: descarga de XML de la NC falló (intento ${attempts}/${MAX_STAMPING_ATTEMPTS}). Se reintentará automáticamente.`,
            }),
          stamping_attempts: attempts,
          facturapi_env: provider.mode,
        }),
      });
      return "continue";
    }

    const finalized = await persistNcState({
      cfdi_status: "stamped",
      status: "stamped",
      facturapi_env: provider.mode,
      cfdi_xml_url: xmlPath,
      cfdi_pdf_url: pdfPath,
      cfdi_error_message: null,
      lookup_attempts: 0,
      stamping_attempts: 0,
      cfdi_xml_pending: false,
    }, "finalize");
    if (finalized) results.push({ invoice_id: ncId, status: "nc_reconciled" });
  } catch (err) {
    context.diag?.capture(err, 500, "reconcile_credit_note_error");
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[reconcile-stamping] NC unexpected", { id: ncId, err: msg });
    results.push({ invoice_id: ncId, status: "nc_exception", error: msg });
  }
  return "continue";
}

/** Fiscal NC reconciliation and file-only PDF recovery remain separate lanes. */
export async function processCreditNotes(
  context: ProcessorContext,
  ncs: DocumentRow[],
  pdfPending: DocumentRow[],
): Promise<boolean> {
  const { admin, organizationId, outOfBudget, results } = context;
  const aborted = await runReconcileLoop(
    ncs,
    outOfBudget,
    (nc) => processSingleStuckCreditNote(context, nc),
  );
  if (aborted) return true;
  return await runReconcileLoop(pdfPending, outOfBudget, async (nc) => {
    const provider = await resolveProcessorDocument(context, ncIdentity(nc));
    if (outOfBudget()) return "abort";
    if (!provider) return "continue";
    const recovered = await recoverCreditNotePdf(
      admin as unknown as SupabaseLike,
      provider.client,
      nc,
      organizationId,
      provider.mode,
      outOfBudget,
    );
    if (recovered.status === "nc_pdf_persistence_error") {
      const err = new Error("NC PDF persistence error");
      context.diag?.capture(err, 500, "reconcile_nc_pdf_queue");
    }
    results.push(recovered);
    return "continue";
  });
}
