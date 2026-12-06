import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.118.0";
import { requireServiceOrRole } from "../_shared/auth.ts";
import type { authenticateCronRequest } from "../_shared/cronAuth.ts";
import type { createRequestDiagnostics } from "../_shared/edgeDiagnostics.ts";
import { jsonError } from "../_shared/http.ts";
import { resolveCallerOrganization } from "../_shared/orgContext.ts";
import type { getAdminClient } from "../_shared/supabaseClients.ts";
import { futurePeriodLimit } from "./futurePeriods.ts";
import type { RecurringPerformance } from "./performance.ts";
import type { PlanItem, RecurringPlan } from "./planTypes.ts";

const TZ = "America/Monterrey";

export interface RecurringRequestBody {
  preview?: boolean;
  bookingIds?: string[];
  selections?: Array<{
    bookingId?: string;
    periodStart?: string;
    expectedFingerprint?: string;
  }>;
  allowStaleRate?: boolean;
  includeFuturePeriods?: boolean;
  futureThroughMonth?: string;
}

export function nowInMonterrey(): Date {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).formatToParts(new Date());
  const get = (t: string) =>
    Number(parts.find((p) => p.type === t)?.value ?? "0");
  return new Date(
    Date.UTC(
      get("year"),
      get("month") - 1,
      get("day"),
      get("hour"),
      get("minute"),
      get("second"),
    ),
  );
}

function formatObjectError(e: Record<string, unknown>): string {
  const parts: string[] = [];
  if (e.message !== undefined) parts.push(errorMessage(e.message));
  if (typeof e.details === "string" && e.details) parts.push(e.details);
  if (typeof e.hint === "string" && e.hint) parts.push(e.hint);
  if (typeof e.code === "string" && e.code) parts.push(`(código ${e.code})`);
  if (parts.length > 0) return parts.join(" · ");
  try {
    return JSON.stringify(e).slice(0, 500);
  } catch {
    return "Error sin detalle";
  }
}

export function errorMessage(error: unknown): string {
  if (typeof error === "string") {
    return error && error !== "[object Object]" ? error : "Error sin detalle";
  }
  if (error instanceof Error) return error.message || "Error sin detalle";
  if (typeof error === "object" && error !== null) {
    return formatObjectError(error as Record<string, unknown>);
  }
  return error == null ? "Error sin detalle" : String(error);
}

function isValidSelectionEntry(selection: unknown): boolean {
  if (!selection || typeof selection !== "object") return false;
  const s = selection as { bookingId?: unknown; periodStart?: unknown };
  if (typeof s.bookingId !== "string" || !s.bookingId) return false;
  if (
    typeof s.periodStart !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(s.periodStart)
  ) return false;
  const parsed = Date.parse(`${s.periodStart}T00:00:00Z`);
  return Number.isFinite(parsed) &&
    new Date(parsed).toISOString().slice(0, 10) === s.periodStart;
}

function validateFuturePeriodScope(
  req: Request,
  body: RecurringRequestBody,
  scopeOrganizationId: string | null,
): Response | null {
  if (body.includeFuturePeriods !== true) return null;
  if (!scopeOrganizationId) {
    return jsonError(
      req,
      403,
      "Anticipar períodos requiere un operador autenticado",
    );
  }
  if (
    body.bookingIds !== undefined ||
    (!body.preview && !Array.isArray(body.selections))
  ) {
    return jsonError(
      req,
      400,
      "Anticipar períodos requiere selección exacta de reserva y período",
    );
  }
  return null;
}

function validateBodyFields(
  req: Request,
  body: RecurringRequestBody,
  planningDate: Date | undefined,
  scopeOrganizationId: string | null,
): Response | null {
  for (const key of ["preview", "allowStaleRate"] as const) {
    if (body[key] !== undefined && typeof body[key] !== "boolean") {
      return jsonError(req, 400, `${key} debe ser booleano`);
    }
  }
  try {
    futurePeriodLimit(body, planningDate ?? nowInMonterrey());
  } catch (error) {
    return jsonError(req, 400, errorMessage(error));
  }
  if (
    body.selections !== undefined &&
    (!Array.isArray(body.selections) ||
      !body.selections.every(isValidSelectionEntry))
  ) {
    return jsonError(req, 400, "Selección de períodos inválida");
  }
  if (
    body.bookingIds !== undefined &&
    (!Array.isArray(body.bookingIds) ||
      body.bookingIds.some((id) => typeof id !== "string" || !id))
  ) {
    return jsonError(req, 400, "Selección de reservas inválida");
  }
  return validateFuturePeriodScope(req, body, scopeOrganizationId);
}

export async function parseAndValidateRecurringRequest(
  req: Request,
  planningDate: Date | undefined,
  scopeOrganizationId: string | null,
): Promise<
  { ok: true; body: RecurringRequestBody } | { ok: false; response: Response }
> {
  let body: RecurringRequestBody = {};
  try {
    const text = await req.text();
    if (text) body = JSON.parse(text);
  } catch {
    return { ok: false, response: jsonError(req, 400, "JSON inválido") };
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return {
      ok: false,
      response: jsonError(req, 400, "Se requiere un objeto JSON"),
    };
  }
  const validationErr = validateBodyFields(
    req,
    body,
    planningDate,
    scopeOrganizationId,
  );
  if (validationErr) return { ok: false, response: validationErr };
  return { ok: true, body };
}

export async function resolveRecurringAuth(
  req: Request,
  dependencies: {
    authenticateCronRequest?: typeof authenticateCronRequest;
    requireServiceOrRole?: typeof requireServiceOrRole;
    getAdminClient?: typeof getAdminClient;
  },
  defaultCronAuth: typeof authenticateCronRequest,
  defaultAdminClient: typeof getAdminClient,
  metrics: RecurringPerformance,
  diag: ReturnType<typeof createRequestDiagnostics>,
): Promise<
  | {
    ok: true;
    isCron: boolean;
    supabase: SupabaseClient;
    scopeOrganizationId: string | null;
  }
  | { ok: false; response: Response }
> {
  const cronAuth = await metrics.measure(
    "auth_cron",
    () => (dependencies.authenticateCronRequest ?? defaultCronAuth)(req),
  );
  if (cronAuth.ok) {
    diag.authenticated({ role: "service_role" });
    return {
      ok: true,
      isCron: true,
      supabase: (dependencies.getAdminClient ?? defaultAdminClient)(),
      scopeOrganizationId: null,
    };
  }

  const auth = await metrics.measure(
    "auth_user",
    () =>
      (dependencies.requireServiceOrRole ?? requireServiceOrRole)(req, [
        "admin",
        "administrativo",
      ]),
  );
  if (!auth.ok) return { ok: false, response: auth.response };
  diag.authenticated({ userId: auth.userId, role: auth.role ?? undefined });

  let scopeOrganizationId: string | null = null;
  if (auth.role !== "service_role") {
    const callerOrg = await metrics.measure(
      "auth_org",
      () => resolveCallerOrganization(auth.adminClient, auth.userId),
    );
    if (!callerOrg.ok) {
      return {
        ok: false,
        response: jsonError(req, callerOrg.status, callerOrg.message),
      };
    }
    scopeOrganizationId = callerOrg.organizationId;
    diag.organization(scopeOrganizationId);
  }
  return {
    ok: true,
    isCron: false,
    supabase: auth.adminClient,
    scopeOrganizationId,
  };
}

export function validateFutureSelections(
  req: Request,
  body: RecurringRequestBody,
  targetItems: PlanItem[],
  lines: RecurringPlan["lines"],
): Response | null {
  if (
    body.includeFuturePeriods &&
    body.selections?.some((selection) =>
      !targetItems.some((item) =>
        item.bookingId === selection.bookingId &&
        item.startStr === selection.periodStart
      ) ||
      typeof selection.expectedFingerprint !== "string" ||
      !lines.some((line) =>
        line.eligible && line.bookingId === selection.bookingId &&
        line.periodStart === selection.periodStart &&
        line.previewFingerprint === selection.expectedFingerprint
      )
    )
  ) {
    return jsonError(
      req,
      409,
      "La selección cambió o ya no está disponible; actualiza la vista previa",
    );
  }

  const selectedKeys = new Set(
    targetItems.map((item) => `${item.bookingId}|${item.startStr}`),
  );
  for (const item of targetItems) {
    const isFutureItem = lines.some((line) =>
      line.bookingId === item.bookingId &&
      line.periodStart === item.startStr && line.isFuture
    );
    if (!isFutureItem) continue;
    const missingEarlier = lines.some((line) =>
      line.bookingId === item.bookingId &&
      line.periodStart < item.startStr &&
      (!line.eligible ||
        !selectedKeys.has(`${line.bookingId}|${line.periodStart}`))
    );
    if (missingEarlier) {
      return jsonError(
        req,
        409,
        "Para anticipar un período debes seleccionar todos los períodos pendientes anteriores de la reserva",
      );
    }
  }
  return null;
}
