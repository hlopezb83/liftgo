import { DOMParser, onWarningStopParsing } from "npm:@xmldom/xmldom@0.9.12";
import { organizationStoragePath } from "../_shared/storagePath.ts";
import { createRepXmlParser } from "../_shared/supplierRepXmlCore.ts";
import type { SupabaseLike } from "../_shared/types.ts";
import { isUUID } from "../_shared/validate.ts";

const BUCKET = "cfdi-files";
const TOLERANCE = 0.01;
const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB (mismo cap que parse-csf)

export const {
  extractAttr,
  extractAllAttr,
  extractPagoNodes,
  isWellFormedXml,
} = createRepXmlParser((xml) =>
  new DOMParser({ onError: onWarningStopParsing })
    .parseFromString(xml, "application/xml")
);

export interface SupplierRepPayload {
  paymentId: string;
  xmlBase64: string;
  pdfBase64: string | null;
  force: boolean;
}

export interface SupplierRepPayment {
  id: string;
  bill_id: string;
  organization_id: string | null;
  amount: number;
  rep_status: string | null;
  rep_required: boolean | null;
  rep_cfdi_uuid: string | null;
}

export interface SupplierRepBill {
  id: string;
  organization_id: string | null;
  cfdi_uuid: string | null;
  suppliers: { rfc?: string | null; name?: string | null } | null;
}

export type ValidationStep<T> =
  | { ok: true; value: T }
  | { ok: false; status: number; message: string };

export function parseSupplierRepPayload(
  body: unknown,
): ValidationStep<SupplierRepPayload> {
  const { payment_id, xml_base64, pdf_base64, force } = (body ?? {}) as {
    payment_id?: unknown;
    xml_base64?: unknown;
    pdf_base64?: unknown;
    force?: unknown;
  };
  if (!isUUID(payment_id)) {
    return { ok: false, status: 400, message: "payment_id inválido" };
  }
  if (!xml_base64 || typeof xml_base64 !== "string") {
    return { ok: false, status: 400, message: "xml_base64 es obligatorio" };
  }
  const maxEncoded = Math.ceil((MAX_FILE_BYTES * 4) / 3);
  if (xml_base64.length > maxEncoded) {
    return {
      ok: false,
      status: 413,
      message: "El XML excede el tamaño máximo permitido (5MB)",
    };
  }
  if (typeof pdf_base64 === "string" && pdf_base64.length > maxEncoded) {
    return {
      ok: false,
      status: 413,
      message: "El PDF excede el tamaño máximo permitido (5MB)",
    };
  }
  return {
    ok: true,
    value: {
      paymentId: payment_id,
      xmlBase64: xml_base64,
      pdfBase64: typeof pdf_base64 === "string" ? pdf_base64 : null,
      force: force === true,
    },
  };
}

function decodeBase64Bytes(encoded: string): Uint8Array {
  const bin = atob(encoded);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

export function validateRepXmlContent(
  xmlBase64: string,
  bill: SupplierRepBill,
  paymentAmount: number,
): ValidationStep<{ xmlText: string; repUuid: string }> {
  let xmlText: string;
  try {
    xmlText = new TextDecoder("utf-8").decode(decodeBase64Bytes(xmlBase64));
  } catch {
    return { ok: false, status: 400, message: "XML inválido (base64)" };
  }
  if (!isWellFormedXml(xmlText)) {
    return {
      ok: false,
      status: 400,
      message:
        "XML malformado: el documento no está bien formado (tags desbalanceados o truncado)",
    };
  }
  if (extractAttr(xmlText, "Comprobante", "TipoDeComprobante") !== "P") {
    return {
      ok: false,
      status: 400,
      message:
        "El XML no es un Complemento de Pago (TipoDeComprobante distinto de P)",
    };
  }
  const rfcEmisor = extractAttr(xmlText, "Emisor", "Rfc");
  const supplierRfc = bill.suppliers?.rfc?.trim().toUpperCase();
  if (!supplierRfc) {
    return {
      ok: false,
      status: 400,
      message: "El proveedor no tiene RFC capturado",
    };
  }
  if (!rfcEmisor || rfcEmisor.trim().toUpperCase() !== supplierRfc) {
    return {
      ok: false,
      status: 400,
      message: `RFC emisor (${
        rfcEmisor ?? "n/a"
      }) no coincide con el proveedor (${supplierRfc})`,
    };
  }
  const repUuid = extractAttr(xmlText, "TimbreFiscalDigital", "UUID");
  if (!repUuid || !isUUID(repUuid)) {
    return {
      ok: false,
      status: 400,
      message: "No se encontró UUID válido en TimbreFiscalDigital",
    };
  }
  return validateRepPagoNodes(
    xmlText,
    repUuid,
    bill.cfdi_uuid ?? "",
    paymentAmount,
  );
}

function validateRepPagoNodes(
  xmlText: string,
  repUuid: string,
  billUuid: string,
  expectedAmount: number,
): ValidationStep<{ xmlText: string; repUuid: string }> {
  const pagos = extractPagoNodes(xmlText);
  if (pagos.length === 0) {
    return { ok: false, status: 400, message: "El XML no contiene nodos Pago" };
  }
  const targetUuid = billUuid.toLowerCase();
  const match = pagos.find(
    (p) =>
      p.doctos.some((d) => d.toLowerCase() === targetUuid) &&
      Math.abs(p.monto - expectedAmount) <= TOLERANCE,
  );
  if (!match) {
    const partial = pagos.some((p) =>
      p.doctos.some((d) => d.toLowerCase() === targetUuid)
    );
    const message = partial
      ? `El REP referencia la factura pero el monto no coincide (esperado ${
        expectedAmount.toFixed(2)
      })`
      : `El REP no incluye la factura ${billUuid}`;
    return { ok: false, status: 400, message };
  }
  return { ok: true, value: { xmlText, repUuid } };
}

export async function uploadRepArtifacts(
  supabase: SupabaseLike,
  params: {
    organizationId: string | null;
    billId: string;
    paymentId: string;
    xmlText: string;
    pdfBase64: string | null;
  },
  onError?: (err: unknown, stage: string) => void,
): Promise<ValidationStep<{ xmlPath: string; pdfPath: string | null }>> {
  const xmlPath = organizationStoragePath(
    params.organizationId,
    `supplier-rep/${params.billId}/${params.paymentId}.xml`,
  );
  const { error: xmlErr } = await supabase.storage.from(BUCKET).upload(
    xmlPath,
    new Blob([params.xmlText], { type: "application/xml" }),
    { contentType: "application/xml", upsert: true },
  );
  if (xmlErr) {
    onError?.(xmlErr, "supplier_rep_storage");
    return {
      ok: false,
      status: 500,
      message: `No se pudo subir XML: ${
        (xmlErr as { message?: string }).message
      }`,
    };
  }

  let pdfPath: string | null = null;
  if (params.pdfBase64) {
    try {
      const p = organizationStoragePath(
        params.organizationId,
        `supplier-rep/${params.billId}/${params.paymentId}.pdf`,
      );
      const { error: pdfErr } = await supabase.storage.from(BUCKET).upload(
        p,
        decodeBase64Bytes(params.pdfBase64),
        { contentType: "application/pdf", upsert: true },
      );
      if (!pdfErr) pdfPath = p;
      else onError?.(pdfErr, "supplier_rep_storage");
    } catch (e) {
      onError?.(e, "supplier_rep_storage");
      console.error("PDF upload failed:", e);
    }
  }
  return { ok: true, value: { xmlPath, pdfPath } };
}
