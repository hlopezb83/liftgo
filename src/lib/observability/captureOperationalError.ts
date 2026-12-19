import type { ErrorCode } from "@/lib/domain/errorCatalog";
import { deriveErrorCode, extractErrorDetails } from "@/lib/ui/errorDetailsExtract";
import { databasePrivilegeIncident, databasePrivilegeTarget } from "./databasePrivilegeFailure";
import { getDatabaseReadContext } from "./databaseReadContext";
import { redactPII } from "./scrubPII";
import { Sentry } from "./sentry";

interface ErrorContext { phase?: string; errorCode?: ErrorCode; severity?: "critical" | "warning"; requestId?: string }
const ACTIONABLE = new Set<ErrorCode>(["INTERNAL_ERROR", "NETWORK_ERROR", "DB_PERMISSION_DENIED", "CFDI_FACTURAPI_ERROR", "UNKNOWN"]);
const seen = new WeakSet<object>();
const EXPECTED_STATUS = new Set([401, 404, 409, 422, 429]);

/** Marca un error como ya manejado/suprimido para que `MutationCache.onError` no lo recapture. */
export function markOperationalErrorSuppressed(error: unknown): void {
  if (error && typeof error === "object") seen.add(error);
}

function operationalIncident(error: unknown) {
  const detail = extractErrorDetails(error);
  const privilegeTarget = databasePrivilegeTarget(detail);
  if (detail.validationErrors?.length || EXPECTED_STATUS.has(detail.status ?? 0)
    || (detail.status === 403 && !privilegeTarget)) return;
  if (privilegeTarget) return { incident: databasePrivilegeIncident(privilegeTarget), status: detail.status, code: "42501" };
  // No pasar objetos del backend, variables de mutación ni cuerpos HTTP al SDK.
  const incident = new Error(redactPII(detail.message));
  incident.name = detail.name ?? "OperationalError";
  if (detail.stack) incident.stack = redactPII(detail.stack);
  return { incident, status: detail.status, code: detail.code };
}

/** El navegador reporta el equipo sin internet: el fallo es del dispositivo, no de LiftGO. */
function deviceOffline(): boolean {
  return typeof navigator !== "undefined" && navigator.onLine === false;
}

/** Sólo incidentes técnicos; el reporte completo/PII copiable sigue siendo local. */
export function captureOperationalError(error: unknown, context: ErrorContext): string | undefined {
  if (typeof window === "undefined") return undefined;
  if (context.severity === "warning") {
    markOperationalErrorSuppressed(error);
    return undefined;
  }
  const errorCode = context.errorCode ?? deriveErrorCode(error);
  if (!ACTIONABLE.has(errorCode)) return undefined;
  if (errorCode === "NETWORK_ERROR" && deviceOffline()) return undefined;
  try {
    if (!Sentry.getClient() || (error && typeof error === "object" && seen.has(error))) return undefined;
    const report = operationalIncident(error);
    if (!report) return undefined;
    const read = getDatabaseReadContext(error);
    let eventId: string | undefined;
    Sentry.withScope((scope) => {
      scope.setTag("phase", context.phase ?? "operation");
      scope.setTag("errorCode", errorCode);
      if (context.requestId) scope.setTag("request_id", context.requestId);
      if (read) {
        scope.setTag("db.operation", read.operation);
        scope.setTag("auth.session_state", read.sessionState);
      }
      scope.setContext("operation", { status: read?.status ?? report.status, code: report.code });
      const captured = Sentry.captureException(report.incident);
      if (typeof captured === "string") eventId = captured;
    });
    if (error && typeof error === "object") seen.add(error);
    return eventId;
  } catch {
    /* El fallo del monitoreo no oculta el toast ni su diagnóstico JSON. */
    return undefined;
  }
}
