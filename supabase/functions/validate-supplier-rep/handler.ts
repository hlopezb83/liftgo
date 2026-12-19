// Handler con dependencias inyectadas (testable sin red) para validate-supplier-rep.
//
// Endurecimiento multiempresa (P1): corre con service_role, así que las RLS no
// lo protegen. La empresa se deriva SIEMPRE de `organization_memberships`
// (nunca del body) y se aplica como filtro explícito en el pago, la factura,
// la comprobación de UUID duplicado, la actualización y la bitácora.
//
// Ruta preferida de la aplicación: src/lib/supplierRep.functions.ts. Este
// endpoint se mantiene sólo por compatibilidad con consumidores antiguos.
import { handleCors } from "../_shared/cors.ts";
import {
  createRequestDiagnostics,
  type EdgeDiagnostics,
} from "../_shared/edgeDiagnostics.ts";
import { jsonError, jsonResponse } from "../_shared/http.ts";
import { resolveCallerOrganization } from "../_shared/orgContext.ts";
import type { SupabaseLike } from "../_shared/types.ts";
import {
  parseSupplierRepPayload,
  type SupplierRepBill,
  type SupplierRepPayment,
  uploadRepArtifacts,
  validateRepXmlContent,
  type ValidationStep,
} from "./repValidation.ts";

export {
  extractAllAttr,
  extractAttr,
  extractPagoNodes,
  isWellFormedXml,
} from "./repValidation.ts";

interface RepAuthOk {
  ok: true;
  userId: string;
  role?: string;
  adminClient: SupabaseLike;
}
interface RepAuthFail {
  ok: false;
  response: Response;
}
type RepAuth = RepAuthOk | RepAuthFail;

export interface ValidateSupplierRepDeps {
  authenticate: (req: Request, roles: string[]) => Promise<RepAuth>;
  enforceRateLimit: (
    req: Request,
    admin: SupabaseLike,
    bucket: string,
    identifier: string,
    max: number,
    windowSeconds: number,
  ) => Promise<Response | null>;
  now?: () => Date;
  diagnostics?: EdgeDiagnostics;
}

async function loadScopedPaymentAndBill(
  supabase: SupabaseLike,
  paymentId: string,
  organizationId: string,
  force: boolean,
): Promise<
  ValidationStep<{ payment: SupplierRepPayment; bill: SupplierRepBill }>
> {
  const { data: paymentRow, error: payErr } = await supabase
    .from("supplier_payments")
    .select(
      "id, bill_id, organization_id, amount, rep_status, rep_required, rep_cfdi_uuid",
    )
    .eq("id", paymentId)
    .eq("organization_id", organizationId)
    .maybeSingle();
  const payment = paymentRow as SupplierRepPayment | null;
  if (payErr || !payment || payment.organization_id !== organizationId) {
    return { ok: false, status: 404, message: "Pago no encontrado" };
  }
  if (!payment.rep_required) {
    return { ok: false, status: 400, message: "Este pago no requiere REP" };
  }
  if (payment.rep_status === "received" && payment.rep_cfdi_uuid && !force) {
    return {
      ok: false,
      status: 409,
      message:
        `Este pago ya tiene un REP validado (${payment.rep_cfdi_uuid}). Envía force=true para reemplazarlo.`,
    };
  }

  const { data: billRow } = await supabase
    .from("supplier_bills")
    .select(
      "id, organization_id, cfdi_uuid, supplier_id, payment_method_sat, suppliers(rfc, name)",
    )
    .eq("id", payment.bill_id)
    .eq("organization_id", organizationId)
    .maybeSingle();
  const bill = billRow as SupplierRepBill | null;
  if (!bill || bill.organization_id !== organizationId) {
    return { ok: false, status: 404, message: "Factura no encontrada" };
  }
  if (!bill.cfdi_uuid) {
    return { ok: false, status: 400, message: "La factura no tiene UUID CFDI" };
  }
  return { ok: true, value: { payment, bill } };
}

async function persistValidatedRep(
  supabase: SupabaseLike,
  params: {
    organizationId: string;
    userId: string;
    paymentId: string;
    billUuid: string;
    repUuid: string;
    xmlPath: string;
    pdfPath: string | null;
    now: Date;
  },
  diag?: ReturnType<typeof createRequestDiagnostics>,
): Promise<ValidationStep<void>> {
  const { error: updErr } = await supabase
    .from("supplier_payments")
    .update({
      rep_status: "received",
      rep_cfdi_uuid: params.repUuid,
      rep_xml_url: params.xmlPath,
      rep_pdf_url: params.pdfPath,
      rep_received_at: params.now.toISOString(),
      rep_notes: null,
      rep_uploaded_by: params.userId,
    })
    .eq("id", params.paymentId)
    .eq("organization_id", params.organizationId);

  if (updErr) {
    if ((updErr as { code?: string }).code === "23505") {
      return {
        ok: false,
        status: 409,
        message: `El UUID ${params.repUuid} ya está registrado en otro pago`,
      };
    }
    diag?.capture(updErr, 500, "supplier_rep_persist");
    console.error("[validate-supplier-rep] supplier_payments update:", updErr);
    return { ok: false, status: 500, message: "No se pudo guardar el pago" };
  }

  try {
    await supabase.from("activity_feed").insert({
      organization_id: params.organizationId,
      event_type: "supplier_payment.rep_uploaded",
      entity_type: "supplier_payments",
      entity_id: params.paymentId,
      title: "REP cargado",
      description:
        `Complemento de pago ${params.repUuid} cargado para la factura ${params.billUuid}`,
      actor_id: params.userId,
    });
  } catch (e) {
    diag?.capture(e, 500, "supplier_rep_persist");
    console.error("activity_feed insert failed:", e);
  }
  return { ok: true, value: undefined };
}

export async function handleValidateSupplierRep(
  req: Request,
  deps: ValidateSupplierRepDeps,
): Promise<Response> {
  const corsRes = handleCors(req);
  if (corsRes) return corsRes;
  const diag = createRequestDiagnostics(deps.diagnostics);

  try {
    const auth = await deps.authenticate(req, ["admin", "administrativo"]);
    if (!auth.ok) return auth.response;
    diag.authenticated({ userId: auth.userId, role: auth.role });
    const { userId, adminClient: supabase } = auth;

    const limited = await deps.enforceRateLimit(
      req,
      supabase,
      "validate-supplier-rep",
      userId,
      5,
      60,
    );
    if (limited) return limited;

    const org = await resolveCallerOrganization(supabase, userId);
    if (!org.ok) return jsonError(req, org.status, org.message);
    const organizationId = org.organizationId;
    diag.organization(organizationId);

    const payloadStep = parseSupplierRepPayload(
      await req.json().catch(() => ({})),
    );
    if (!payloadStep.ok) {
      return jsonError(req, payloadStep.status, payloadStep.message);
    }
    const payload = payloadStep.value;

    const docsStep = await loadScopedPaymentAndBill(
      supabase,
      payload.paymentId,
      organizationId,
      payload.force,
    );
    if (!docsStep.ok) return jsonError(req, docsStep.status, docsStep.message);
    const { payment, bill } = docsStep.value;

    const xmlStep = validateRepXmlContent(
      payload.xmlBase64,
      bill,
      Number(payment.amount),
    );
    if (!xmlStep.ok) return jsonError(req, xmlStep.status, xmlStep.message);
    const { xmlText, repUuid } = xmlStep.value;

    const { data: dup } = await supabase
      .from("supplier_payments")
      .select("id")
      .eq("rep_cfdi_uuid", repUuid)
      .eq("organization_id", organizationId)
      .neq("id", payload.paymentId)
      .maybeSingle();
    if (dup) {
      return jsonError(
        req,
        409,
        `El UUID ${repUuid} ya está registrado en otro pago`,
      );
    }

    const uploadStep = await uploadRepArtifacts(
      supabase,
      {
        organizationId: bill.organization_id,
        billId: bill.id,
        paymentId: payload.paymentId,
        xmlText,
        pdfBase64: payload.pdfBase64,
      },
      (err, stage) => diag.capture(err, 500, stage),
    );
    if (!uploadStep.ok) {
      return jsonError(req, uploadStep.status, uploadStep.message);
    }
    const { xmlPath, pdfPath } = uploadStep.value;

    const persistStep = await persistValidatedRep(
      supabase,
      {
        organizationId,
        userId,
        paymentId: payload.paymentId,
        billUuid: bill.cfdi_uuid ?? "",
        repUuid,
        xmlPath,
        pdfPath,
        now: deps.now?.() ?? new Date(),
      },
      diag,
    );
    if (!persistStep.ok) {
      return jsonError(req, persistStep.status, persistStep.message);
    }

    return jsonResponse(req, {
      success: true,
      rep_cfdi_uuid: repUuid,
      xml_url: xmlPath,
      pdf_url: pdfPath,
    });
  } catch (err) {
    diag.capture(err, 500, "validate_supplier_rep_unhandled");
    console.error("validate-supplier-rep error:", err);
    return jsonError(req, 500, "Internal server error");
  }
}
