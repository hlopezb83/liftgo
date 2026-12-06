import { useCallback, useEffect, useRef, useState } from "react";
import { useMechanics, useCreateMechanic, useUpdateMechanic, useDeleteMechanic, type Mechanic } from "@/features/maintenance";
import { notifySuccess, notifyValidation } from "@/lib/ui/appFeedback";

export type MechanicFormState = {
  name: string;
  phone: string;
  email: string;
  specialization: string;
  is_active: boolean;
  notes: string;
};

const EMPTY_MECHANIC_FORM: MechanicFormState = {
  name: "",
  phone: "",
  email: "",
  specialization: "",
  is_active: true,
  notes: "",
};

/**
 * Encapsula queries, mutaciones, estado de formulario y manejo de foco para `MechanicsTab`.
 */
export function useMechanicsTab(canWrite: boolean) {
  const { data: mechanics, isLoading, isError, refetch } = useMechanics();
  const create = useCreateMechanic();
  const update = useUpdateMechanic();
  const del = useDeleteMechanic();

  const panelRef = useRef<HTMLDivElement>(null);
  const addButtonRef = useRef<HTMLButtonElement>(null);
  const openerRef = useRef<HTMLButtonElement>(null);

  const [open, setOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [form, setForm] = useState<MechanicFormState>(EMPTY_MECHANIC_FORM);
  const [initialForm, setInitialForm] = useState<MechanicFormState>(EMPTY_MECHANIC_FORM);
  const isDirty = JSON.stringify(form) !== JSON.stringify(initialForm);
  const setField = (key: keyof MechanicFormState, value: string | boolean) =>
    setForm((p) => ({ ...p, [key]: value }));

  const delMutateRef = useRef(del.mutate);
  useEffect(() => {
    delMutateRef.current = del.mutate;
  });

  const openNew = () => {
    if (!canWrite) return;
    openerRef.current = addButtonRef.current;
    setEditId(null);
    setForm(EMPTY_MECHANIC_FORM);
    setInitialForm(EMPTY_MECHANIC_FORM);
    setOpen(true);
  };

  const openEdit = useCallback((m: Mechanic, opener: HTMLButtonElement) => {
    if (!canWrite) return;
    openerRef.current = opener;
    setEditId(m.id);
    const values: MechanicFormState = {
      name: m.name,
      phone: m.phone ?? "",
      email: m.email ?? "",
      specialization: m.specialization ?? "",
      is_active: m.is_active,
      notes: m.notes ?? "",
    };
    setForm(values);
    setInitialForm(values);
    setOpen(true);
  }, [canWrite]);

  const handleDelete = useCallback((id: string) => {
    if (!canWrite) return;
    delMutateRef.current(id, { onSuccess: () => notifySuccess("Mecánico eliminado") });
  }, [canWrite]);

  const handleSubmit = () => {
    if (!canWrite || create.isPending || update.isPending) return;
    if (!form.name) {
      notifyValidation({ message: "El nombre es requerido" });
      return;
    }
    const payload = {
      name: form.name,
      phone: form.phone || null,
      email: form.email || null,
      specialization: form.specialization || null,
      is_active: form.is_active,
      notes: form.notes || null,
    };
    if (editId) {
      update.mutate({ id: editId, ...payload }, { onSuccess: () => { notifySuccess("Mecánico actualizado"); setOpen(false); } });
    } else {
      create.mutate(payload, { onSuccess: () => { notifySuccess("Mecánico agregado"); setOpen(false); } });
    }
  };

  return {
    mechanics,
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
