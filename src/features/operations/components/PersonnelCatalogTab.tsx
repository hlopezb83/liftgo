import { useId, useMemo, useState, type FormEvent, type RefObject } from "react";
import { DataTableV2, useLiftgoTable, type ColumnDef } from "@/components/dataTable/v2";
import { QueryErrorState } from "@/components/feedback/QueryErrorState";
import { StatusBadge } from "@/components/feedback/StatusBadge";
import { FormDialog, FormDialogFooter } from "@/components/forms/FormDialog";
import { FormDialogCancelButton } from "@/components/forms/FormDialogCancelButton";
import { RequiredMark } from "@/components/forms/RequiredMark";
import { AddIcon, DeleteIcon, EditIcon } from "@/components/icons";
import { MobileCardList } from "@/components/layout/MobileCardList";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useHasModuleAccess } from "@/hooks/rbac";
import { useIsMobile } from "@/hooks/use-mobile";
import { restoreModalFocus } from "@/lib/ui/restoreModalFocus";
import type { PersonnelCatalogItem, PersonnelFormBase } from "../hooks/usePersonnelCatalogTab";

interface PersonnelCatalogTabProps<TItem extends PersonnelCatalogItem, TForm extends PersonnelFormBase> {
  canWrite: boolean;
  items: TItem[] | undefined;
  isLoading: boolean;
  isError: boolean;
  error?: unknown;
  refetch: () => Promise<unknown>;
  panelRef: RefObject<HTMLDivElement | null>;
  addButtonRef: RefObject<HTMLButtonElement | null>;
  openerRef: RefObject<HTMLButtonElement | null>;
  open: boolean;
  setOpen: (open: boolean) => void;
  editId: string | null;
  form: TForm;
  isDirty: boolean;
  isPending: boolean;
  setField: (key: keyof TForm, value: string | boolean) => void;
  openNew: () => void;
  openEdit: (item: TItem, opener: HTMLButtonElement) => void;
  handleDelete: (id: string) => void;
  handleSubmit: (e?: FormEvent) => void;
  labels: {
    regionLabel: string;
    addButton: string;
    errorEntity: string;
    emptyMessage: string;
    dialogNewTitle: string;
    dialogEditTitle: string;
    dialogDescription: string;
    editAriaLabel: string;
    deleteAriaLabel: string;
    emailPlaceholder: string;
    extraColumnId: string;
    extraColumnHeader: string;
    extraFieldKey: keyof TForm;
    extraFieldLabel: string;
    extraFieldPlaceholder: string;
  };
  renderMobileExtra: (item: TItem) => React.ReactNode;
}

export function PersonnelCatalogTab<TItem extends PersonnelCatalogItem, TForm extends PersonnelFormBase>({
  canWrite,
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
  isDirty,
  isPending,
  setField,
  openNew,
  openEdit,
  handleDelete,
  handleSubmit,
  labels,
  renderMobileExtra,
}: PersonnelCatalogTabProps<TItem, TForm>) {
  const isMobile = useIsMobile();
  const safeItems = useMemo(() => items ?? [], [items]);

  const columns = useMemo<ColumnDef<TItem>[]>(
    () => [
      { id: "name", header: "Nombre", accessorFn: (r) => r.name, cell: ({ row }) => <span className="font-medium">{row.original.name}</span> },
      { id: "phone", header: "Teléfono", accessorFn: (r) => r.phone, enableSorting: false, cell: ({ row }) => row.original.phone || "—" },
      { id: "email", header: "Correo", accessorFn: (r) => r.email, enableSorting: false, cell: ({ row }) => row.original.email || "—" },
      {
        id: labels.extraColumnId,
        header: labels.extraColumnHeader,
        accessorFn: (r) => (r as unknown as Record<string, string | null | undefined>)[String(labels.extraFieldKey)] ?? null,
        cell: ({ row }) => (row.original as unknown as Record<string, string | null | undefined>)[String(labels.extraFieldKey)] || "—",
      },
      { id: "is_active", header: "Estado", accessorFn: (r) => r.is_active, cell: ({ row }) => <StatusBadge status={row.original.is_active ? "active" : "inactive"} /> },
      {
        id: "actions",
        header: "",
        enableSorting: false,
        cell: ({ row }) => (
          <PersonnelRowActions
            name={row.original.name}
            editAriaLabel={labels.editAriaLabel}
            deleteAriaLabel={labels.deleteAriaLabel}
            onEdit={(opener) => openEdit(row.original, opener)}
            onDelete={() => handleDelete(row.original.id)}
          />
        ),
      },
    ],
    [handleDelete, labels.deleteAriaLabel, labels.editAriaLabel, labels.extraColumnHeader, labels.extraColumnId, labels.extraFieldKey, openEdit],
  );

  const table = useLiftgoTable<TItem>({
    data: safeItems,
    columns,
    getRowId: (d) => d.id,
    initialSorting: [{ id: "name", desc: false }],
    paginated: false,
  });

  return (
    <div ref={panelRef} tabIndex={-1} role="region" aria-label={labels.regionLabel}>
      <div className="flex justify-end mb-4">
        {canWrite && (
          <Button ref={addButtonRef} onClick={openNew} size="sm">
            <AddIcon className="h-4 w-4 mr-2" />
            {labels.addButton}
          </Button>
        )}
      </div>
      {isError ? (
        <QueryErrorState bare entity={labels.errorEntity} error={error} onRetry={() => { void refetch(); }} />
      ) : isLoading ? (
        <Card><CardContent className="py-14 text-center text-sm text-muted-foreground">Cargando…</CardContent></Card>
      ) : isMobile ? (
        <MobileCardList
          items={safeItems}
          keyExtractor={(d) => d.id}
          emptyMessage={labels.emptyMessage}
          renderCard={(d) => (
            <Card>
              <CardContent className="p-3 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium">{d.name}</span>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={d.is_active ? "active" : "inactive"} />
                    <PersonnelRowActions
                      name={d.name}
                      editAriaLabel={labels.editAriaLabel}
                      deleteAriaLabel={labels.deleteAriaLabel}
                      onEdit={(opener) => openEdit(d, opener)}
                      onDelete={() => handleDelete(d.id)}
                    />
                  </div>
                </div>
                <div className="text-xs text-muted-foreground truncate">
                  {d.phone || "—"} · {d.email || "—"}
                </div>
                {renderMobileExtra(d)}
              </CardContent>
            </Card>
          )}
        />
      ) : (
        <DataTableV2 table={table} isLoading={isLoading} emptyMessage={labels.emptyMessage} />
      )}
      <FormDialog
        onCloseAutoFocus={(event) => {
          const opener = openerRef.current;
          const target = opener?.isConnected ? opener : addButtonRef.current ?? panelRef.current;
          restoreModalFocus(event, target);
        }}
        isDirty={isDirty}
        isPending={isPending}
        open={open && canWrite}
        onOpenChange={setOpen}
        title={editId ? labels.dialogEditTitle : labels.dialogNewTitle}
        description={labels.dialogDescription}
      >
        <form onSubmit={handleSubmit}>
          <PersonnelFormFields form={form} set={setField} labels={labels} />
          <FormDialogFooter>
            <FormDialogCancelButton onCancel={() => setOpen(false)} disabled={isPending} />
            <Button type="submit" disabled={isPending}>{editId ? "Guardar" : "Agregar"}</Button>
          </FormDialogFooter>
        </form>
      </FormDialog>
    </div>
  );
}

function PersonnelFormFields<TForm extends PersonnelFormBase>({
  form,
  set,
  labels,
}: {
  form: TForm;
  set: (key: keyof TForm, value: string | boolean) => void;
  labels: Pick<
    PersonnelCatalogTabProps<PersonnelCatalogItem, TForm>["labels"],
    "emailPlaceholder" | "extraFieldKey" | "extraFieldLabel" | "extraFieldPlaceholder"
  >;
}) {
  const formId = useId();
  const extraKey = labels.extraFieldKey;
  return (
    <div className="grid gap-4 py-2">
      <div className="space-y-1.5">
        <Label htmlFor={`${formId}-name`}>Nombre <RequiredMark /></Label>
        <Input id={`${formId}-name`} placeholder="Nombre completo" value={form.name} onChange={(e) => set("name", e.target.value)} required />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <Label htmlFor={`${formId}-phone`}>Teléfono</Label>
          <Input id={`${formId}-phone`} placeholder="+52 55 1234 5678" value={form.phone} onChange={(e) => set("phone", e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`${formId}-email`}>Correo</Label>
          <Input id={`${formId}-email`} type="email" placeholder={labels.emailPlaceholder} value={form.email} onChange={(e) => set("email", e.target.value)} />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`${formId}-extra`}>{labels.extraFieldLabel}</Label>
        <Input
          id={`${formId}-extra`}
          placeholder={labels.extraFieldPlaceholder}
          value={String(form[extraKey] ?? "")}
          onChange={(e) => set(extraKey, e.target.value)}
        />
      </div>
      <div className="flex items-center gap-2">
        <Switch id={`${formId}-active`} checked={form.is_active} onCheckedChange={(v) => set("is_active", v)} />
        <Label htmlFor={`${formId}-active`}>Activo</Label>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`${formId}-notes`}>Notas</Label>
        <Input id={`${formId}-notes`} placeholder="Notas opcionales" value={form.notes} onChange={(e) => set("notes", e.target.value)} />
      </div>
    </div>
  );
}

function PersonnelRowActions({
  name,
  editAriaLabel,
  deleteAriaLabel,
  onEdit,
  onDelete,
}: {
  name: string;
  editAriaLabel: string;
  deleteAriaLabel: string;
  onEdit: (opener: HTMLButtonElement) => void;
  onDelete: () => void;
}) {
  const canWrite = useHasModuleAccess("Configuración", "full");
  const [open, setOpen] = useState(false);
  if (!canWrite) return null;
  return (
    <div className="flex gap-1">
      <Button variant="ghost" size="icon" aria-label={editAriaLabel} title={editAriaLabel} onClick={(event) => onEdit(event.currentTarget)}>
        <EditIcon className="h-4 w-4" />
      </Button>
      <Button variant="ghost" size="icon" aria-label={deleteAriaLabel} title={deleteAriaLabel} onClick={() => setOpen(true)}>
        <DeleteIcon className="h-4 w-4 text-destructive" />
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={`¿Eliminar ${name}?`}
        description="Esta acción no se puede deshacer."
        confirmLabel="Eliminar"
        destructive
        onConfirm={onDelete}
      />
    </div>
  );
}
