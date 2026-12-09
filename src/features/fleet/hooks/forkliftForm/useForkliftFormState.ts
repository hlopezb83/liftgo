
import { useWatch } from "react-hook-form";
import type { Tables } from "@/integrations/supabase/types";
import type { ForkliftFormData, ForkliftFormInput } from "../../lib/forkliftFormSchema";
import type { EquipmentModel } from "../useEquipmentModels";
import type { UseFormReturn } from "react-hook-form";

type ExistingForklift = Tables<"forklifts"> | null | undefined;

/**
 * Estado derivado puro para el formulario de montacargas.
 * Sin useState: depende de los valores reactivos de react-hook-form.
 */
export function useForkliftFormState(
  form: UseFormReturn<ForkliftFormInput, unknown, ForkliftFormData>,
  existing: ExistingForklift,
  equipmentModels: EquipmentModel[] | undefined,
) {
  const manufacturer = useWatch({ control: form.control, name: "manufacturer" });

  const hasModels = !!(equipmentModels && equipmentModels.length > 0);

  const manufacturers = (() => {
    if (!equipmentModels) return [];
    const set = new Set(equipmentModels.map((m) => m.manufacturer));
    if (existing?.manufacturer && !set.has(existing.manufacturer)) set.add(existing.manufacturer);
    return [...set].sort();
  })();

  const filteredModels = (() => {
    if (!equipmentModels || !manufacturer) return [];
    const models = equipmentModels.filter((m) => m.manufacturer === manufacturer);
    if (existing?.model && existing?.manufacturer === manufacturer && !models.some((m) => m.model === existing.model)) {
      models.push({
        id: "fallback", manufacturer, model: existing.model,
        default_capacity_kg: null, default_mast_height_m: null, default_fuel_type: "Diesel",
        default_daily_rate: 0, default_weekly_rate: 0, default_monthly_rate: 0,
        created_at: "", updated_at: "", is_e2e: false, e2e_scope: null, organization_id: null,
        catalog_model_id: null, local_alias: null, is_active: true,
      });
    }
    return models;
  })();

  return { equipmentModels, hasModels, manufacturers, filteredModels };
}
