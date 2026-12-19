import { toIsoDate } from "./periods.ts";
import { loadRecurringPlanningData } from "./planningData.ts";
import {
  createRecurringPerformance,
  type RecurringPerformance,
} from "./performance.ts";
import { planRecurringInvoices } from "./planner.ts";
import type { PlanItem, RecurringPlan } from "./planTypes.ts";
import { requireServiceOrRole } from "../_shared/auth.ts";
import { handleCors } from "../_shared/cors.ts";
import { authenticateCronRequest } from "../_shared/cronAuth.ts";
import {
  createRequestDiagnostics,
  type EdgeDiagnostics,
} from "../_shared/edgeDiagnostics.ts";
import { jsonError, jsonResponse } from "../_shared/http.ts";
import { getAdminClient } from "../_shared/supabaseClients.ts";
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.118.0";
import type { FuturePeriodOptions } from "./futurePeriods.ts";
import { groupPlanItems } from "./grouping.ts";
import { selectTargetItems } from "./selection.ts";
import {
  executePlanGroup,
  type GroupExecutionRecord,
  type GroupRateWarning,
} from "./executeGroup.ts";
import {
  errorMessage,
  nowInMonterrey,
  parseAndValidateRecurringRequest,
  resolveRecurringAuth,
  validateFutureSelections,
} from "./requestSchema.ts";

export type { PlanItem } from "./planTypes.ts";

export async function buildPlan(
  supabase: SupabaseClient,
  organizationId?: string | null,
  planningDate?: Date,
  futureOptions: FuturePeriodOptions = {},
  metrics?: RecurringPerformance,
): Promise<RecurringPlan> {
  const effectiveNow = planningDate ?? nowInMonterrey();
  const contexts = await loadRecurringPlanningData(
    supabase,
    organizationId,
    metrics,
    toIsoDate(effectiveNow),
  );
  const plan = () =>
    planRecurringInvoices(contexts, effectiveNow, futureOptions);
  return metrics ? metrics.measure("plan", plan) : plan();
}

function trackEarliestFailure(
  blockedBefore: Map<string, string>,
  items: PlanItem[],
) {
  for (const item of items) {
    const earliest = blockedBefore.get(item.bookingId);
    if (!earliest || item.startStr < earliest) {
      blockedBefore.set(item.bookingId, item.startStr);
    }
  }
}

export async function executePlan(
  supabase: SupabaseClient,
  items: PlanItem[],
  allowStaleRate = false,
  diag?: ReturnType<typeof createRequestDiagnostics>,
  role?: string,
) {
  const created: GroupExecutionRecord[] = [];
  const alreadyExisting: GroupExecutionRecord[] = [];
  const failed: Array<{ bookingIds: string[]; error: string }> = [];
  const skippedStaleRate: GroupRateWarning[] = [];
  const rateWarnings: GroupRateWarning[] = [];

  const blockedBefore = new Map<string, string>();
  let runnableItems = items;
  if (!allowStaleRate) {
    const stale = items.filter((i) => i.rateWarning);
    trackEarliestFailure(blockedBefore, stale);
    for (const i of stale) {
      skippedStaleRate.push({
        bookingIds: [i.bookingId],
        periodStart: i.startStr,
        periodEnd: i.endStr,
      });
    }
    runnableItems = items.filter((i) => !i.rateWarning);
  }

  const groups = groupPlanItems(runnableItems);
  const sortedGroups = [...groups.values()].sort((a, b) =>
    a[0].startStr.localeCompare(b[0].startStr)
  );

  for (const group of sortedGroups) {
    const bookingIds = group.map((i) => i.bookingId);
    const runGroup = async () => {
      try {
        const outcome = await executePlanGroup(supabase, group, blockedBefore);
        if (outcome.rateWarning) rateWarnings.push(outcome.rateWarning);
        if (outcome.alreadyExisted) alreadyExisting.push(outcome.record);
        else created.push(outcome.record);
      } catch (err) {
        diag?.capture(err, 500, "recurring_invoice_group_failed");
        const message = errorMessage(err);
        console.error("[generate-recurring-invoices] period failed", {
          bookingIds,
          message,
        });
        failed.push({ bookingIds, error: message });
        trackEarliestFailure(blockedBefore, group);
      }
    };
    const identity = { organizationId: group[0].organizationId, role };
    await (diag ? diag.withJob(identity, runGroup) : runGroup());
  }

  return { created, alreadyExisting, failed, rateWarnings, skippedStaleRate };
}

export type HandlerDependencies = {
  authenticateCronRequest?: typeof authenticateCronRequest;
  requireServiceOrRole?: typeof requireServiceOrRole;
  getAdminClient?: typeof getAdminClient;
  planningDate?: Date;
  performance?: RecurringPerformance;
  diagnostics?: EdgeDiagnostics;
};

function attachPerformance(
  response: Response,
  metrics: RecurringPerformance,
  outcome: "ok" | "error",
) {
  const { serverTiming, traceId } = metrics.finish(outcome);
  response.headers.set("Server-Timing", serverTiming);
  response.headers.set("X-Recurring-Trace", traceId);
  response.headers.set(
    "Access-Control-Expose-Headers",
    "Server-Timing, X-Recurring-Trace",
  );
  return response;
}

async function buildPreviewResponse(
  req: Request,
  lines: Awaited<ReturnType<typeof buildPlan>>["lines"],
  truncated: boolean,
  pendingCount: number,
  instrumentPreview: boolean,
  metrics: RecurringPerformance,
): Promise<Response> {
  const eligibleLines = lines.filter((l) => l.eligible);
  const response = () =>
    Promise.resolve(jsonResponse(req, {
      success: true,
      period: eligibleLines[0]?.periodStart?.slice(0, 7) ?? null,
      lines,
      truncated,
      pending_count: pendingCount,
    }));
  if (!instrumentPreview) return response();
  metrics.count("preview_lines", lines.length);
  metrics.count("eligible_lines", eligibleLines.length);
  metrics.count("pending_periods", pendingCount);
  return attachPerformance(
    await metrics.measure("serialize", response),
    metrics,
    "ok",
  );
}

async function executeSelectedGeneration(input: {
  req: Request;
  supabase: SupabaseClient;
  scopeOrganizationId: string | null;
  body: Parameters<typeof validateFutureSelections>[1];
  allItems: PlanItem[];
  lines: Awaited<ReturnType<typeof buildPlan>>["lines"];
  truncated: boolean;
  pendingCount: number;
  diag: ReturnType<typeof createRequestDiagnostics>;
  role?: string;
}): Promise<Response> {
  const { req, supabase, scopeOrganizationId, body, allItems, lines } = input;
  const targetItems = selectTargetItems(allItems, body);
  if (targetItems === null) {
    const err = {
      success: false,
      error: "Se requiere una selección explícita",
    };
    return jsonResponse(req, err, { status: 400 });
  }
  const futureErr = validateFutureSelections(req, body, targetItems, lines);
  if (futureErr) return futureErr;

  const allowStaleRate = !!scopeOrganizationId && body.allowStaleRate === true;
  const { created, alreadyExisting, failed, rateWarnings, skippedStaleRate } =
    await executePlan(
      supabase,
      targetItems,
      allowStaleRate,
      input.diag,
      input.role,
    );

  return jsonResponse(req, {
    success: true,
    invoicesCreated: created.length,
    bookingsBilled: created.reduce((acc, c) => acc + c.bookingIds.length, 0),
    created,
    alreadyExisting,
    failed,
    rateWarnings,
    skippedStaleRate,
    truncated: input.truncated,
    pending_count: input.pendingCount,
  });
}

/** Importable HTTP boundary; only index.ts registers the Edge listener. */
export async function handleRequest(
  req: Request,
  dependencies: HandlerDependencies = {},
): Promise<Response> {
  const corsRes = handleCors(req);
  if (corsRes) return corsRes;
  const metrics = dependencies.performance ?? createRecurringPerformance();
  const diag = createRequestDiagnostics(dependencies.diagnostics);
  let instrumentPreview = false;

  try {
    const authRes = await resolveRecurringAuth(
      req,
      dependencies,
      authenticateCronRequest,
      getAdminClient,
      metrics,
      diag,
    );
    if (!authRes.ok) return authRes.response;
    const { isCron, supabase, scopeOrganizationId, role } = authRes;

    const parsed = await parseAndValidateRecurringRequest(
      req,
      dependencies.planningDate,
      scopeOrganizationId,
    );
    if (!parsed.ok) return parsed.response;
    const { body } = parsed;

    if (isCron && !body.preview) {
      return jsonResponse(req, {
        success: true,
        skipped: "automatic_generation_disabled",
        invoicesCreated: 0,
        bookingsBilled: 0,
        created: [],
        alreadyExisting: [],
        failed: [],
        rateWarnings: [],
        skippedStaleRate: [],
      });
    }

    instrumentPreview = body.preview === true && !!scopeOrganizationId;
    const { lines, items: allItems, truncated, pendingCount } = await buildPlan(
      supabase,
      scopeOrganizationId,
      dependencies.planningDate,
      body,
      instrumentPreview ? metrics : undefined,
    );

    if (body.preview) {
      return await buildPreviewResponse(
        req,
        lines,
        truncated,
        pendingCount,
        instrumentPreview,
        metrics,
      );
    }

    return await executeSelectedGeneration({
      req,
      supabase,
      scopeOrganizationId,
      body,
      allItems,
      lines,
      truncated,
      pendingCount,
      diag,
      role,
    });
  } catch (err) {
    diag.capture(err, 500, "generate_recurring_invoices_unhandled");
    console.error("[generate-recurring-invoices]", err);
    const response = jsonError(req, 500, "Internal server error");
    return instrumentPreview
      ? attachPerformance(response, metrics, "error")
      : response;
  }
}
