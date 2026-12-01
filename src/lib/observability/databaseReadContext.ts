const trackedReads = new Set([
  "get_accounts_payable_summary",
  "get_supplier_bills_page",
  "get_sidebar_badge_counts",
  "company_settings",
  "suppliers",
  "get_organization_display_name",
  "count_releasable_payment_locks",
]);

type SessionState = "checking" | "session_present" | "no_session" | "check_failed";

interface DatabaseReadContext {
  operation: string;
  status: number | undefined;
  sessionState: SessionState;
}

let sessionState: SessionState = "checking";
const failedReads = new WeakMap<object, DatabaseReadContext>();

export function setDatabaseReadSessionState(state: SessionState): void {
  sessionState = state;
}

export function isTrackedDatabaseRead(operation: string): boolean {
  return trackedReads.has(operation);
}

export async function observeDatabaseRead<T extends { error: unknown; status?: number }>(
  operation: string,
  request: PromiseLike<T>,
): Promise<T> {
  const stateAtStart = sessionState;
  const response = await request;
  const { error, status } = response;
  if (error && typeof error === "object" && isTrackedDatabaseRead(operation)) {
    // Keep transport metadata separate from the error used by auth and UI.
    failedReads.set(error, {
      operation,
      status: typeof status === "number" && Number.isInteger(status) && status >= 400 && status <= 599
        ? status
        : undefined,
      sessionState: stateAtStart,
    });
  }
  return response;
}

export function getDatabaseReadContext(error: unknown): DatabaseReadContext | undefined {
  if (error && typeof error === "object") return failedReads.get(error);
}
