import { useHasModuleAccess } from "@/hooks/rbac";
import { useDriversTab } from "../hooks/useDriversTab";
import { PersonnelCatalogTab } from "./PersonnelCatalogTab";

const DRIVER_LABELS = {
  regionLabel: "Conductores",
  addButton: "Agregar conductor",
  errorEntity: "los conductores",
  emptyMessage: "No hay conductores registrados",
  dialogNewTitle: "Nuevo conductor",
  dialogEditTitle: "Editar conductor",
  dialogDescription: "Administrar datos del conductor para programación de entregas.",
  editAriaLabel: "Editar conductor",
  deleteAriaLabel: "Eliminar conductor",
  emailPlaceholder: "conductor@correo.com",
  extraColumnId: "license_number",
  extraColumnHeader: "Licencia",
  extraFieldKey: "license_number" as const,
  extraFieldLabel: "Número de Licencia",
  extraFieldPlaceholder: "LIC-12345",
};

export function DriversTab() {
  const canWrite = useHasModuleAccess("Configuración", "full");
  const tab = useDriversTab(canWrite);

  return (
    <PersonnelCatalogTab
      canWrite={canWrite}
      {...tab}
      labels={DRIVER_LABELS}
      renderMobileExtra={(d) =>
        d.license_number ? (
          <div className="text-xs text-muted-foreground">Lic. {d.license_number}</div>
        ) : null
      }
    />
  );
}
