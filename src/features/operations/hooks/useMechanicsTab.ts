import { useCallback } from "react";
import { z } from "zod";
import { useCreateMechanic, useDeleteMechanic, useMechanics, useUpdateMechanic, type Mechanic } from "@/features/maintenance";
import { typedZodResolver } from "@/lib/forms/zodResolver";
import { usePersonnelCatalogTab } from "./usePersonnelCatalogTab";

const mechanicFormSchema = z.object({
  name: z.string().min(1, "El nombre es requerido"),
  phone: z.string(),
  email: z.string(),
  specialization: z.string(),
  is_active: z.boolean(),
  notes: z.string(),
});

export type MechanicFormState = z.infer<typeof mechanicFormSchema>;

const EMPTY_MECHANIC_FORM: MechanicFormState = {
  name: "",
  phone: "",
  email: "",
  specialization: "",
  is_active: true,
  notes: "",
};

const normalizeWatched = (watched: Partial<MechanicFormState>): MechanicFormState => ({
  name: watched.name ?? "",
  phone: watched.phone ?? "",
  email: watched.email ?? "",
  specialization: watched.specialization ?? "",
  is_active: watched.is_active ?? true,
  notes: watched.notes ?? "",
});

const MESSAGES = {
  created: "Mecánico agregado",
  updated: "Mecánico actualizado",
  deleted: "Mecánico eliminado",
};

/**
 * Encapsula queries, mutaciones, estado de formulario y manejo de foco para `MechanicsTab`.
 */
export function useMechanicsTab(canWrite: boolean) {
  const { data: mechanics, isLoading, isError, error, refetch } = useMechanics();
  const create = useCreateMechanic();
  const update = useUpdateMechanic();
  const del = useDeleteMechanic();

  const itemToForm = useCallback(
    (m: Mechanic): MechanicFormState => ({
      name: m.name,
      phone: m.phone ?? "",
      email: m.email ?? "",
      specialization: m.specialization ?? "",
      is_active: m.is_active,
      notes: m.notes ?? "",
    }),
    [],
  );

  const formToPayload = useCallback(
    (values: MechanicFormState) => ({
      name: values.name,
      phone: values.phone || null,
      email: values.email || null,
      specialization: values.specialization || null,
      is_active: values.is_active,
      notes: values.notes || null,
    }),
    [],
  );

  const tab = usePersonnelCatalogTab({
    canWrite,
    items: mechanics,
    isLoading,
    isError,
    error,
    refetch,
    create,
    update,
    del,
    resolver: typedZodResolver(mechanicFormSchema),
    emptyForm: EMPTY_MECHANIC_FORM,
    normalizeWatched,
    itemToForm,
    formToPayload,
    firstError: (errors) => errors.name?.message,
    messages: MESSAGES,
  });

  return { ...tab, mechanics: tab.items };
}
