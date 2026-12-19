import { describeFacturapiError, retryOnFacturapi5xx } from "../client.ts";
import { assignRepFolio, repFolioPendingMessage } from "../../repFolio.ts";
import {
  type DocumentRow,
  type ProcessorContext,
  resolveProcessorDocument,
  type SelectionContext,
} from "./processorTypes.ts";

export async function selectStuckPayments({
  admin,
  cutoff,
  manualOrganizationId,
  rowLimit,
}: SelectionContext) {
  let q = admin
    .from("payments")
    .select(
      "id, organization_id, invoice_id, rep_cfdi_uuid, rep_facturapi_id, rep_facturapi_env, rep_stamping_started_at, rep_lookup_attempts, rep_stamping_attempts, rep_number, rep_folio",
    )
    .eq("rep_cfdi_status", "stamping")
    .lt("rep_stamping_started_at", cutoff)
    .limit(rowLimit);
  if (manualOrganizationId) q = q.eq("organization_id", manualOrganizationId);
  return await q;
}

export async function selectRepFolios({
  admin,
  manualOrganizationId,
  rowLimit,
}: SelectionContext) {
  let q = admin
    .from("payments")
    .select(
      "id, organization_id, invoice_id, rep_cfdi_uuid, rep_facturapi_id, rep_facturapi_env, rep_number, rep_folio",
    )
    .eq("rep_cfdi_status", "stamped")
    .is("rep_number", null)
    .not("rep_facturapi_id", "is", null)
    .limit(rowLimit);
  if (manualOrganizationId) q = q.eq("organization_id", manualOrganizationId);
  return await q;
}

export async function recoverRepFolio(
  admin: ProcessorContext["admin"],
  client: { invoices: { retrieve?: (id: string) => Promise<unknown> } } | null,
  payment: Record<string, unknown>,
  facturapiId: string,
): Promise<string | null> {
  const paymentId = payment.id as string;
  if (payment.rep_number) return null;
  let folio: unknown = payment.rep_folio ?? null;
  if (!folio) {
    const retrieve = client?.invoices.retrieve;
    if (!client || typeof retrieve !== "function") return "rep_folio_pending";
    try {
      const inv = await retryOnFacturapi5xx(() =>
        retrieve.call(client.invoices, facturapiId) as Promise<unknown>
      );
      folio = (inv as { folio_number?: unknown }).folio_number ?? null;
    } catch (err) {
      console.error("[reconcile-stamping] REP folio lookup failed", {
        payment_id: paymentId,
        err: describeFacturapiError(err).message,
      });
      return "rep_folio_pending";
    }
  }
  const res = await assignRepFolio(
    admin as unknown as Parameters<typeof assignRepFolio>[0],
    {
      paymentId,
      organizationId: payment.organization_id as string | null,
      folio: folio as string | number | null,
    },
  );
  if (res.ok) return "rep_folio_recovered";
  console.error("[reconcile-stamping] REP folio assignment failed", {
    payment_id: paymentId,
    code: res.code,
    err: res.message,
  });
  await admin.from("payments")
    .update({ rep_error_message: repFolioPendingMessage(res.message) })
    .eq("id", paymentId);
  return "rep_folio_pending";
}

export async function processFolioPendingRow(
  context: ProcessorContext,
  p: DocumentRow,
  identity: {
    mode: unknown;
    documentId: string;
    providerId: unknown;
    uuid: unknown;
    type: "P";
  },
): Promise<"continue" | "abort"> {
  const { admin, organizationId, outOfBudget, results } = context;
  const paymentId = (p as { id: string }).id;
  const facturapiId = (p as { rep_facturapi_id?: unknown }).rep_facturapi_id;
  if (typeof facturapiId !== "string" || !facturapiId) {
    results.push({
      invoice_id: paymentId,
      status: "rep_folio_pending",
      organization_id: organizationId,
    });
    return "continue";
  }
  try {
    const provider = p.rep_folio
      ? null
      : await resolveProcessorDocument(context, identity);
    if (outOfBudget()) return "abort";
    if (!p.rep_folio && !provider) return "continue";
    const status = await recoverRepFolio(
      admin,
      provider?.client ?? null,
      p,
      facturapiId,
    );
    results.push({
      invoice_id: paymentId,
      status: status ?? "rep_folio_already_assigned",
      organization_id: organizationId,
    });
  } catch (err) {
    context.diag?.capture(err, 500, "reconcile_payment_error");
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[reconcile-stamping] REP folio unexpected", {
      payment_id: paymentId,
      err: msg,
    });
    results.push({
      invoice_id: paymentId,
      status: "rep_folio_exception",
      error: msg,
      organization_id: organizationId,
    });
  }
  return "continue";
}

export function createRepPersister(
  admin: ProcessorContext["admin"],
  results: ProcessorContext["results"],
  paymentId: string,
  orgId: unknown,
  claimedAt: string,
  diag?: ProcessorContext["diag"],
) {
  return async (
    patch: Record<string, unknown>,
    op: string,
  ): Promise<boolean> => {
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
      if (error) diag?.capture(error, 500, "reconcile_payment_error");
      results.push({
        invoice_id: paymentId,
        status: "rep_persistence_error",
        error: error?.message ?? `REP ${op} update affected no rows`,
      });
    } catch (err) {
      diag?.capture(err, 500, "reconcile_payment_error");
      results.push({
        invoice_id: paymentId,
        status: "rep_persistence_error",
        error: err instanceof Error ? err.message : String(err),
      });
    }
    return false;
  };
}
