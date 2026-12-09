import type { RecurringPerformance } from "./performance.ts";
import type { BookingSource, PlanningContext } from "./planTypes.ts";

export const PLANNING_BATCH_SIZE = 100;
const PAGE_SIZE = 500;
// Bound read cardinality; variable payload sizes still affect memory and time.
export const MAX_PLANNING_ROWS = 50_000;
export const MAX_PLANNING_PAGES = 1_000;

export type ReadBudget = { rows: number; pages: number };
export type ReadPhase =
  | "bookings"
  | "fiscal"
  | "history_linked"
  | "history_direct";

type PageResult = { data: unknown; error: unknown; count?: number | null };
export type PageQuery = {
  range: (from: number, to: number) => PromiseLike<PageResult>;
};

export interface PlanningReadScope {
  org: string;
  group: BookingSource[];
  contexts: Map<string, PlanningContext>;
  budget: ReadBudget;
  metrics?: RecurringPerformance;
}

export function batches<T>(items: T[]): T[][] {
  const result: T[][] = [];
  for (let i = 0; i < items.length; i += PLANNING_BATCH_SIZE) {
    result.push(items.slice(i, i + PLANNING_BATCH_SIZE));
  }
  return result;
}

export function unique(values: Array<string | null>): string[] {
  return [...new Set(values.filter((value): value is string => !!value))];
}

function validatePageRows<T>(
  pageRows: T[],
  key: (row: T) => string[],
  previousLast: T | undefined,
): T | undefined {
  let last = previousLast;
  for (const row of pageRows) {
    const current = key(row);
    const previous = last === undefined ? undefined : key(last);
    if (
      current.some((part) => typeof part !== "string" || !part) ||
      (previous && current.every((part, index) => part === previous[index]))
    ) {
      throw new Error(
        "Identidad repetida o inválida durante la lectura de facturación",
      );
    }
    if (previous) {
      const difference = current.findIndex((part, index) =>
        part !== previous[index]
      );
      if (current[difference] < previous[difference]) {
        throw new Error(
          "Orden inconsistente durante la lectura de facturación",
        );
      }
    }
    last = row;
  }
  return last;
}

function validatePageHeader(
  data: unknown,
  count: number | null | undefined,
  expected: number | undefined,
  loadedLength: number,
  budget: ReadBudget,
): { pageRows: unknown[]; nextExpected: number } {
  if (
    !Array.isArray(data) || typeof count !== "number" ||
    !Number.isSafeInteger(count) || count < 0
  ) {
    throw new Error(
      "No se pudo verificar la lectura completa de facturación",
    );
  }
  if (expected !== undefined && count !== expected - loadedLength) {
    throw new Error(
      "El historial cambió durante la lectura; vuelve a calcular la vista previa",
    );
  }
  const nextExpected = expected ?? count;
  if (budget.rows + count > MAX_PLANNING_ROWS) {
    throw new Error(
      "La vista previa supera el límite de lectura seguro; reduce el alcance",
    );
  }
  if (data.length > count || (!data.length && count > 0)) {
    throw new Error("La lectura de facturación está incompleta");
  }
  return { pageRows: data, nextExpected };
}

/** Keyset pages avoid offset skips; remaining counts detect cardinality drift. */
export async function readAll<T>(
  query: (last?: T) => PageQuery,
  budget: ReadBudget,
  key: (row: T) => string[],
  phase: ReadPhase,
  metrics?: RecurringPerformance,
): Promise<T[]> {
  const rows: T[] = [];
  let expected: number | undefined;
  let last: T | undefined;
  do {
    if (++budget.pages > MAX_PLANNING_PAGES) {
      throw new Error(
        "La vista previa supera el límite de lectura seguro; reduce el alcance",
      );
    }
    metrics?.count("read_pages", 1);
    const read = () => query(last).range(0, PAGE_SIZE - 1);
    const { data, error, count } = metrics
      ? await metrics.measure(phase, read)
      : await read();
    if (error) throw error;
    const verified = validatePageHeader(
      data,
      count,
      expected,
      rows.length,
      budget,
    );
    expected = verified.nextExpected;
    const pageRows = verified.pageRows as T[];
    validatePageRows(pageRows, key, last);
    rows.push(...pageRows);
    budget.rows += pageRows.length;
    metrics?.count(`${phase}_rows`, pageRows.length);
    last = rows.at(-1);
  } while (rows.length < expected);
  return rows;
}
