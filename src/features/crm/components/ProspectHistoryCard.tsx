import { EntityAuditHistoryCard, HIDDEN_DIFF_FIELDS, formatAuditValue, formatTimestamp, translateField, useAuditLogs, type AuditLog } from "@/features/audit";
import { useRolePermissions, useUserRole } from "@/hooks/rbac";
import { getAccessLevel } from "@/lib/rbac";

interface Props {
  prospectId: string;
}

function summarizeChanges(log: AuditLog): string[] {
  if (log.action === "INSERT") return ["Prospecto creado"];
  if (log.action === "DELETE") return ["Prospecto eliminado"];
  const fields = (log.changed_fields || []).filter((f) => !HIDDEN_DIFF_FIELDS.has(f));
  if (fields.length === 0) return ["Sin cambios detectables"];
  return fields.map(
    (f) => `${translateField(f)}: ${formatAuditValue(f, log.old_data?.[f])} → ${formatAuditValue(f, log.new_data?.[f])}`,
  );
}

export function ProspectHistoryCard({ prospectId }: Props) {
  const query = useAuditLogs({ table_name: "prospects", record_id: prospectId });
  // BL-R8-09 (R8-FE-06): RLS devuelve [] (no error) cuando el rol no tiene
  // política en audit_logs, indistinguible de "sin cambios". Se distingue con
  // un gate de UI en vez del módulo Auditoría de la matriz de permisos
  // (esa matriz sólo da acceso a admin/administrativo/auditor, y Ventas SÍ
  // tiene la política RLS restaurada en audit_logs — R9). Por eso el gate
  // combina el nivel de acceso a algún módulo (usuario "activo" en el
  // sistema de permisos) con una excepción explícita para Ventas.
  const { data: role } = useUserRole();
  const { data: perms } = useRolePermissions();
  const canSeeAudit = getAccessLevel(perms, role ?? undefined, "Auditoría") !== "none" || role === "ventas";

  return (
    <EntityAuditHistoryCard
      query={query}
      errorEntity="el historial de cambios"
      summarizeChanges={summarizeChanges}
      formatDate={formatTimestamp}
      canSeeAudit={canSeeAudit}
    />
  );
}
