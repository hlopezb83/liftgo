import { useHasModuleAccess } from "@/hooks/rbac";
import { useMechanicsTab } from "../hooks/useMechanicsTab";
import { PersonnelCatalogTab } from "./PersonnelCatalogTab";

const MECHANIC_LABELS = {
  regionLabel: "Mecánicos",
  addButton: "Agregar mecánico",
  errorEntity: "los mecánicos",
  emptyMessage: "No hay mecánicos registrados",
  dialogNewTitle: "Nuevo mecánico",
  dialogEditTitle: "Editar mecánico",
  dialogDescription: "Administrar datos del mecánico para órdenes de servicio.",
  editAriaLabel: "Editar mecánico",
  deleteAriaLabel: "Eliminar mecánico",
  emailPlaceholder: "mecanico@correo.com",
  extraColumnId: "specialization",
  extraColumnHeader: "Especialización",
  extraFieldKey: "specialization" as const,
  extraFieldLabel: "Especialización",
  extraFieldPlaceholder: "Hidráulica, Eléctrico, Diésel…",
};

export function MechanicsTab() {
  const canWrite = useHasModuleAccess("Configuración", "full");
  const tab = useMechanicsTab(canWrite);

  return (
    <PersonnelCatalogTab
      canWrite={canWrite}
      items={tab.mechanics}
      isLoading={tab.isLoading}
      isError={tab.isError}
      error={tab.error}
      refetch={tab.refetch}
      panelRef={tab.panelRef}
      addButtonRef={tab.addButtonRef}
      openerRef={tab.openerRef}
      open={tab.open}
      setOpen={tab.setOpen}
      editId={tab.editId}
      form={tab.form}
      isDirty={tab.isDirty}
      isPending={tab.isPending}
      setField={tab.setField}
      openNew={tab.openNew}
      openEdit={tab.openEdit}
      handleDelete={tab.handleDelete}
      handleSubmit={tab.handleSubmit}
      labels={MECHANIC_LABELS}
      renderMobileExtra={(m) =>
        m.specialization ? (
          <div className="text-xs text-muted-foreground">{m.specialization}</div>
        ) : null
      }
    />
  );
}
