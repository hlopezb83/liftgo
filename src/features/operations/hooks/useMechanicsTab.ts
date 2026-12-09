import { useCallback, useEffect, useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { useMechanics, useCreateMechanic, useUpdateMechanic, useDeleteMechanic, type Mechanic } from "@/features/maintenance";
import { typedZodResolver } from "@/lib/forms/zodResolver";
import { notifySuccess, notifyValidation } from "@/lib/ui/appFeedback";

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
  const rhf = useForm<MechanicFormState>({
    resolver: typedZodResolver(mechanicFormSchema),
    defaultValues: EMPTY_MECHANIC_FORM,
  });
  const watched = useWatch({ control: rhf.control });
  const form: MechanicFormState = {
    name: watched.name ?? "",
    phone: watched.phone ?? "",
    email: watched.email ?? "",
    specialization: watched.specialization ?? "",
    is_active: watched.is_active ?? true,
    notes: watched.notes ?? "",
  };
  const setField = (key: keyof MechanicFormState, value: string | boolean) =>
    rhf.setValue(key, value as never, { shouldDirty: true });

  const delMutateRef = useRef(del.mutate);
  useEffect(() => {
    delMutateRef.current = del.mutate;
  });

  const openNew = () => {
    if (!canWrite) return;
    openerRef.current = addButtonRef.current;
    setEditId(null);
    rhf.reset(EMPTY_MECHANIC_FORM);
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
    rhf.reset(values);
    setOpen(true);
  }, [canWrite, rhf]);

  const handleDelete = useCallback((id: string) => {
    if (!canWrite) return;
    delMutateRef.current(id, { onSuccess: () => notifySuccess("Mecánico eliminado") });
  }, [canWrite]);

  const handleSubmit = () => {
    if (!canWrite || create.isPending || update.isPending) return;
    void rhf.handleSubmit(
      (values) => {
        const payload = {
          name: values.name,
          phone: values.phone || null,
          email: values.email || null,
          specialization: values.specialization || null,
          is_active: values.is_active,
          notes: values.notes || null,
        };
        if (editId) {
          update.mutate({ id: editId, ...payload }, { onSuccess: () => { notifySuccess("Mecánico actualizado"); setOpen(false); } });
        } else {
          create.mutate(payload, { onSuccess: () => { notifySuccess("Mecánico agregado"); setOpen(false); } });
        }
      },
      (errors) => {
        if (errors.name?.message) notifyValidation({ message: errors.name.message });
      },
    )();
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
    isDirty: rhf.formState.isDirty,
    isPending: create.isPending || update.isPending,
    setField,
    openNew,
    openEdit,
    handleDelete,
    handleSubmit,
  };
}
