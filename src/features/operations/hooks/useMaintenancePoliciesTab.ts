import { useCallback, useEffect, useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import {
  useMaintenancePolicies,
  useMaintenancePolicyOptions,
  useCreateMaintenancePolicy,
  useUpdateMaintenancePolicy,
  useDeleteMaintenancePolicy,
  type MaintenancePolicy,
} from "@/features/maintenance";
import { useServerTodayMty } from "@/hooks/useServerTodayMty";
import { typedZodResolver } from "@/lib/forms/zodResolver";
import { notifyValidation } from "@/lib/ui/appFeedback";
import { EMPTY_POLICY_FORM, type MaintenancePolicyFormValues } from "../components/maintenancePolicyFormTypes";

const maintenancePolicySchema = z.object({
  forklift_id: z.string().min(1, "Montacargas y proveedor son requeridos"),
  provider_name: z.string().min(1, "Montacargas y proveedor son requeridos"),
  monthly_cost: z.string(),
  service_type: z.string(),
  description: z.string(),
});

/**
 * Encapsula queries, opciones de equipo, mutaciones y estado de formulario para `MaintenancePoliciesTab`.
 */
export function useMaintenancePoliciesTab() {
  const { data: policies, isLoading, isError, error, refetch } = useMaintenancePolicies();
  const todayYmd = useServerTodayMty();
  const create = useCreateMaintenancePolicy();
  const update = useUpdateMaintenancePolicy();
  const del = useDeleteMaintenancePolicy();

  const [open, setOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const rhf = useForm<MaintenancePolicyFormValues>({
    resolver: typedZodResolver(maintenancePolicySchema),
    defaultValues: EMPTY_POLICY_FORM,
  });
  const watched = useWatch({ control: rhf.control });
  const form: MaintenancePolicyFormValues = {
    forklift_id: watched.forklift_id ?? "",
    provider_name: watched.provider_name ?? "",
    monthly_cost: watched.monthly_cost ?? "",
    service_type: watched.service_type ?? EMPTY_POLICY_FORM.service_type,
    description: watched.description ?? "",
  };
  const setField = (key: keyof MaintenancePolicyFormValues, value: string) =>
    rhf.setValue(key, value, { shouldDirty: true });

  const options = useMaintenancePolicyOptions(todayYmd, editId, open);

  const updateMutateRef = useRef(update.mutate);
  const delMutateRef = useRef(del.mutate);
  useEffect(() => {
    updateMutateRef.current = update.mutate;
    delMutateRef.current = del.mutate;
  });

  const openNew = () => {
    setEditId(null);
    rhf.reset(EMPTY_POLICY_FORM);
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
    rhf.reset(values);
    setOpen(true);
  }, [rhf]);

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
    void rhf.handleSubmit(
      (values) => {
        const payload = {
          forklift_id: values.forklift_id,
          provider_name: values.provider_name,
          monthly_cost: parseFloat(values.monthly_cost) || 0,
          service_type: values.service_type || "Póliza de Mantenimiento",
          description: values.description.trim() || null,
        };
        if (editId) {
          update.mutate({ id: editId, ...payload }, { onSuccess: () => setOpen(false) });
        } else {
          create.mutate(payload, { onSuccess: () => setOpen(false) });
        }
      },
      (errors) => {
        const first = errors.forklift_id ?? errors.provider_name;
        notifyValidation({ message: first?.message ?? "Montacargas y proveedor son requeridos" });
      },
    )();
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
    error,
    refetch,
    options,
    open,
    setOpen,
    editId,
    form,
    isDirty: rhf.formState.isDirty,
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
