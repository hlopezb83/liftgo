type BankReconciliationStatusFilter =
  | "all"
  | "unmatched"
  | "suggested"
  | "matched"
  | "ignored";

const BANK_STATUS_VALUES = new Set<BankReconciliationStatusFilter>([
  "all",
  "unmatched",
  "suggested",
  "matched",
  "ignored",
]);

function parsePositiveInt(value: unknown, fallback = 1): number {
  if (typeof value === "number") {
    return Number.isSafeInteger(value) && value >= 1 ? value : fallback;
  }
  if (typeof value === "string" && /^\d+$/.test(value.trim())) {
    const parsed = Number(value.trim());
    return Number.isSafeInteger(parsed) && parsed >= 1 ? parsed : fallback;
  }
  return fallback;
}

function parseBooleanParam(value: unknown, fallback: boolean): boolean {
  if (typeof value === "boolean") return value;
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    if (normalized === "true" || normalized === "1") return true;
    if (normalized === "false" || normalized === "0") return false;
  }
  return fallback;
}

export function buildUpdatedSearchHref(
  current: Record<string, unknown>,
  updates: Record<string, string | undefined>,
): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(current)) {
    if (value !== undefined && value !== null && value !== "") {
      params.set(key, String(value));
    }
  }
  for (const [key, value] of Object.entries(updates)) {
    if (value === undefined || value === "") params.delete(key);
    else params.set(key, value);
  }
  const qs = params.toString();
  return qs ? `?${qs}` : ".";
}

export interface BankReconciliationSearch {
  account?: string;
  status: BankReconciliationStatusFilter;
  search: string;
  page: number;
}

export function parseBankReconciliationSearch(
  raw: Record<string, unknown>,
): BankReconciliationSearch {
  const account =
    typeof raw.account === "string" && raw.account.trim()
      ? raw.account.trim()
      : undefined;
  const rawStatus =
    typeof raw.status === "string"
      ? (raw.status as BankReconciliationStatusFilter)
      : "unmatched";
  const status = BANK_STATUS_VALUES.has(rawStatus) ? rawStatus : "unmatched";
  const search = typeof raw.search === "string" ? raw.search : "";
  const page = parsePositiveInt(raw.page, 1);
  return { account, status, search, page };
}

export function validateBankReconciliationSearch(
  raw: Record<string, unknown>,
): Partial<BankReconciliationSearch> {
  const parsed = parseBankReconciliationSearch(raw);
  return {
    ...(parsed.account ? { account: parsed.account } : {}),
    ...(parsed.status !== "unmatched" ? { status: parsed.status } : {}),
    ...(parsed.search ? { search: parsed.search } : {}),
    ...(parsed.page > 1 ? { page: parsed.page } : {}),
  };
}

export interface SatValidationSearch {
  page: number;
  onlyPending: boolean;
}

export function parseSatValidationSearch(
  raw: Record<string, unknown>,
): SatValidationSearch {
  return {
    page: parsePositiveInt(raw.page, 1),
    onlyPending: parseBooleanParam(raw.onlyPending, true),
  };
}

export function validateSatValidationSearch(
  raw: Record<string, unknown>,
): Partial<SatValidationSearch> {
  const parsed = parseSatValidationSearch(raw);
  return {
    ...(parsed.page > 1 ? { page: parsed.page } : {}),
    ...(!parsed.onlyPending ? { onlyPending: false } : {}),
  };
}

export interface PortalStatementSearch {
  page: number;
  onlyBalance: boolean;
}

export function parsePortalStatementSearch(
  raw: Record<string, unknown>,
): PortalStatementSearch {
  return {
    page: parsePositiveInt(raw.page, 1),
    onlyBalance: parseBooleanParam(raw.onlyBalance, false),
  };
}

export function validatePortalStatementSearch(
  raw: Record<string, unknown>,
): Partial<PortalStatementSearch> {
  const parsed = parsePortalStatementSearch(raw);
  return {
    ...(parsed.page > 1 ? { page: parsed.page } : {}),
    ...(parsed.onlyBalance ? { onlyBalance: true } : {}),
  };
}
