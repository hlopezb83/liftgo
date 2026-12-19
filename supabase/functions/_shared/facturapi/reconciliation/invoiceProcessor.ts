import type { FacturapiMode } from "../client.ts";
import {
  type ProcessorContext,
  resolveProcessorDocument,
  type SelectionContext,
  type StuckInvoice,
} from "./processorTypes.ts";
import {
  decideRowAction,
  decideXmlFailure,
  MAX_STAMPING_ATTEMPTS,
} from "./decisions.ts";
import {
  applyCommonLookupOutcome,
  downloadAndArchiveCfdiFiles,
  handleMissingXmlResult,
  lookupPacSafe,
  runReconcileLoop,
} from "./reconcileRunner.ts";

export async function selectStuckInvoices({
  admin,
  cutoff,
  manualOrganizationId,
  rowLimit,
}: SelectionContext) {
  let invoicesQuery = admin
    .from("invoices")
    .select(
      "id, organization_id, cfdi_uuid, facturapi_invoice_id, facturapi_env, serie, folio, updated_at, stamping_attempts",
    )
    .eq("cfdi_status", "stamping")
    .lt("updated_at", cutoff)
    .limit(rowLimit);
  if (manualOrganizationId) {
    invoicesQuery = invoicesQuery.eq("organization_id", manualOrganizationId);
  }
  return await invoicesQuery;
}

function createInvoicePersister(
  admin: ProcessorContext["admin"],
  results: ProcessorContext["results"],
  row: StuckInvoice,
  claimUpdatedAt: unknown,
  diag?: ProcessorContext["diag"],
) {
  return async (patch: Record<string, unknown>): Promise<boolean> => {
    const { data, error } = await admin.from("invoices")
      .update(patch)
      .eq("id", row.id)
      .eq("organization_id", row.organization_id)
      .eq("cfdi_status", "stamping")
      .eq("updated_at", claimUpdatedAt)
      .select("id")
      .maybeSingle();
    if (!error && data) return true;
    if (error) diag?.capture(error, 500, "reconcile_invoice_error");
    results.push({
      invoice_id: row.id,
      status: "invoice_persistence_error",
      error: error?.message ?? "La factura cambió después del claim",
    });
    return false;
  };
}

async function resolveInvoiceAction(input: {
  row: StuckInvoice;
  mode: FacturapiMode;
  client: NonNullable<
    Awaited<ReturnType<typeof resolveProcessorDocument>>
  >["client"];
  persist: (patch: Record<string, unknown>) => Promise<boolean>;
  results: ProcessorContext["results"];
}): Promise<boolean> {
  const { row, mode, client, persist, results } = input;
  const pac = await lookupPacSafe(
    client,
    row.id,
    row.facturapi_invoice_id,
    row.cfdi_uuid,
    "invoice",
  );
  const action = decideRowAction(row, pac);

  if (action.kind === "reconcile") return true;
  if (action.kind === "recover") {
    const ok = await persist({
      facturapi_invoice_id: action.facturapi_id,
      facturapi_env: mode,
      cfdi_uuid: action.uuid,
    });
    if (ok) results.push({ invoice_id: row.id, status: "recovered_from_pac" });
    return false;
  }

  await applyCommonLookupOutcome(action, {
    documentId: row.id,
    mode,
    cancelledKey: "invoice",
    persist: (patch) => persist(patch),
    results,
    statuses: {
      canceled: "pac_canceled",
      pending: "pac_pending",
      manualReview: "pac_failed_manual_review",
      deferred: "pac_lookup_deferred",
      reverted: "reverted_to_error",
    },
    canceledPatch: (fid, uuid, m) => ({
      facturapi_invoice_id: fid,
      facturapi_env: m,
      cfdi_uuid: uuid,
      cfdi_error_message: null,
      stamping_attempts: 0,
    }),
    pendingPatch: (fid, m) => ({
      facturapi_invoice_id: fid,
      facturapi_env: m,
      cfdi_error_message:
        "Facturapi aceptó el CFDI; timbrado pendiente de resolución.",
    }),
    manualReviewPatch: (fid, m) => ({
      facturapi_invoice_id: fid,
      facturapi_env: m,
      cfdi_status: "error",
      cfdi_error_message:
        "Facturapi confirmó fallo del timbrado. Revisar el comprobante antes de volver a emitir.",
    }),
    deferPatch: () => ({ stamping_attempts: (row.stamping_attempts ?? 0) + 1 }),
    revertPatch: () => ({
      cfdi_status: "error",
      stamping_attempts: (row.stamping_attempts ?? 0) + 1,
      cfdi_error_message:
        "Timbrado interrumpido sin datos de Facturapi. Revisar en el portal de Facturapi antes de retimbrar.",
    }),
    revertError: "no facturapi_invoice_id",
  });
  return false;
}

async function archiveAndFinalizeInvoice(input: {
  admin: ProcessorContext["admin"];
  results: ProcessorContext["results"];
  row: StuckInvoice;
  facturapiId: string;
  provider: NonNullable<Awaited<ReturnType<typeof resolveProcessorDocument>>>;
  persist: (patch: Record<string, unknown>) => Promise<boolean>;
  diag?: ProcessorContext["diag"];
}) {
  const { admin, results, row, facturapiId, provider, persist, diag } = input;
  try {
    const { xmlText, xmlPath, pdfPath, xmlError, pdfError } =
      await downloadAndArchiveCfdiFiles({
        admin,
        client: provider.client,
        organizationId: row.organization_id,
        documentId: row.id,
        facturapiId,
        xmlRelativePath: `${row.id}/${row.cfdi_uuid}.xml`,
        pdfRelativePath: `${row.id}/${row.cfdi_uuid}.pdf`,
        logLabel: "invoice",
      });

    if (!xmlText || !xmlPath) {
      await handleMissingXmlResult({
        documentId: row.id,
        currentAttempts: row.stamping_attempts,
        decideFailure: decideXmlFailure,
        persist,
        results,
        exhaustedStatus: "stamped_xml_pending_manual",
        pendingStatus: "xml_pending",
        xmlError,
        buildPatch: (attempts, exhausted) => ({
          ...(exhausted
            ? {
              cfdi_status: "stamped",
              cfdi_xml_pending: true,
              cfdi_error_message:
                `Reconcile: CFDI timbrado pero la descarga de XML falló tras ${attempts} intentos (${
                  xmlError ?? "sin detalle"
                }). Sube el XML/PDF manualmente desde el portal de Facturapi y limpia cfdi_xml_pending.`,
            }
            : {
              cfdi_error_message:
                `Reconcile: descarga de XML falló (intento ${attempts}/${MAX_STAMPING_ATTEMPTS}): ${
                  xmlError ?? "sin detalle"
                }. Se reintentará automáticamente.`,
            }),
          stamping_attempts: attempts,
        }),
      });
      return;
    }

    const { error: rpcErr } = await admin.rpc("reconcile_stamping_invoice", {
      p_invoice_id: row.id,
      p_facturapi_invoice_id: facturapiId,
      p_cfdi_uuid: row.cfdi_uuid,
      p_xml_storage_path: xmlPath,
      p_pdf_storage_path: pdfPath,
      p_cfdi_xml: xmlText,
      p_serie: row.serie,
      p_folio: row.folio,
      p_facturapi_env: provider.mode === "live" ? "live" : "test",
    });

    if (rpcErr) {
      diag?.capture(rpcErr, 500, "reconcile_invoice_error");
      results.push({
        invoice_id: row.id,
        status: "rpc_error",
        error: (rpcErr as { message?: string }).message ?? String(rpcErr),
      });
    } else {
      results.push({
        invoice_id: row.id,
        status: "reconciled",
        error: pdfError ?? undefined,
      });
    }
  } catch (err) {
    diag?.capture(err, 500, "reconcile_invoice_error");
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[reconcile-stamping] unexpected", {
      invoice_id: row.id,
      err: msg,
    });
    results.push({ invoice_id: row.id, status: "exception", error: msg });
  }
}

async function processSingleStuckInvoice(
  context: ProcessorContext,
  row: StuckInvoice,
): Promise<"continue" | "abort"> {
  const { admin, outOfBudget, results } = context;
  const { data: claim, error: claimError } = await admin.from("invoices")
    .update({ updated_at: new Date().toISOString() })
    .eq("id", row.id)
    .eq("organization_id", row.organization_id)
    .eq("cfdi_status", "stamping")
    .eq("updated_at", row.updated_at)
    .select("updated_at")
    .maybeSingle();
  if (!claim || claimError) {
    if (claimError) {
      context.diag?.capture(claimError, 500, "reconcile_invoice_error");
    }
    results.push({
      invoice_id: row.id,
      status: claimError ? "invoice_persistence_error" : "claimed_by_other_run",
      ...(claimError ? { error: claimError.message } : {}),
    });
    return "continue";
  }

  const persistInvoiceState = createInvoicePersister(
    admin,
    results,
    row,
    claim.updated_at,
    context.diag,
  );
  const provider = await resolveProcessorDocument(context, {
    mode: row.facturapi_env,
    documentId: row.id,
    providerId: row.facturapi_invoice_id,
    uuid: row.cfdi_uuid,
    type: "I",
  });
  if (outOfBudget()) return "abort";
  if (!provider) return "continue";

  const shouldReconcile = await resolveInvoiceAction({
    row,
    mode: provider.mode,
    client: provider.client,
    persist: persistInvoiceState,
    results,
  });
  if (!shouldReconcile || !row.facturapi_invoice_id) return "continue";

  await archiveAndFinalizeInvoice({
    admin,
    results,
    row,
    facturapiId: row.facturapi_invoice_id,
    provider,
    persist: persistInvoiceState,
    diag: context.diag,
  });
  return "continue";
}

/** Materializes invoice decisions; recovered PAC IDs intentionally wait one cycle. */
export async function processInvoices(
  context: ProcessorContext,
  stuck: StuckInvoice[],
): Promise<boolean> {
  return await runReconcileLoop(
    stuck,
    context.outOfBudget,
    (row) => processSingleStuckInvoice(context, row),
  );
}
