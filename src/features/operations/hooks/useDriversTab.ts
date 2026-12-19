import { useCallback } from "react";
import { z } from "zod";
import { useCreateDriver, useDeleteDriver, useDrivers, useUpdateDriver, type Driver } from "@/features/fleet";
import { typedZodResolver } from "@/lib/forms/zodResolver";
import { validateDriverForm } from "../lib/driverFormValidation";
import { usePersonnelCatalogTab } from "./usePersonnelCatalogTab";

const driverFormSchema = z
  .object({
    name: z.string(),
    phone: z.string(),
    email: z.string(),
    license_number: z.string(),
    is_active: z.boolean(),
    notes: z.string(),
  })
  .superRefine((values, ctx) => {
    const err = validateDriverForm({ name: values.name, email: values.email });
    if (err) {
      ctx.addIssue({ code: "custom", path: [err.field], message: err.message });
    }
  });

export type DriverFormState = z.infer<typeof driverFormSchema>;

const EMPTY_DRIVER_FORM: DriverFormState = {
  name: "",
  phone: "",
  email: "",
  license_number: "",
  is_active: true,
  notes: "",
};

const normalizeWatched = (watched: Partial<DriverFormState>): DriverFormState => ({
  name: watched.name ?? "",
  phone: watched.phone ?? "",
  email: watched.email ?? "",
  license_number: watched.license_number ?? "",
  is_active: watched.is_active ?? true,
  notes: watched.notes ?? "",
});

const MESSAGES = {
  created: "Conductor agregado",
  updated: "Conductor actualizado",
  deleted: "Conductor eliminado",
};

/**
 * Encapsula queries, mutaciones, estado de formulario y manejo de foco para `DriversTab`.
 */
export function useDriversTab(canWrite: boolean) {
  const { data: drivers, isLoading, isError, error, refetch } = useDrivers();
  const create = useCreateDriver();
  const update = useUpdateDriver();
  const del = useDeleteDriver();

  const itemToForm = useCallback(
    (d: Driver): DriverFormState => ({
      name: d.name,
      phone: d.phone ?? "",
      email: d.email ?? "",
      license_number: d.license_number ?? "",
      is_active: d.is_active,
      notes: d.notes ?? "",
    }),
    [],
  );

  const formToPayload = useCallback(
    (values: DriverFormState) => ({
      name: values.name.trim(),
      phone: values.phone || null,
      email: values.email || null,
      license_number: values.license_number || null,
      is_active: values.is_active,
      notes: values.notes || null,
    }),
    [],
  );

  const tab = usePersonnelCatalogTab({
    canWrite,
    items: drivers,
    isLoading,
    isError,
    error,
    refetch,
    create,
    update,
    del,
    resolver: typedZodResolver(driverFormSchema),
    emptyForm: EMPTY_DRIVER_FORM,
    normalizeWatched,
    itemToForm,
    formToPayload,
    firstError: (errors) => (errors.name ?? errors.email)?.message,
    messages: MESSAGES,
  });

  return { ...tab, drivers: tab.items };
}
