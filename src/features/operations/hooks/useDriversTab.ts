import { useCallback, useEffect, useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { useDrivers, useCreateDriver, useUpdateDriver, useDeleteDriver, type Driver } from "@/features/fleet";
import { typedZodResolver } from "@/lib/forms/zodResolver";
import { notifySuccess, notifyValidation } from "@/lib/ui/appFeedback";
import { validateDriverForm } from "../lib/driverFormValidation";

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

/**
 * Encapsula queries, mutaciones, estado de formulario y manejo de foco para `DriversTab`.
 */
export function useDriversTab(canWrite: boolean) {
  const { data: drivers, isLoading, isError, refetch } = useDrivers();
  const create = useCreateDriver();
  const update = useUpdateDriver();
  const del = useDeleteDriver();

  const panelRef = useRef<HTMLDivElement>(null);
  const addButtonRef = useRef<HTMLButtonElement>(null);
  const openerRef = useRef<HTMLButtonElement>(null);

  const [open, setOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const rhf = useForm<DriverFormState>({
    resolver: typedZodResolver(driverFormSchema),
    defaultValues: EMPTY_DRIVER_FORM,
  });
  const watched = useWatch({ control: rhf.control });
  const form: DriverFormState = {
    name: watched.name ?? "",
    phone: watched.phone ?? "",
    email: watched.email ?? "",
    license_number: watched.license_number ?? "",
    is_active: watched.is_active ?? true,
    notes: watched.notes ?? "",
  };
  const setField = (key: keyof DriverFormState, value: string | boolean) =>
    rhf.setValue(key, value as never, { shouldDirty: true });

  const delMutateRef = useRef(del.mutate);
  useEffect(() => {
    delMutateRef.current = del.mutate;
  });

  const openNew = () => {
    if (!canWrite) return;
    openerRef.current = addButtonRef.current;
    setEditId(null);
    rhf.reset(EMPTY_DRIVER_FORM);
    setOpen(true);
  };

  const openEdit = useCallback((d: Driver, opener: HTMLButtonElement) => {
    if (!canWrite) return;
    openerRef.current = opener;
    setEditId(d.id);
    const values: DriverFormState = {
      name: d.name,
      phone: d.phone ?? "",
      email: d.email ?? "",
      license_number: d.license_number ?? "",
      is_active: d.is_active,
      notes: d.notes ?? "",
    };
    rhf.reset(values);
    setOpen(true);
  }, [canWrite, rhf]);

  const handleDelete = useCallback((id: string) => {
    if (!canWrite) return;
    delMutateRef.current(id, { onSuccess: () => notifySuccess("Conductor eliminado") });
  }, [canWrite]);

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!canWrite || create.isPending || update.isPending) return;
    void rhf.handleSubmit(
      (values) => {
        const payload = {
          name: values.name.trim(),
          phone: values.phone || null,
          email: values.email || null,
          license_number: values.license_number || null,
          is_active: values.is_active,
          notes: values.notes || null,
        };
        if (editId) {
          update.mutate({ id: editId, ...payload }, { onSuccess: () => { notifySuccess("Conductor actualizado"); setOpen(false); } });
        } else {
          create.mutate(payload, { onSuccess: () => { notifySuccess("Conductor agregado"); setOpen(false); } });
        }
      },
      (errors) => {
        const first = errors.name ?? errors.email;
        if (first?.message) notifyValidation({ message: first.message });
      },
    )(e);
  };

  return {
    drivers,
    isLoading,
    isError,
    refetch,
    panelRef,
    addButtonRef,
    openerRef,
    open,
    setOpen,
    editId,
    form,
    isDirty: rhf.formState.isDirty,
    isPending: create.isPending || update.isPending,
    setField,
    openNew,
    openEdit,
    handleDelete,
    handleSubmit,
  };
}
