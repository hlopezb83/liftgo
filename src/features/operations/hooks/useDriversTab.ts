import { useCallback, useEffect, useRef, useState } from "react";
import { useDrivers, useCreateDriver, useUpdateDriver, useDeleteDriver, type Driver } from "@/features/fleet";
import { notifySuccess, notifyValidation } from "@/lib/ui/appFeedback";
import { validateDriverForm } from "../lib/driverFormValidation";

export type DriverFormState = {
  name: string;
  phone: string;
  email: string;
  license_number: string;
  is_active: boolean;
  notes: string;
};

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
  const [form, setForm] = useState<DriverFormState>(EMPTY_DRIVER_FORM);
  const [initialForm, setInitialForm] = useState<DriverFormState>(EMPTY_DRIVER_FORM);
  const isDirty = JSON.stringify(form) !== JSON.stringify(initialForm);
  const setField = (key: keyof DriverFormState, value: string | boolean) =>
    setForm((p) => ({ ...p, [key]: value }));

  const delMutateRef = useRef(del.mutate);
  useEffect(() => {
    delMutateRef.current = del.mutate;
  });

  const openNew = () => {
    if (!canWrite) return;
    openerRef.current = addButtonRef.current;
    setEditId(null);
    setForm(EMPTY_DRIVER_FORM);
    setInitialForm(EMPTY_DRIVER_FORM);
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
    setForm(values);
    setInitialForm(values);
    setOpen(true);
  }, [canWrite]);

  const handleDelete = useCallback((id: string) => {
    if (!canWrite) return;
    delMutateRef.current(id, { onSuccess: () => notifySuccess("Conductor eliminado") });
  }, [canWrite]);

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!canWrite || create.isPending || update.isPending) return;
    const err = validateDriverForm({ name: form.name, email: form.email });
    if (err) {
      notifyValidation({ message: err.message });
      return;
    }
    const payload = {
      name: form.name.trim(),
      phone: form.phone || null,
      email: form.email || null,
      license_number: form.license_number || null,
      is_active: form.is_active,
      notes: form.notes || null,
    };
    if (editId) {
      update.mutate({ id: editId, ...payload }, { onSuccess: () => { notifySuccess("Conductor actualizado"); setOpen(false); } });
    } else {
      create.mutate(payload, { onSuccess: () => { notifySuccess("Conductor agregado"); setOpen(false); } });
    }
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
    isDirty,
    isPending: create.isPending || update.isPending,
    setField,
    openNew,
    openEdit,
    handleDelete,
    handleSubmit,
  };
}
