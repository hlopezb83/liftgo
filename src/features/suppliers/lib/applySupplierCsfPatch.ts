import type { ParsedCsfData } from "@/lib/fiscal/useParseCsf";
import type { SupplierFormData } from "./supplierFormSchema";
import type { UseFormReturn } from "react-hook-form";

/** Maps raw SAT CSF parser fields onto supplier form fields. */
export function mapSupplierCsfData(data: ParsedCsfData): Partial<SupplierFormData> {
  const patch: Partial<SupplierFormData> = {};
  const name = data.name || data.razon_social;
  if (name) patch.name = name;
  if (data.rfc) patch.rfc = data.rfc;
  if (data.regimen_fiscal) patch.regimen_fiscal = data.regimen_fiscal;
  if (data.address) patch.address = data.address;
  if (data.representante_legal) patch.contact_person = data.representante_legal;
  return patch;
}

/** Parser input is a user edit, even though it did not come from a keystroke. */
export function applySupplierCsfPatch(
  form: Pick<UseFormReturn<SupplierFormData>, "getValues" | "setValue">,
  patch: Partial<SupplierFormData>,
) {
  const current = form.getValues();
  (Object.keys(patch) as (keyof SupplierFormData)[]).forEach((key) => {
    const value = patch[key];
    if (value !== undefined && value !== "" && value !== current[key]) {
      form.setValue(key, value, { shouldDirty: true });
    }
  });
}
