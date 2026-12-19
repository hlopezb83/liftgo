import { useCallback, useEffect, useRef, useState } from "react";
import { useForm, useWatch, type DefaultValues, type FieldErrors, type FieldValues, type Resolver } from "react-hook-form";
import { notifySuccess, notifyValidation } from "@/lib/ui/appFeedback";

export interface PersonnelCatalogItem {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  is_active: boolean;
  notes: string | null;
}

export interface PersonnelFormBase {
  name: string;
  phone: string;
  email: string;
  is_active: boolean;
  notes: string;
}

interface MutationLike<TArg> {
  isPending: boolean;
  mutate: (arg: TArg, options?: { onSuccess?: () => void }) => void;
}

interface UsePersonnelCatalogTabConfig<
  TItem extends PersonnelCatalogItem,
  TForm extends PersonnelFormBase & FieldValues,
  TPayload,
> {
  canWrite: boolean;
  items: TItem[] | undefined;
  isLoading: boolean;
  isError: boolean;
  error?: unknown;
  refetch: () => Promise<unknown>;
  create: MutationLike<TPayload>;
  update: MutationLike<TPayload & { id: string }>;
  del: MutationLike<string>;
  resolver: Resolver<TForm>;
  emptyForm: TForm;
  normalizeWatched: (watched: Partial<TForm>) => TForm;
  itemToForm: (item: TItem) => TForm;
  formToPayload: (values: TForm) => TPayload;
  firstError: (errors: FieldErrors<TForm>) => string | undefined;
  messages: {
    created: string;
    updated: string;
    deleted: string;
  };
}

export function usePersonnelCatalogTab<
  TItem extends PersonnelCatalogItem,
  TForm extends PersonnelFormBase & FieldValues,
  TPayload,
>({
  canWrite,
  items,
  isLoading,
  isError,
  error,
  refetch,
  create,
  update,
  del,
  resolver,
  emptyForm,
  normalizeWatched,
  itemToForm,
  formToPayload,
  firstError,
  messages,
}: UsePersonnelCatalogTabConfig<TItem, TForm, TPayload>) {
  const panelRef = useRef<HTMLDivElement>(null);
  const addButtonRef = useRef<HTMLButtonElement>(null);
  const openerRef = useRef<HTMLButtonElement>(null);

  const [open, setOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const rhf = useForm<TForm>({
    resolver,
    defaultValues: emptyForm as DefaultValues<TForm>,
  });
  const watched = useWatch({ control: rhf.control }) as Partial<TForm>;
  const form = normalizeWatched(watched);
  const setField = (key: keyof TForm, value: string | boolean) =>
    rhf.setValue(key as never, value as never, { shouldDirty: true });

  const delMutateRef = useRef(del.mutate);
  useEffect(() => {
    delMutateRef.current = del.mutate;
  });

  const openNew = () => {
    if (!canWrite) return;
    openerRef.current = addButtonRef.current;
    setEditId(null);
    rhf.reset(emptyForm);
    setOpen(true);
  };

  const openEdit = useCallback(
    (item: TItem, opener: HTMLButtonElement) => {
      if (!canWrite) return;
      openerRef.current = opener;
      setEditId(item.id);
      rhf.reset(itemToForm(item));
      setOpen(true);
    },
    [canWrite, itemToForm, rhf],
  );

  const handleDelete = useCallback(
    (id: string) => {
      if (!canWrite) return;
      delMutateRef.current(id, { onSuccess: () => notifySuccess(messages.deleted) });
    },
    [canWrite, messages.deleted],
  );

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!canWrite || create.isPending || update.isPending) return;
    void rhf.handleSubmit(
      (values) => {
        const payload = formToPayload(values);
        if (editId) {
          update.mutate(
            { id: editId, ...payload },
            { onSuccess: () => { notifySuccess(messages.updated); setOpen(false); } },
          );
        } else {
          create.mutate(payload, {
            onSuccess: () => { notifySuccess(messages.created); setOpen(false); },
          });
        }
      },
      (errors) => {
        const msg = firstError(errors);
        if (msg) notifyValidation({ message: msg });
      },
    )(e);
  };

  return {
    items,
    isLoading,
    isError,
    error,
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
