import type { EdgeDiagnostics } from "../../edgeDiagnostics.ts";
import { readPacCancellationState } from "../cancellationResult.ts";
import type { FacturapiClient } from "../client.ts";
import { listStoredFacturapiWebhookScopes } from "../webhookBindings.ts";
import type { ReconciliationResult } from "./processorTypes.ts";
import { object, providerId, type WebhookScope } from "./bindings.ts";
import {
  type Admin,
  applyCancelState,
  documents,
  type EnvReader,
  getWebhookClient,
  hasOtherMode,
  type InvoiceType,
  retrieveCurrentDocument,
} from "./document.ts";

const FALLBACK_INTERVAL_MS = 5 * 60_000;
const FALLBACK_BATCH_SIZE = 2;

async function selectCancellationBatch(
  admin: Admin,
  type: InvoiceType,
  scope: WebhookScope,
  window: number,
): Promise<unknown[] | null> {
  const target = documents[type];
  const selection = () =>
    admin.from(target.table)
      .select(target.columns, { count: "exact" })
      .eq("organization_id", scope.organizationId)
      .eq(target.cancellation, "pending").or(
        target.mode + ".eq." + scope.mode + "," + target.mode + ".is.null",
      )
      .not(target.reference, "is", null)
      .order("id", { ascending: true });

  const count = await selection().limit(1);
  if (count.error) return null;
  const size = count.count ?? 0;
  if (!size) return [];
  const start = (window % Math.ceil(size / FALLBACK_BATCH_SIZE)) *
    FALLBACK_BATCH_SIZE;
  const { data, error } = await selection()
    .range(start, start + FALLBACK_BATCH_SIZE - 1);
  return error ? null : data ?? [];
}

type CancellationDiag = Pick<EdgeDiagnostics, "capture" | "withJob">;

async function refreshCancellationCandidate(
  admin: Admin,
  type: InvoiceType,
  scope: WebhookScope,
  raw: unknown,
  getClient: () => Promise<FacturapiClient>,
  diag?: CancellationDiag,
): Promise<ReconciliationResult | null> {
  const target = documents[type];
  const row = object(raw);
  const reference = row?.[target.reference];
  if (!row || !providerId(reference) || hasOtherMode(row, target, scope)) {
    return null;
  }
  const resultScope = {
    invoice_id: String(row.id),
    organization_id: scope.organizationId,
  };
  try {
    const client = await getClient();
    const current = await retrieveCurrentDocument(
      client,
      type,
      row,
      reference,
      scope,
    );
    const state = readPacCancellationState(current);
    if (
      !state ||
      await applyCancelState(admin, target, row, current, state) !== "processed"
    ) {
      return null;
    }
    return { ...resultScope, status: "cancel_status_reconciled" };
  } catch (err) {
    diag?.capture(err, 500, "reconcile_cancellation_fallback");
    return { ...resultScope, status: "cancel_lookup_deferred" };
  }
}

async function refreshCancellationScope(
  admin: Admin,
  scope: WebhookScope,
  window: number,
  outOfBudget: () => boolean,
  getClient: () => Promise<FacturapiClient>,
  diag?: CancellationDiag,
) {
  const results: ReconciliationResult[] = [];
  if (outOfBudget()) return results;
  const batches = await Promise.all(
    (["I", "E", "P"] as const).map((type) =>
      selectCancellationBatch(admin, type, scope, window)
    ),
  );
  for (const [idx, type] of (["I", "E", "P"] as const).entries()) {
    if (outOfBudget()) return results;
    const batch = batches[idx];
    if (!batch) {
      diag?.capture(
        new Error("Cancellation fallback selection error"),
        500,
        "reconcile_cancellation_fallback",
      );
      results.push({
        invoice_id: "unknown",
        organization_id: scope.organizationId,
        status: "cancel_selection_error",
      });
      continue;
    }
    for (const row of batch) {
      if (outOfBudget()) return results;
      const outcome = await refreshCancellationCandidate(
        admin,
        type,
        scope,
        row,
        getClient,
        diag,
      );
      if (outcome) results.push(outcome);
    }
  }
  return results;
}

// A signed webhook is the fast path. This fallback only reads the provider.
export async function refreshPendingFacturapiCancellations(
  admin: Admin,
  env: EnvReader,
  boundScopes: readonly WebhookScope[],
  outOfBudget: () => boolean,
  loadClient = getWebhookClient,
  diag?: CancellationDiag,
): Promise<ReconciliationResult[]> {
  const results: ReconciliationResult[] = [];
  if (!boundScopes.length) return results;
  const window = Math.floor(Date.now() / FALLBACK_INTERVAL_MS);
  const scopes = [...boundScopes].sort((a, b) =>
    (a.organizationId + a.mode).localeCompare(b.organizationId + b.mode)
  );
  const first = window % scopes.length;
  for (const scope of [...scopes.slice(first), ...scopes.slice(0, first)]) {
    if (
      env("FACTURAPI_WEBHOOK_TEST_ONLY") === "true" && scope.mode === "live"
    ) continue;
    let client: FacturapiClient | undefined;
    const getClient = async () =>
      client ??= await loadClient(admin, env, scope);
    const runScope = () =>
      refreshCancellationScope(
        admin,
        scope,
        window,
        outOfBudget,
        getClient,
        diag,
      );
    const scopedResults = diag?.withJob
      ? await diag.withJob(
        { organizationId: scope.organizationId, role: "service_role" },
        runScope,
      )
      : await runScope();
    results.push(...scopedResults);
    if (outOfBudget()) return results;
  }
  return results;
}

export async function runCancellationFallback(
  admin: Admin,
  environment: EnvReader,
  organizationId: string | null,
  runEndsAt: number,
  diag?: CancellationDiag,
): Promise<{ results: ReconciliationResult[]; truncated: boolean }> {
  const idle = { results: [], truncated: false };
  const fallbackDeadline = Math.min(Date.now() + 6_000, runEndsAt - 8_000);
  const outOfBudget = () => Date.now() >= fallbackDeadline;
  if (outOfBudget()) return idle;
  try {
    const scopes = await listStoredFacturapiWebhookScopes(
      admin,
      organizationId,
    );
    const results = await refreshPendingFacturapiCancellations(
      admin,
      environment,
      scopes,
      outOfBudget,
      getWebhookClient,
      diag,
    );
    return { results, truncated: Date.now() > runEndsAt };
  } catch (err) {
    // Optional during rollout: a missing registry must never block timbrados.
    diag?.capture(err, 500, "reconcile_cancellation_fallback");
    console.warn("[reconcile-stamping] cancellation fallback unavailable");
    return idle;
  }
}
