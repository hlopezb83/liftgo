import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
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
import { useDrivers, useCreateDriver, useUpdateDriver, useDeleteDriver, Driver } from "@/features/fleet";
import { useHasModuleAccess } from "@/features/users";
import { useIsMobile } from "@/hooks/use-mobile";
import { notifyError, notifySuccess, notifyValidation } from "@/lib/ui/appFeedback";
import { restoreModalFocus } from "@/lib/ui/restoreModalFocus";
import { validateDriverForm } from "../lib/driverFormValidation";

const EMPTY_DRIVERS: Driver[] = [];
const EMPTY_DRIVER_FORM = { name: "", phone: "", email: "", license_number: "", is_active: true, notes: "" };

export function DriversTab() {
  const canWrite = useHasModuleAccess("Configuración", "full");
  const isMobile = useIsMobile();
  const { data: drivers, isLoading, isError, refetch } = useDrivers();
  const create = useCreateDriver();
  const update = useUpdateDriver();
  const del = useDeleteDriver();
  const panelRef = useRef<HTMLDivElement>(null);
  const addButtonRef = useRef<HTMLButtonElement>(null);
  const openerRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_DRIVER_FORM);
  const [initialForm, setInitialForm] = useState(EMPTY_DRIVER_FORM);
  const isDirty = JSON.stringify(form) !== JSON.stringify(initialForm);
  const set = (key: string, value: string | boolean) => setForm((p) => ({ ...p, [key]: value }));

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
    const values = { name: d.name, phone: d.phone ?? "", email: d.email ?? "", license_number: d.license_number ?? "", is_active: d.is_active, notes: d.notes ?? "" };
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
    if (!canWrite) return;
    if (create.isPending || update.isPending) return; // guard doble-submit
    const err = validateDriverForm({ name: form.name, email: form.email });
    if (err) { notifyValidation({ message: err.message }); return; }
    const payload = { name: form.name.trim(), phone: form.phone || null, email: form.email || null, license_number: form.license_number || null, is_active: form.is_active, notes: form.notes || null };
    const onError = (err: Error) => {
      if (err.message?.includes("drivers_name_unique")) notifyError({ error: err, message: "Ya existe un conductor con este nombre", severity: "warning" });
      else notifyError({ error: err, message: "Error al guardar conductor" });
    };
    if (editId) {
      update.mutate({ id: editId, ...payload }, { onSuccess: () => { notifySuccess("Conductor actualizado"); setOpen(false); }, onError });
    } else {
      create.mutate(payload, { onSuccess: () => { notifySuccess("Conductor agregado"); setOpen(false); }, onError });
    }
  };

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
                      onDelete={() => canWrite && del.mutate(d.id, { onSuccess: () => notifySuccess("Conductor eliminado") })}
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
        isDirty={isDirty} isPending={create.isPending || update.isPending} open={open && canWrite} onOpenChange={setOpen} title={`${editId ? "Editar" : "Nuevo"} conductor`} description="Administrar datos del conductor para programación de entregas.">
          <form onSubmit={handleSubmit}>
            <DriverFormFields form={form} set={set} />
            <FormDialogFooter>
              <FormDialogCancelButton onCancel={() => setOpen(false)} disabled={create.isPending || update.isPending} />
              <Button type="submit" disabled={create.isPending || update.isPending}>{editId ? "Guardar" : "Agregar"}</Button>
            </FormDialogFooter>
          </form>
        </FormDialog>
    </div>
  );
}

function DriverFormFields({ form, set }: {
  form: typeof EMPTY_DRIVER_FORM;
  set: (key: keyof typeof EMPTY_DRIVER_FORM, value: string | boolean) => void;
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
