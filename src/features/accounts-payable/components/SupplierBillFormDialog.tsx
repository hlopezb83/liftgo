import { useEffect, useRef, useState } from "react";
import { useWatch } from "react-hook-form";
import { TextareaField, type SelectOption } from "@/components/forms/fields";
import { FormActions } from "@/components/forms/FormActions";
import { FormDialog, FormDialogFooter } from "@/components/forms/FormDialog";
import { FormSection } from "@/components/forms/FormSection";
import { Form } from "@/components/ui/form";
import { useCxpApprovalThreshold } from "@/features/company-settings";
import { SupplierField } from "@/features/suppliers";
import { useVerifiedIdentityScope } from "@/lib/query/useVerifiedIdentityScope";
import { useImportSupplierBillCfdi } from "../hooks/useImportSupplierBillCfdi";
import { useSupplierBillForm, type SupplierBillFormOverrides, type SupplierBillFormData, type SupplierBillFormInput } from "../hooks/useSupplierBillForm";
import { discardImportedCfdiXml } from "../hooks/useUploadSupplierBillXml";
import { CURRENCIES } from "../lib/supplierBillConstants";
import { SupplierBillCfdiDropzone } from "./SupplierBillCfdiDropzone";
import { SupplierBillFormFields } from "./SupplierBillFormFields";
import { SupplierBillTotalPanel } from "./SupplierBillTotalPanel";
import type { SupplierBillDetail } from "../hooks/useSupplierBill";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  bill?: SupplierBillDetail | null;
  overrides?: SupplierBillFormOverrides;
  titleOverride?: string;
}

const CURRENCY_OPTIONS: SelectOption[] = CURRENCIES.map((c) => ({ value: c, label: c }));

function revealSupplierBillControl(field: HTMLElement) {
  const dialog = field.closest<HTMLElement>('[role="dialog"]');
  if (!dialog || document.activeElement !== field) return;
  const bounds = dialog.getBoundingClientRect();
  const header = dialog.querySelector<HTMLElement>(":scope > .sticky");
  const footer = dialog.querySelector<HTMLElement>(".supplier-bill-form-footer");
  const visibleTop = (header?.getBoundingClientRect().bottom ?? bounds.top) + 8;
  const visibleBottom = (footer?.getBoundingClientRect().top ?? bounds.bottom) - 8;
  const control = field.getBoundingClientRect();
  let delta = 0;
  if (control.bottom > visibleBottom) {
    delta = control.bottom - visibleBottom;
  }
  const projectedTop = control.top - delta;
  if (projectedTop < visibleTop) {
    delta -= visibleTop - projectedTop;
  }
  if (delta !== 0) {
    dialog.scrollTop += delta;
  }
}


export function SupplierBillFormDialog(props: Props) {
  if (!props.open) return null;
  return <SupplierBillFormScope {...props} />;
}

function SupplierBillFormScope(props: Props) {
  const identity = useVerifiedIdentityScope();
  // Each opening owns its draft and pending import, including identity changes.
  const sessionKey = JSON.stringify([identity, props.open, props.bill?.id, !!props.overrides]);
  return <SupplierBillFormSession key={sessionKey} {...props} canImport={identity !== null} />;
}

function SupplierBillFormSession({ open, onOpenChange, bill, overrides, titleOverride, canImport }: Props & { canImport: boolean }) {
  const isEdit = !!bill;
  const allowImport = canImport && open && !isEdit && !overrides;

  const cfdi = useImportSupplierBillCfdi();
  const importSnapshot = useRef<{ before: SupplierBillFormInput; imported: Partial<SupplierBillFormData> } | null>(null);
  const pendingXmlPathRef = useRef<string | null>(null);
  const [importedValues, setImportedValues] = useState<SupplierBillFormOverrides | undefined>(undefined);

  const discardPendingXml = () => {
    const path = pendingXmlPathRef.current;
    if (!path) return;
    pendingXmlPathRef.current = null;
    void discardImportedCfdiXml(path);
  };

  useEffect(() => () => discardPendingXml(), []);

  const handleSaveSuccess = () => {
    pendingXmlPathRef.current = null;
    onOpenChange(false);
  };

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      discardPendingXml();
    }
    onOpenChange(nextOpen);
  };

  const activeOverrides = overrides ?? importedValues;
  const { form, selectedSupplier, suggestedDueDate, total, isPending, onSubmit } =
    useSupplierBillForm(open, handleSaveSuccess, bill, activeOverrides);
  // R19-A: mismo bug de watch() en render — usar useWatch.
  const currency = useWatch({ control: form.control, name: "currency" });
  // Aviso temprano: si el total en MXN supera el umbral, la factura nace pendiente de aprobación.
  const { data: cxpThreshold } = useCxpApprovalThreshold();
  const threshold = cxpThreshold?.threshold ?? 0;
  const exchangeRate = useWatch({ control: form.control, name: "exchange_rate" });
  const totalMxn = currency === "MXN" ? total : total * Number(exchangeRate || 1);
  const busy = isPending || cfdi.busy;

  const handleFile = async (file: File) => {
    if (!allowImport || busy) return;
    const r = await cfdi.importXml(file);
    if (r) {
      if (pendingXmlPathRef.current && pendingXmlPathRef.current !== r.uploaded.path) {
        discardPendingXml();
      }
      pendingXmlPathRef.current = r.uploaded.path;
      const before = form.getValues();
      importSnapshot.current = { before, imported: r.initialValues };
      setImportedValues({ initialValues: r.initialValues, cfdiXmlUrl: r.uploaded.path });
      form.reset({ ...before, ...r.initialValues }, { keepDefaultValues: true });
    }
  };

  const handleClear = () => {
    discardPendingXml();
    cfdi.reset();
    setImportedValues(undefined);
    const snapshot = importSnapshot.current;
    if (snapshot) {
      const current = form.getValues();
      const restored = { ...current };
      for (const key of Object.keys(snapshot.imported) as Array<keyof SupplierBillFormData>) {
        const value = current[key];
        const imported = snapshot.imported[key];
        const unchanged = value instanceof Date && imported instanceof Date
          ? value.getTime() === imported.getTime()
          : value === imported;
        if (unchanged) Object.assign(restored, { [key]: snapshot.before[key] });
      }
      form.reset(restored, { keepDefaultValues: true });
    }
    importSnapshot.current = null;
  };

  return (
    <FormDialog
      isPending={busy}
      isDirty={form.formState.isDirty}
      open={open}
      onOpenChange={handleOpenChange}
      width="2xl"
      title={titleOverride ?? (isEdit && bill ? `Editar factura ${bill.bill_number}` : "Nueva factura de proveedor")}
    >
      <Form {...form}>
        <form onSubmit={(event) => { if (busy) event.preventDefault(); else void onSubmit(event); }} className="space-y-4" onFocusCapture={(event) => {
          const field = event.target;
          if (!field.matches('input, textarea, [role="combobox"]')) return;
          requestAnimationFrame(() => revealSupplierBillControl(field));
        }}>
          {allowImport && (
            <FormSection title="Comprobante fiscal (XML)" first>
              <SupplierBillCfdiDropzone
                busy={busy}
                error={cfdi.error}
                result={cfdi.result}
                onFile={handleFile}
                onClear={handleClear}
              />
              <p className="text-xs text-muted-foreground">
                Sube el XML del CFDI y llenamos proveedor, importes, UUID y fechas automáticamente.
                También puedes capturar los datos a mano.
              </p>
            </FormSection>
          )}
          <FormSection title="Proveedor" first={!allowImport}>
            <SupplierField control={form.control} name="supplier_id" label="Proveedor" required />
            <TextareaField control={form.control} name="description" label="Descripción" rows={2} />
          </FormSection>
          <SupplierBillFormFields
            form={form as never}
            currency={currency}
            currencyOptions={CURRENCY_OPTIONS}
            selectedSupplier={selectedSupplier}
            suggestedDueDate={suggestedDueDate}
          />
          <FormDialogFooter className="supplier-bill-form-footer">
            <div className="w-full space-y-3">
            <SupplierBillTotalPanel
              total={total}
              currency={currency}
              totalMxn={totalMxn}
              threshold={threshold}
            />
            <FormActions
              submitLabel={isEdit ? "Guardar cambios" : "Registrar"}
              isPending={busy}
              onCancel={() => handleOpenChange(false)}
            />
            </div>
          </FormDialogFooter>
        </form>
      </Form>
    </FormDialog>
  );
}

