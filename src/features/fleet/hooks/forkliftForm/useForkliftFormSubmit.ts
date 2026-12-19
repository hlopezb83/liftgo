import { useNavigateTransition } from "@/hooks/useNavigateTransition";
import { notifySuccess, notifyValidation } from "@/lib/ui/appFeedback";
import {
  buildForkliftPayload,
  resolveEquipmentModelIdForSave,
  validateForkliftUniqueness,
} from "../../lib/forkliftPayload";
import { useCreateForklift, useUpdateForklift, useForklifts } from "../forklifts/useForklifts";
import type { ForkliftFormData } from "../../lib/forkliftFormSchema";
import type { EquipmentModel } from "../useEquipmentModels";

interface Args {
  id?: string;
  isEdit: boolean;
  /** M-11b: `updated_at` cargado en el formulario (bloqueo optimista). */
  expectedUpdatedAt?: string | null;
  equipmentModels?: EquipmentModel[];
  existing?: { manufacturer: string | null; model: string; equipment_model_id: string | null } | null;
  onSaved: (values: ForkliftFormData) => void;
}

export function useForkliftFormSubmit({ id, isEdit, expectedUpdatedAt, equipmentModels, existing, onSaved }: Args) {
  const navigate = useNavigateTransition();
  const create = useCreateForklift();
  const update = useUpdateForklift();
  const { data: allForklifts } = useForklifts();

  const onSubmit = (values: ForkliftFormData) => {
    if (create.isPending || update.isPending) return;
    if (isEdit && !expectedUpdatedAt) {
      notifyValidation({ message: "Espera a que cargue el equipo antes de guardar." });
      return;
    }
    const others = allForklifts?.filter((f) => f.id !== id) ?? [];
    const uniquenessError = validateForkliftUniqueness({ form: values, others });
    if (uniquenessError) {
      notifyValidation({ message: uniquenessError });
      return;
    }

    const resolved = resolveEquipmentModelIdForSave(values, equipmentModels, isEdit ? existing : null);
    if (!resolved.ok) {
      notifyValidation({ message: "Selecciona un modelo habilitado y vuelve a intentar" });
      return;
    }
    const payload = buildForkliftPayload(values, resolved.id);

    if (isEdit && id) {
      update.mutate({ id, expectedUpdatedAt, ...payload }, {
        onSuccess: () => { onSaved(values); notifySuccess("Montacargas actualizado"); navigate(`/fleet/${id}`); },
        onError: () => {},
      });
    } else {
      create.mutate(payload, {
        onSuccess: () => { onSaved(values); notifySuccess("Montacargas agregado"); navigate("/fleet"); },
        onError: () => {},
      });
    }
  };

  return { onSubmit, navigate, isPending: create.isPending || update.isPending };
}
