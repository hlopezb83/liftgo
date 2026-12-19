import { useLayoutEffect, useRef, useState } from "react";
import { useCompanySettings } from "@/features/company-settings";
import { supabase } from "@/integrations/supabase/client";
import { notifyError, notifyWarning } from "@/lib/ui/appFeedback";
import { nowMty } from "@/lib/utils";
import { parseCfdiXml, CfdiParseError, type CfdiParsed } from "../lib/parseCfdiXml";
import { validateCfdiTotal } from "../lib/validateCfdiTotal";
import { checkSupplierBillCfdiUuid } from "./useCheckSupplierBillCfdiUuid";
import { discardImportedCfdiXml, useUploadSupplierBillXml, type UploadedCfdiXml } from "./useUploadSupplierBillXml";
import type { SupplierBillFormData } from "./useSupplierBillForm";

export interface ImportedCfdi {
  parsed: CfdiParsed;
  uploaded: UploadedCfdiXml;
  initialValues: Partial<SupplierBillFormData>;
}

async function parseAndValidateXml(file: File): Promise<CfdiParsed> {
  if (!/\.xml$/i.test(file.name)) {
    throw new CfdiParseError("Selecciona un archivo .xml");
  }
  const text = await file.text();
  const parsed = parseCfdiXml(text);
  validateCfdiTotal(parsed);
  if (!parsed.uuid) {
    throw new CfdiParseError("El CFDI no tiene UUID (TimbreFiscalDigital)");
  }
  const dup = await checkSupplierBillCfdiUuid(parsed.uuid);
  if (dup) {
    throw new CfdiParseError(`Este CFDI ya está registrado como factura ${dup.bill_number}`);
  }
  return parsed;
}

async function findSupplierIdByRfc(emitterRfc: string | null | undefined): Promise<string> {
  const rfc = emitterRfc?.trim().toUpperCase();
  if (!rfc) return "";
  const { data, error } = await supabase
    .from("suppliers")
    .select("id")
    .is("deleted_at", null)
    .ilike("rfc", rfc)
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data?.id ?? "";
}

function buildInitialValues(parsed: CfdiParsed, supplierId: string): Partial<SupplierBillFormData> {
  return {
    supplier_id: supplierId,
    currency: parsed.currency,
    exchange_rate: parsed.exchangeRate ?? undefined,
    subtotal: parsed.subtotal,
    discount: parsed.discount,
    tax_amount: parsed.taxAmount,
    retention_iva: parsed.retentionIva,
    retention_isr: parsed.retentionIsr,
    cfdi_uuid: parsed.uuid ?? undefined,
    payment_method_sat: parsed.paymentMethodSat ?? undefined,
    issue_date: parsed.issueDate ?? nowMty(),
    description: [parsed.serie, parsed.folio].filter(Boolean).join("-") || "",
  };
}

function warnAfterImport(
  receiverRfc: string | null | undefined,
  companyRfcRaw: string | null | undefined,
  supplierId: string,
  emitterRfc: string | null | undefined,
) {
  const companyRfc = companyRfcRaw?.toUpperCase() ?? null;
  const rfcMismatch = Boolean(companyRfc && receiverRfc && receiverRfc !== companyRfc);
  const supplierMissing = !supplierId;
  if (!rfcMismatch && !supplierMissing) return;
  if (rfcMismatch && supplierMissing) {
    notifyWarning("Revisa los datos fiscales del CFDI importado", {
      description: `RFC receptor ${receiverRfc} no coincide con ${companyRfc} y no se encontró proveedor con RFC ${emitterRfc ?? "—"}.`,
      durationMs: 8_000,
    });
    return;
  }
  if (rfcMismatch) {
    notifyWarning("RFC receptor no coincide", {
      description: `CFDI emitido a ${receiverRfc}; configurado: ${companyRfc}.`,
    });
    return;
  }
  notifyWarning("Proveedor no encontrado por RFC", {
    description: `Selecciona manualmente el proveedor (RFC emisor: ${emitterRfc ?? "—"}).`,
  });
}

function extractImportErrorMessage(e: unknown): string {
  if (e instanceof CfdiParseError) return e.message;
  if (e instanceof Error) return e.message;
  return "No se pudo procesar el XML";
}

function shouldNotifyImportError(error: unknown, uploadNotified: boolean): boolean {
  return !(error instanceof CfdiParseError) && !uploadNotified;
}


export function useImportSupplierBillCfdi() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ImportedCfdi | null>(null);
  const operation = useRef(0);
  const mounted = useRef(false);
  const pending = useRef(false);
  useLayoutEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; operation.current += 1; };
  }, []);

  const { data: company } = useCompanySettings();
  const uploadXml = useUploadSupplierBillXml();

  const reset = () => {
    operation.current += 1;
    pending.current = false;
    setBusy(false);
    setError(null);
    setResult(null);
  };

  const importXml = async (file: File): Promise<ImportedCfdi | null> => {
    if (!mounted.current || pending.current) return null;
    const currentOperation = ++operation.current;
    const shouldContinue = () => mounted.current && operation.current === currentOperation;
    pending.current = true;
    setError(null);
    setBusy(true);
    let uploadNotified = false;
    try {
      const parsed = await parseAndValidateXml(file);
      if (!shouldContinue()) return null;
      const supplierId = await findSupplierIdByRfc(parsed.emitterRfc);
      if (!shouldContinue()) return null;
      const initialValues = buildInitialValues(parsed, supplierId);
      let uploaded: UploadedCfdiXml;
      try {
        uploaded = await uploadXml.mutateAsync({ file, uuid: parsed.uuid ?? "", shouldContinue });
      } catch (uploadErr) {
        uploadNotified = shouldContinue();
        throw uploadErr;
      }
      if (!shouldContinue()) {
        await discardImportedCfdiXml(uploaded.path);
        return null;
      }

      warnAfterImport(parsed.receiverRfc, company?.rfc, supplierId, parsed.emitterRfc);

      const next: ImportedCfdi = { parsed, uploaded, initialValues };
      setResult(next);
      return next;
    } catch (e: unknown) {
      if (!shouldContinue()) return null;
      setError(extractImportErrorMessage(e));
      if (shouldNotifyImportError(e, uploadNotified)) {
        notifyError({ error: e, title: "Error al importar XML" });
      }
      return null;
    } finally {
      if (shouldContinue()) {
        pending.current = false;
        setBusy(false);
      }
    }
  };

  return { importXml, busy, error, reset, result };
}
