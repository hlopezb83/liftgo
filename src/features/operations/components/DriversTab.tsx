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
import type { Driver } from "@/features/fleet";
import { useHasModuleAccess } from "@/features/users";
import { useIsMobile } from "@/hooks/use-mobile";
import { restoreModalFocus } from "@/lib/ui/restoreModalFocus";
import { useDriversTab, type DriverFormState } from "../hooks/useDriversTab";

const EMPTY_DRIVERS: Driver[] = [];

export function DriversTab() {
  const canWrite = useHasModuleAccess("Configuración", "full");
  const isMobile = useIsMobile();
  const {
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
    isPending,
    setField,
    openNew,
    openEdit,
    handleDelete,
    handleSubmit,
  } = useDriversTab(canWrite);

  const columns = useMemo<ColumnDef<Driver>[]>(() => [
    { id: "name", header: "Nombre", accessorKey: "name", cell: ({ row }) => <span className="font-medium">{row.original.name}</span> },
    { id: "phone", header: "Teléfono", accessorKey: "phone", enableSorting: false, cell: ({ row }) => row.original.phone || "—" },
    { id: "email", header: "Correo", accessorKey: "email", enableSorting: false, cell: ({ row }) => row.original.email || "—" },
    { id: "license_number", header: "Licencia", accessorKey: "license_number", cell: ({ row }) => row.original.license_number || "—" },
    { id: "is_active", header: "Estado", accessorKey: "is_active", cell: ({ row }) => <StatusBadge status={row.original.is_active ? "active" : "inactive"} /> },
    {
      id: "actions",
      header: "",
      enableSorting: false,
      cell: ({ row }) => (
        <DriverRowActions
          driver={row.original}
          onEdit={(opener) => openEdit(row.original, opener)}
          onDelete={() => handleDelete(row.original.id)}
        />
      ),
    },
  ], [openEdit, handleDelete]);

  const table = useLiftgoTable<Driver>({
    data: drivers ?? EMPTY_DRIVERS,
    columns,
    getRowId: (d) => d.id,
    initialSorting: [{ id: "name", desc: false }],
    paginated: false,
  });

  return (
    <div ref={panelRef} tabIndex={-1} role="region" aria-label="Conductores">
      <div className="flex justify-end mb-4">
        {canWrite && <Button ref={addButtonRef} onClick={openNew} size="sm"><AddIcon className="h-4 w-4 mr-2" />Agregar conductor</Button>}
      </div>
      {isError ? (
        <QueryErrorState bare entity="los conductores" onRetry={() => { void refetch(); }} />
      ) : isLoading ? (
        <Card><CardContent className="py-14 text-center text-sm text-muted-foreground">Cargando…</CardContent></Card>
      ) : isMobile ? (
        <MobileCardList
          items={drivers ?? []}
          keyExtractor={(d) => d.id}
          emptyMessage="No hay conductores registrados"
          renderCard={(d) => (
            <Card>
              <CardContent className="p-3 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium">{d.name}</span>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={d.is_active ? "active" : "inactive"} />
                    <DriverRowActions
                      driver={d}
                      onEdit={(opener) => openEdit(d, opener)}
                      onDelete={() => handleDelete(d.id)}
                    />
                  </div>
                </div>
                <div className="text-xs text-muted-foreground truncate">
                  {d.phone || "—"} · {d.email || "—"}
                </div>
                {d.license_number ? (
                  <div className="text-xs text-muted-foreground">Lic. {d.license_number}</div>
                ) : null}
              </CardContent>
            </Card>
          )}
        />
      ) : (
        <DataTableV2 table={table} isLoading={isLoading} emptyMessage="No hay conductores registrados" />
      )}
      <FormDialog
        onCloseAutoFocus={(event) => {
          const opener = openerRef.current;
          const target = opener?.isConnected ? opener : addButtonRef.current ?? panelRef.current;
          restoreModalFocus(event, target);
        }}
        isDirty={isDirty} isPending={isPending} open={open && canWrite} onOpenChange={setOpen} title={`${editId ? "Editar" : "Nuevo"} conductor`} description="Administrar datos del conductor para programación de entregas.">
          <form onSubmit={handleSubmit}>
            <DriverFormFields form={form} set={setField} />
            <FormDialogFooter>
              <FormDialogCancelButton onCancel={() => setOpen(false)} disabled={isPending} />
              <Button type="submit" disabled={isPending}>{editId ? "Guardar" : "Agregar"}</Button>
            </FormDialogFooter>
          </form>
        </FormDialog>
    </div>
  );
}

function DriverFormFields({ form, set }: {
  form: DriverFormState;
  set: (key: keyof DriverFormState, value: string | boolean) => void;
}) {
  const formId = useId();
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
          <Input id={`${formId}-email`} type="email" placeholder="conductor@correo.com" value={form.email} onChange={(e) => set("email", e.target.value)} />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`${formId}-license_number`}>Número de Licencia</Label>
        <Input id={`${formId}-license_number`} placeholder="LIC-12345" value={form.license_number} onChange={(e) => set("license_number", e.target.value)} />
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

function DriverRowActions({ driver, onEdit, onDelete }: { driver: Driver; onEdit: (opener: HTMLButtonElement) => void; onDelete: () => void }) {
  const canWrite = useHasModuleAccess("Configuración", "full");
  const [open, setOpen] = useState(false);
  if (!canWrite) return null;
  return (
    <div className="flex gap-1">
      <Button variant="ghost" size="icon" aria-label="Editar conductor" title="Editar conductor" onClick={(event) => onEdit(event.currentTarget)}><EditIcon className="h-4 w-4" /></Button>
      <Button variant="ghost" size="icon" aria-label="Eliminar conductor" title="Eliminar conductor" onClick={() => setOpen(true)}><DeleteIcon className="h-4 w-4 text-destructive" /></Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={`¿Eliminar ${driver.name}?`}
        description="Esta acción no se puede deshacer."
        confirmLabel="Eliminar"
        destructive
        onConfirm={onDelete}
      />
    </div>
  );
}
