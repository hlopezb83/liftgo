import { useId, useMemo, useState } from "react";
import { DataTableV2, useLiftgoTable, type ColumnDef } from "@/components/dataTable/v2";
import { QueryErrorState } from "@/components/feedback/QueryErrorState";
import { StatusBadge } from "@/components/feedback/StatusBadge";
import { FormDialog, FormDialogFooter } from "@/components/forms/FormDialog";
import { FormDialogCancelButton } from "@/components/forms/FormDialogCancelButton";
import { RequiredMark } from "@/components/forms/RequiredMark";
import { AddIcon, EditIcon, DeleteIcon } from "@/components/icons";
import { MobileCardList } from "@/components/layout/MobileCardList";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import type { Mechanic } from "@/features/maintenance";
import { useHasModuleAccess } from "@/features/users";
import { useIsMobile } from "@/hooks/use-mobile";
import { restoreModalFocus } from "@/lib/ui/restoreModalFocus";
import { useMechanicsTab, type MechanicFormState } from "../hooks/useMechanicsTab";

const EMPTY_MECHANICS: Mechanic[] = [];

export function MechanicsTab() {
  const canWrite = useHasModuleAccess("Configuración", "full");
  const isMobile = useIsMobile();
  const {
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
    isPending,
    setField,
    openNew,
    openEdit,
    handleDelete,
    handleSubmit,
  } = useMechanicsTab(canWrite);

  const columns = useMemo<ColumnDef<Mechanic>[]>(() => [
    { id: "name", header: "Nombre", accessorKey: "name", cell: ({ row }) => <span className="font-medium">{row.original.name}</span> },
    { id: "phone", header: "Teléfono", accessorKey: "phone", enableSorting: false, cell: ({ row }) => row.original.phone || "—" },
    { id: "email", header: "Correo", accessorKey: "email", enableSorting: false, cell: ({ row }) => row.original.email || "—" },
    { id: "specialization", header: "Especialización", accessorKey: "specialization", cell: ({ row }) => row.original.specialization || "—" },
    { id: "is_active", header: "Estado", accessorKey: "is_active", cell: ({ row }) => <StatusBadge status={row.original.is_active ? "active" : "inactive"} /> },
    {
      id: "actions",
      header: "",
      enableSorting: false,
      cell: ({ row }) => (
        <MechanicRowActions
          mechanic={row.original}
          onEdit={(opener) => openEdit(row.original, opener)}
          onDelete={() => handleDelete(row.original.id)}
        />
      ),
    },
  ], [openEdit, handleDelete]);

  const table = useLiftgoTable<Mechanic>({
    data: mechanics ?? EMPTY_MECHANICS,
    columns,
    getRowId: (m) => m.id,
    initialSorting: [{ id: "name", desc: false }],
    paginated: false,
  });

  return (
    <div ref={panelRef} tabIndex={-1} role="region" aria-label="Mecánicos">
      <div className="flex justify-end mb-4">
        {canWrite && <Button ref={addButtonRef} onClick={openNew} size="sm"><AddIcon className="h-4 w-4 mr-2" />Agregar mecánico</Button>}
      </div>
      {isError ? (
        <QueryErrorState bare entity="los mecánicos" onRetry={() => { void refetch(); }} />
      ) : isLoading ? (
        <Card><CardContent className="py-14 text-center text-sm text-muted-foreground">Cargando…</CardContent></Card>
      ) : isMobile ? (
        <MobileCardList
          items={mechanics ?? []}
          keyExtractor={(m) => m.id}
          emptyMessage="No hay mecánicos registrados"
          renderCard={(m) => (
            <Card>
              <CardContent className="p-3 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium">{m.name}</span>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={m.is_active ? "active" : "inactive"} />
                    <MechanicRowActions
                      mechanic={m}
                      onEdit={(opener) => openEdit(m, opener)}
                      onDelete={() => handleDelete(m.id)}
                    />
                  </div>
                </div>
                <div className="text-xs text-muted-foreground truncate">
                  {m.phone || "—"} · {m.email || "—"}
                </div>
                {m.specialization ? (
                  <div className="text-xs text-muted-foreground">{m.specialization}</div>
                ) : null}
              </CardContent>
            </Card>
          )}
        />
      ) : (
        <DataTableV2 table={table} isLoading={isLoading} emptyMessage="No hay mecánicos registrados" />
      )}
      <FormDialog
        onCloseAutoFocus={(event) => {
          const opener = openerRef.current;
          const target = opener?.isConnected ? opener : addButtonRef.current ?? panelRef.current;
          restoreModalFocus(event, target);
        }}
        isDirty={isDirty} isPending={isPending} open={open && canWrite} onOpenChange={setOpen} title={`${editId ? "Editar" : "Nuevo"} mecánico`} description="Administrar datos del mecánico para asignación de mantenimientos.">
          <MechanicFormFields form={form} set={setField} />
          <FormDialogFooter>
            <FormDialogCancelButton onCancel={() => setOpen(false)} disabled={isPending} />
            <Button onClick={handleSubmit} disabled={isPending}>{editId ? "Guardar" : "Agregar"}</Button>
          </FormDialogFooter>
        </FormDialog>
    </div>
  );
}

function MechanicFormFields({ form, set }: {
  form: MechanicFormState;
  set: (key: keyof MechanicFormState, value: string | boolean) => void;
}) {
  const formId = useId();
  return (
    <div className="grid gap-4 py-2">
      <div className="space-y-1.5">
        <Label htmlFor={`${formId}-name`}>Nombre <RequiredMark /></Label>
        <Input id={`${formId}-name`} placeholder="Nombre completo" aria-required="true" value={form.name} onChange={(e) => set("name", e.target.value)} />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <Label htmlFor={`${formId}-phone`}>Teléfono</Label>
          <Input id={`${formId}-phone`} placeholder="+52 55 1234 5678" value={form.phone} onChange={(e) => set("phone", e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`${formId}-email`}>Correo</Label>
          <Input id={`${formId}-email`} type="email" placeholder="mecanico@correo.com" value={form.email} onChange={(e) => set("email", e.target.value)} />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`${formId}-specialization`}>Especialización</Label>
        <Input id={`${formId}-specialization`} placeholder="ej. Hidráulica, Eléctrica" value={form.specialization} onChange={(e) => set("specialization", e.target.value)} />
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

function MechanicRowActions({ mechanic, onEdit, onDelete }: { mechanic: Mechanic; onEdit: (opener: HTMLButtonElement) => void; onDelete: () => void }) {
  const canWrite = useHasModuleAccess("Configuración", "full");
  const [open, setOpen] = useState(false);
  if (!canWrite) return null;
  return (
    <div className="flex gap-1">
      <Button variant="ghost" size="icon" aria-label="Editar mecánico" title="Editar mecánico" onClick={(event) => onEdit(event.currentTarget)}><EditIcon className="h-4 w-4" /></Button>
      <Button variant="ghost" size="icon" aria-label="Eliminar mecánico" title="Eliminar mecánico" onClick={() => setOpen(true)}><DeleteIcon className="h-4 w-4 text-destructive" /></Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={`¿Eliminar ${mechanic.name}?`}
        description="Esta acción no se puede deshacer."
        confirmLabel="Eliminar"
        destructive
        onConfirm={onDelete}
      />
    </div>
  );
}
