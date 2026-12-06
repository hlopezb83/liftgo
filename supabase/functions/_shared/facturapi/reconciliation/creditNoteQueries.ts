import type { SelectionContext } from "./processorTypes.ts";

export async function selectStuckCreditNotes({
  admin,
  cutoff,
  manualOrganizationId,
  rowLimit,
}: SelectionContext) {
  let q = admin
    .from("credit_notes")
    .select(
      "id, organization_id, cfdi_uuid, facturapi_invoice_id, facturapi_env, updated_at, lookup_attempts, stamping_attempts",
    )
    .eq("cfdi_status", "stamping")
    .lt("updated_at", cutoff)
    .limit(rowLimit);
  if (manualOrganizationId) q = q.eq("organization_id", manualOrganizationId);
  return await q;
}

export async function selectCreditNotePdfs({
  admin,
  cutoff,
  manualOrganizationId,
  rowLimit,
}: SelectionContext) {
  let q = admin.from("credit_notes").select(
    "id, organization_id, status, cfdi_status, cancellation_status, cfdi_uuid, facturapi_invoice_id, facturapi_env, cfdi_xml_url, cfdi_xml_pending, cfdi_pdf_url, updated_at",
  ).eq("cfdi_status", "stamped").eq("status", "stamped")
    .eq("cancellation_status", "none").eq("cfdi_xml_pending", false).is(
      "cfdi_pdf_url",
      null,
    )
    .not("cfdi_xml_url", "is", null).not("cfdi_uuid", "is", null)
    .not("facturapi_invoice_id", "is", null).lt("updated_at", cutoff)
    .order("updated_at", { ascending: true }).order("id", { ascending: true })
    .limit(rowLimit);
  if (manualOrganizationId) q = q.eq("organization_id", manualOrganizationId);
  return await q;
}
