import { useMemo, useState } from "react";
import { DataTableV2, useLiftgoTable, type ColumnDef } from "@/components/dataTable/v2";
import { QueryErrorState } from "@/components/feedback/QueryErrorState";
import { AddIcon, EditIcon, DeleteIcon } from "@/components/icons";
import { MobileCardList } from "@/components/layout/MobileCardList";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Switch } from "@/components/ui/switch";
import type { MaintenancePolicy } from "@/features/maintenance";
import { useIsMobile } from "@/hooks/use-mobile";
import { formatCurrency } from "@/lib/format/formatCurrency";
import { useMaintenancePoliciesTab } from "../hooks/useMaintenancePoliciesTab";
import { MaintenanceBufferCard } from "./MaintenanceBufferCard";
import { MaintenancePolicyForm } from "./MaintenancePolicyForm";

const EMPTY_POLICIES: MaintenancePolicy[] = [];

export function MaintenancePoliciesTab() {
  const isMobile = useIsMobile();
  const {
    policies,
    isLoading,
    isError,
    error,
    refetch,
    options,
    open,
    setOpen,
    editId,
    form,
    isDirty,
    isPending,
    canSave,
    setField,
    openNew,
    openEdit,
    handleSave,
    toggleActive,
    handleDelete,
  } = useMaintenancePoliciesTab();

  const columns = useMemo<ColumnDef<MaintenancePolicy>[]>(() => [
    { id: "forklift_name", header: "Montacargas", accessorKey: "forklift_name", cell: ({ row }) => <span className="font-medium">{row.original.forklift_name}</span> },
    { id: "provider_name", header: "Proveedor", accessorKey: "provider_name", cell: ({ row }) => row.original.provider_name },
    { id: "service_type", header: "Tipo de Servicio", accessorKey: "service_type", cell: ({ row }) => row.original.service_type },
    { id: "monthly_cost", header: "Costo Mensual", accessorKey: "monthly_cost", meta: { kind: "money" }, cell: ({ row }) => formatCurrency(row.original.monthly_cost) },
    { id: "is_active", header: "Estado", enableSorting: false, cell: ({ row }) => <Switch checked={row.original.is_active} onCheckedChange={() => toggleActive(row.original)} /> },
    { id: "last_generated_month", header: "Último Mes Generado", accessorKey: "last_generated_month", cell: ({ row }) => <span className="text-sm text-muted-foreground">{row.original.last_generated_month ?? "—"}</span> },
    {
      id: "actions",
      header: "",
      enableSorting: false,
      cell: ({ row }) => (
        <MaintenancePolicyRowActions
          policy={row.original}
          onEdit={() => openEdit(row.original)}
          onDelete={() => handleDelete(row.original.id)}
        />
      ),
    },
  ], [openEdit, toggleActive, handleDelete]);

  const table = useLiftgoTable<MaintenancePolicy>({
    data: policies ?? EMPTY_POLICIES,
    columns,
    getRowId: (p) => p.id,
    initialSorting: [{ id: "forklift_name", desc: false }],
    paginated: false,
  });

  return (
    <div className="space-y-4 mt-4">
      <MaintenanceBufferCard />

      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          Configura pólizas de mantenimiento con proveedores externos. Se generará un registro automático cada mes para cada montacargas rentado con póliza activa.
        </p>
        <Button size="sm" onClick={openNew}><AddIcon className="h-4 w-4 mr-1" />Nueva Póliza</Button>
      </div>

      {isError ? (
        <QueryErrorState bare entity="las pólizas de mantenimiento" error={error} onRetry={() => { void refetch(); }} />
      ) : isLoading ? (
        <Card><CardContent className="py-14 text-center text-sm text-muted-foreground">Cargando…</CardContent></Card>
      ) : isMobile ? (
        <MobileCardList
          items={policies ?? []}
          keyExtractor={(p) => p.id}
          emptyMessage="No hay pólizas de mantenimiento configuradas"
          renderCard={(p) => (
            <PolicyMobileCard
              policy={p}
              onToggle={() => toggleActive(p)}
              onEdit={() => openEdit(p)}
              onDelete={() => handleDelete(p.id)}
            />
          )}
        />
      ) : (
        <div className="border rounded-lg">
          <DataTableV2 table={table} isLoading={isLoading} emptyMessage="No hay pólizas de mantenimiento configuradas" />
        </div>
      )}

      <MaintenancePolicyForm
        open={open}
        onOpenChange={setOpen}
        isEdit={!!editId}
        isPending={isPending}
        isDirty={isDirty}
        form={form}
        availableForklifts={isLoading || isError ? undefined : options.data}
        optionsLoading={options.isLoading || isLoading}
        optionsError={options.isError || isError}
        optionsErrorValue={options.error ?? error}
        optionsLimitMessage={options.limitMessage}
        onRetryOptions={() => { void options.refetch(); void refetch(); }}
        canSave={canSave}
        onChange={setField}
        onSave={handleSave}
      />
    </div>
  );
}

function PolicyMobileCard({ policy, onToggle, onEdit, onDelete }: { policy: MaintenancePolicy; onToggle: () => void; onEdit: () => void; onDelete: () => void }) {
  return (
    <Card>
      <CardContent className="p-3 space-y-1">
        <div className="flex items-center justify-between gap-2">
          <span className="font-medium">{policy.forklift_name}</span>
          <div className="flex items-center gap-2">
            <Switch checked={policy.is_active} onCheckedChange={onToggle} />
            <MaintenancePolicyRowActions policy={policy} onEdit={onEdit} onDelete={onDelete} />
          </div>
        </div>
        <div className="text-xs text-muted-foreground truncate">
          {policy.provider_name} · {policy.service_type}
        </div>
        <div className="text-xs text-muted-foreground">
          <span className="font-mono">{formatCurrency(policy.monthly_cost)}</span>
          {policy.last_generated_month ? ` · Último: ${policy.last_generated_month}` : ""}
        </div>
      </CardContent>
    </Card>
  );
}

function MaintenancePolicyRowActions({ policy, onEdit, onDelete }: { policy: MaintenancePolicy; onEdit: () => void; onDelete: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex gap-1">
      <Button variant="ghost" size="icon" aria-label="Editar póliza" title="Editar póliza" onClick={onEdit}><EditIcon className="h-4 w-4" /></Button>
      <Button variant="ghost" size="icon" aria-label="Eliminar póliza" title="Eliminar póliza" onClick={() => setOpen(true)}><DeleteIcon className="h-4 w-4 text-destructive" /></Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title="¿Eliminar póliza?"
        description={`Se eliminará la póliza de ${policy.forklift_name}. Los registros de mantenimiento ya generados no se afectarán.`}
        confirmLabel="Eliminar"
        destructive
        onConfirm={onDelete}
      />
    </div>
  );
}
