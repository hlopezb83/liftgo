import { addDays, parseISO, startOfDay } from "date-fns";
import { isFxMissing as isFxMissingCanonical } from "@/lib/fx/isFxMissing";
import { sumMoney, toMxn } from "@/lib/money";
import { nowMty } from "@/lib/utils";

export interface InvoiceMxnLike {
  balance?: number | null;
  balance_mxn?: number | null;
  moneda?: string | null;
  tipo_cambio?: number | null;
  /** H-2: documento en divisa sin tipo de cambio capturado. */
  fx_missing?: boolean | null;
  total: number;
}

export interface ForecastInvoiceLike extends InvoiceMxnLike {
  due_date: string | null;
}

export interface CollectionForecastSummary {
  overdueTotal: number;
  expected7: number;
  expected30: number;
  overdueCount: number;
  fxMissingCount: number;
  upcoming7Count: number;
}

/**
 * v7.226.1 · extraído de CollectionForecast para no romper Fast Refresh
 * (el archivo del componente sólo debe exportar componentes).
 *
 * Devuelve el saldo en MXN. Prioriza `balance_mxn` (calculado en la vista
 * `v_invoices_with_balance`). Si no está, convierte `balance` con
 * `tipo_cambio` y cae al `total` como último recurso. BL-1.1 R5: evita
 * sumar USD como si fueran MXN.
 *
 * H-2: si el documento está en divisa y no tiene tipo de cambio, devuelve 0
 * (se excluye del agregado) en vez de sumar la cifra cruda 1:1.
 */
export function amountInMxn(inv: InvoiceMxnLike): number {
  if (isInvoiceFxMissing(inv)) return 0;
  if (inv.balance_mxn != null) return Number(inv.balance_mxn);
  const base = inv.balance != null ? Number(inv.balance) : Number(inv.total);
  return toMxn(base, inv.moneda ?? null, inv.tipo_cambio ?? null);
}

/**
 * H-2 / R9-10: true cuando el documento está en divisa sin tipo de cambio
 * usable. La regla vive en el helper canónico de cash-flow (`isFxMissing`);
 * aquí sólo se respeta además la bandera `fx_missing` que ya calcula la vista
 * de base de datos.
 */
export function isInvoiceFxMissing(inv: InvoiceMxnLike): boolean {
  if (inv.fx_missing === true) return true;
  return isFxMissingCanonical(inv.moneda, inv.tipo_cambio);
}

/** H-2: cuántos documentos quedaron fuera del agregado por falta de TC. */
export function countFxMissing(invoices: ReadonlyArray<InvoiceMxnLike>): number {
  return invoices.reduce((n, inv) => (isInvoiceFxMissing(inv) ? n + 1 : n), 0);
}

function isDueWithinWindow(inv: ForecastInvoiceLike, windowStart: Date, windowEnd: Date): boolean {
  if (!inv.due_date) return false;
  const due = parseISO(inv.due_date);
  return due >= windowStart && due <= windowEnd;
}

/**
 * Computes expected 7-day and 30-day collection totals using exact money
 * summation and calendar-day start comparisons (FIX-FE-07).
 */
export function computeCollectionForecast(
  overdueInvoices: ReadonlyArray<InvoiceMxnLike>,
  upcomingInvoices: ReadonlyArray<ForecastInvoiceLike> = [],
  today: Date = nowMty(),
): CollectionForecastSummary {
  const todayStart = startOfDay(today);
  const in7 = addDays(today, 7);
  const in30 = addDays(today, 30);

  const overdueTotal = sumMoney(overdueInvoices.map(amountInMxn));
  const upcomingWithin7 = upcomingInvoices.filter((inv) => isDueWithinWindow(inv, todayStart, in7));
  const upcomingWithin30 = upcomingInvoices.filter((inv) => isDueWithinWindow(inv, todayStart, in30));

  const within7 = sumMoney(upcomingWithin7.map(amountInMxn));
  const within30 = sumMoney(upcomingWithin30.map(amountInMxn));

  return {
    overdueTotal,
    expected7: sumMoney([overdueTotal, within7]),
    expected30: sumMoney([overdueTotal, within30]),
    overdueCount: overdueInvoices.length,
    fxMissingCount: countFxMissing(overdueInvoices) + countFxMissing(upcomingInvoices),
    upcoming7Count: upcomingWithin7.length,
  };
}

