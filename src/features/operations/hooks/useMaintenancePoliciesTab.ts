import { useCallback, useEffect, useRef, useState } from "react";
import {
  useMaintenancePolicies,
  useMaintenancePolicyOptions,
  useCreateMaintenancePolicy,
  useUpdateMaintenancePolicy,
  useDeleteMaintenancePolicy,
  type MaintenancePolicy,
} from "@/features/maintenance";
import { useServerTodayMty } from "@/hooks/useServerTodayMty";
import { notifyValidation } from "@/lib/ui/appFeedback";
import { EMPTY_POLICY_FORM, type MaintenancePolicyFormValues } from "../components/maintenancePolicyFormTypes";

/**
 * Encapsula queries, opciones de equipo, mutaciones y estado de formulario para `MaintenancePoliciesTab`.
 */
export function useMaintenancePoliciesTab() {
  const { data: policies, isLoading, isError, refetch } = useMaintenancePolicies();
  const todayYmd = useServerTodayMty();
  const create = useCreateMaintenancePolicy();
  const update = useUpdateMaintenancePolicy();
  const del = useDeleteMaintenancePolicy();

  const [open, setOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [form, setForm] = useState<MaintenancePolicyFormValues>(EMPTY_POLICY_FORM);
  const [baseline, setBaseline] = useState<MaintenancePolicyFormValues>(EMPTY_POLICY_FORM);
  const setField = (key: keyof MaintenancePolicyFormValues, value: string) =>
    setForm((p) => ({ ...p, [key]: value }));

  const options = useMaintenancePolicyOptions(todayYmd, editId, open);
  const isDirty = JSON.stringify(form) !== JSON.stringify(baseline);

  const updateMutateRef = useRef(update.mutate);
  const delMutateRef = useRef(del.mutate);
  useEffect(() => {
    updateMutateRef.current = update.mutate;
    delMutateRef.current = del.mutate;
  });

  const openNew = () => {
    setEditId(null);
    setForm(EMPTY_POLICY_FORM);
    setBaseline(EMPTY_POLICY_FORM);
    setOpen(true);
  };

  const openEdit = useCallback((p: MaintenancePolicy) => {
    setEditId(p.id);
    const values: MaintenancePolicyFormValues = {
      forklift_id: p.forklift_id,
      provider_name: p.provider_name,
      monthly_cost: String(p.monthly_cost),
      service_type: p.service_type,
      description: p.description ?? "",
    };
    setForm(values);
    setBaseline(values);
    setOpen(true);
  }, []);

  const canSave =
    !isLoading &&
    !isError &&
    options.isReady &&
    !!options.data?.some((forklift) => forklift.id === form.forklift_id);

  const handleSave = () => {
    if (!canSave) {
      notifyValidation({ message: "Espera a que se verifiquen los montacargas y selecciona uno disponible para la póliza." });
      return;
    }
    if (!form.forklift_id || !form.provider_name) {
      notifyValidation({ message: "Montacargas y proveedor son requeridos" });
      return;
    }
    const payload = {
      forklift_id: form.forklift_id,
      provider_name: form.provider_name,
      monthly_cost: parseFloat(form.monthly_cost) || 0,
      service_type: form.service_type || "Póliza de Mantenimiento",
      description: form.description || undefined,
    };
    if (editId) {
      update.mutate({ id: editId, ...payload }, { onSuccess: () => setOpen(false) });
    } else {
      create.mutate(payload, { onSuccess: () => setOpen(false) });
    }
  };

  const toggleActive = useCallback((p: MaintenancePolicy) => {
    updateMutateRef.current({ id: p.id, is_active: !p.is_active });
  }, []);

  const handleDelete = useCallback((id: string) => {
    delMutateRef.current(id);
  }, []);

  return {
    policies,
    isLoading,
    isError,
    refetch,
    options,
    open,
    setOpen,
    editId,
    form,
    isDirty,
    isPending: create.isPending || update.isPending,
    canSave,
    setField,
    openNew,
    openEdit,
    handleSave,
    toggleActive,
    handleDelete,
  };
}
