import { useCallback, useEffect, useRef, useState } from "react";
import {
  useActivateEquipmentModel,
  useDeleteEquipmentModel,
  useEquipmentModelCatalog,
  useEquipmentModels,
  useForklifts,
  useUpdateEquipmentModel,
  type EquipmentModel,
  type Forklift,
} from "@/features/fleet";
import { notifySuccess, notifyValidation } from "@/lib/ui/appFeedback";
import { validateNonNegative } from "../lib/equipmentModelValidation";

export type EquipmentModelFormState = {
  catalogId: string;
  alias: string;
  daily: string;
  weekly: string;
  monthly: string;
};

const EMPTY_FORM: EquipmentModelFormState = { catalogId: "", alias: "", daily: "", weekly: "", monthly: "" };
const EMPTY_MODELS: EquipmentModel[] = [];
const EMPTY_FORKLIFTS: Forklift[] = [];

function validateEquipmentModelForm(editId: string | null, form: EquipmentModelFormState): string | null {
  if (!editId && !form.catalogId) return "Selecciona un modelo del catálogo LiftGo";
  for (const [value, label] of [[form.daily, "Tarifa diaria"], [form.weekly, "Tarifa semanal"], [form.monthly, "Tarifa mensual"]] as const) {
    const error = validateNonNegative(value, label);
    if (error) return error;
  }
  return null;
}

function buildRatesPayload(form: EquipmentModelFormState) {
  return {
    local_alias: form.alias.trim() || null,
    default_daily_rate: form.daily ? Number(form.daily) : 0,
    default_weekly_rate: form.weekly ? Number(form.weekly) : 0,
    default_monthly_rate: form.monthly ? Number(form.monthly) : 0,
  };
}

/**
 * Encapsula queries, mutaciones y estado de formulario CRUD para `EquipmentModelsTab`.
 */
export function useEquipmentModelsTab(canWrite: boolean) {
  const local = useEquipmentModels();
  const catalog = useEquipmentModelCatalog();
  const { data: forklifts } = useForklifts();
  const activate = useActivateEquipmentModel();
  const update = useUpdateEquipmentModel();
  const deactivate = useDeleteEquipmentModel();

  const [open, setOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [form, setForm] = useState<EquipmentModelFormState>(EMPTY_FORM);
  const setField = (key: keyof EquipmentModelFormState, value: string) =>
    setForm((current) => ({ ...current, [key]: value }));

  const models = local.data ?? EMPTY_MODELS;
  const forkliftList = forklifts ?? EMPTY_FORKLIFTS;

  const deactivateMutateRef = useRef(deactivate.mutate);
  useEffect(() => {
    deactivateMutateRef.current = deactivate.mutate;
  });

  const deactivateModel = useCallback((id: string) => {
    if (!canWrite) return;
    deactivateMutateRef.current(id, { onSuccess: () => notifySuccess("Modelo desactivado para esta empresa") });
  }, [canWrite]);

  const openNew = () => {
    if (!canWrite) return;
    setEditId(null);
    setForm(EMPTY_FORM);
    setOpen(true);
  };

  const openEdit = useCallback((model: EquipmentModel) => {
    if (!canWrite) return;
    setEditId(model.id);
    setForm({
      catalogId: model.catalog_model_id ?? "",
      alias: model.local_alias ?? "",
      daily: model.default_daily_rate?.toString() ?? "",
      weekly: model.default_weekly_rate?.toString() ?? "",
      monthly: model.default_monthly_rate?.toString() ?? "",
    });
    setOpen(true);
  }, [canWrite]);

  const submit = () => {
    if (!canWrite || activate.isPending || update.isPending) return;
    const validationError = validateEquipmentModelForm(editId, form);
    if (validationError) {
      notifyValidation({ message: validationError });
      return;
    }
    const rates = buildRatesPayload(form);
    if (editId) {
      update.mutate({ id: editId, ...rates }, {
        onSuccess: () => { notifySuccess("Configuración local actualizada"); setOpen(false); },
      });
    } else {
      activate.mutate({ catalog_model_id: form.catalogId, ...rates }, {
        onSuccess: () => { notifySuccess("Modelo habilitado para esta empresa"); setOpen(false); },
      });
    }
  };

  return {
    local,
    catalog,
    models,
    forkliftList,
    open,
    setOpen,
    editId,
    form,
    setField,
    pending: activate.isPending || update.isPending,
    openNew,
    openEdit,
    deactivateModel,
    submit,
  };
}
