import { requireServiceOrRole } from "../_shared/auth.ts";
import { handleCors } from "../_shared/cors.ts";
import { authenticateCronRequest } from "../_shared/cronAuth.ts";
import { currentMonthMonterrey } from "../_shared/dateMty.ts";
import {
  createRequestDiagnostics,
  type EdgeDiagnostics,
} from "../_shared/edgeDiagnostics.ts";
import { jsonError, jsonResponse } from "../_shared/http.ts";
import { fromOrgTable, type OrgQueryClient } from "../_shared/orgContext.ts";
import { getAdminClient } from "../_shared/supabaseClients.ts";
import {
  generateForPolicies,
  type MaintenanceClientLike,
  type MaintenancePolicyRow,
} from "./logic.ts";
import { resolveMaintenanceScope } from "./scope.ts";

type AdminClient = ReturnType<typeof getAdminClient>;

type AuthorizedMaintenance<
  TClient extends OrgQueryClient,
> =
  | { ok: false; response: Response }
  | {
    ok: true;
    supabase: TClient;
    scopeOrganizationId: string | null;
    userId?: string;
    role: string;
  };

export interface RecurringMaintenanceDeps<
  TClient extends OrgQueryClient = AdminClient,
> {
  authenticateCron?: typeof authenticateCronRequest;
  requireServiceOrRole?: (
    req: Request,
    roles: string[],
  ) => Promise<
    | { ok: true; userId: string; role: string | null; adminClient: TClient }
    | { ok: false; response: Response }
  >;
  createAdminClient?: () => TClient;
  resolveScope?: typeof resolveMaintenanceScope;
  generateForPolicies?: typeof generateForPolicies;
  currentMonth?: () => string;
  diagnostics?: EdgeDiagnostics;
}

async function authorizeMaintenanceRun<
  TClient extends OrgQueryClient,
>(
  req: Request,
  deps: RecurringMaintenanceDeps<TClient>,
): Promise<AuthorizedMaintenance<TClient>> {
  const cronFn = deps.authenticateCron ?? authenticateCronRequest;
  const roleFn = deps.requireServiceOrRole ??
    (requireServiceOrRole as NonNullable<
      RecurringMaintenanceDeps<TClient>["requireServiceOrRole"]
    >);
  const scopeFn = deps.resolveScope ?? resolveMaintenanceScope;
  const getAdmin = deps.createAdminClient ??
    (getAdminClient as unknown as () => TClient);

  const cronAuth = await cronFn(req);
  let supabase: TClient;
  let scope: Awaited<ReturnType<typeof resolveMaintenanceScope>>;
  let userId: string | undefined;
  let role = "service_role";

  if (cronAuth.ok) {
    supabase = getAdmin();
    scope = await scopeFn({
      isCron: true,
      role: "service_role",
      userId: "",
      admin: supabase,
    });
  } else {
    const auth = await roleFn(req, ["admin", "administrativo"]);
    if (!auth.ok) return { ok: false, response: auth.response };
    supabase = auth.adminClient;
    userId = auth.userId;
    role = auth.role ?? "service_role";
    scope = await scopeFn({
      isCron: false,
      role,
      userId: auth.userId,
      admin: supabase,
    });
  }

  if (!scope.ok) {
    return { ok: false, response: jsonError(req, scope.status, scope.message) };
  }
  return {
    ok: true,
    supabase,
    scopeOrganizationId: scope.organizationId,
    userId,
    role,
  };
}

function formatOmittedDetails(omitted: MaintenancePolicyRow[]): string[] {
  return omitted.map(
    (p) =>
      `⊘ ${
        p.forklifts?.name ?? p.forklift_id
      } — omitida: unidad no rentada (estado: ${
        p.forklifts?.status ?? "desconocido"
      })`,
  );
}

function groupPoliciesByOrg(
  candidates: MaintenancePolicyRow[],
): Map<string, MaintenancePolicyRow[]> {
  const byOrg = new Map<string, MaintenancePolicyRow[]>();
  for (const candidate of candidates) {
    const orgKey = candidate.organization_id ?? "__unknown__";
    const list = byOrg.get(orgKey) ?? [];
    list.push(candidate);
    byOrg.set(orgKey, list);
  }
  return byOrg;
}

export async function handleRecurringMaintenance<
  TClient extends OrgQueryClient = AdminClient,
>(
  req: Request,
  deps: RecurringMaintenanceDeps<TClient> = {},
): Promise<Response> {
  const corsResponse = handleCors(req);
  if (corsResponse) return corsResponse;
  const diag = createRequestDiagnostics(deps.diagnostics);

  try {
    const authRes = await authorizeMaintenanceRun(req, deps);
    if (!authRes.ok) return authRes.response;
    const { supabase, scopeOrganizationId, userId, role } = authRes;
    diag.authenticated({
      userId,
      organizationId: scopeOrganizationId ?? undefined,
      role,
    });

    const currentMonth = (deps.currentMonth ?? currentMonthMonterrey)();
    let policiesQuery = fromOrgTable<MaintenancePolicyRow[]>(
      supabase,
      "maintenance_policies",
    )
      .select(
        "id, organization_id, forklift_id, service_type, description, provider_name, monthly_cost, last_generated_month, forklifts!inner(id, status, name, organization_id)",
      )
      .eq("is_active", true);
    if (scopeOrganizationId !== null) {
      policiesQuery = policiesQuery.eq("organization_id", scopeOrganizationId);
    }
    const { data: policies, error: pErr } = await policiesQuery;
    if (pErr) throw pErr;

    const allRows = (policies ?? []) as MaintenancePolicyRow[];
    const pendingPolicies = allRows.filter(
      (p) => !p.last_generated_month || p.last_generated_month < currentMonth,
    );
    const omittedByStatus = pendingPolicies.filter(
      (p) => p.forklifts?.status !== "rented",
    );
    const candidates = pendingPolicies.filter(
      (p) => p.forklifts?.status === "rented",
    );
    const skipped = allRows.length - pendingPolicies.length;
    const details = formatOmittedDetails(omittedByStatus);

    const runPolicies = deps.generateForPolicies ?? generateForPolicies;
    let generated = 0;
    let runSkipped = 0;
    let pendingRemaining = 0;
    let failedPolicies = 0;

    for (const [orgKey, orgCandidates] of groupPoliciesByOrg(candidates)) {
      const orgId = orgKey === "__unknown__" ? undefined : orgKey;
      const run = await diag.withJob(
        { organizationId: orgId, role },
        () =>
          runPolicies(
            supabase as unknown as MaintenanceClientLike,
            orgCandidates,
            currentMonth,
            scopeOrganizationId,
            (err, stage) => diag.capture(err, 500, stage),
          ),
      );
      generated += run.generated;
      runSkipped += run.skipped;
      pendingRemaining += run.pendingRemaining;
      failedPolicies += run.failedPolicies;
      details.push(...run.details);
    }

    return jsonResponse(req, {
      generated,
      skipped: skipped + runSkipped,
      omitted_by_status: omittedByStatus.length,
      pending_remaining: pendingRemaining,
      failed_policies: failedPolicies,
      month: currentMonth,
      details,
    });
  } catch (err) {
    diag.capture(err, 500, "generate_recurring_maintenance_unhandled");
    console.error("[generate-recurring-maintenance]", err);
    return jsonError(req, 500, "Error interno del servidor");
  }
}
