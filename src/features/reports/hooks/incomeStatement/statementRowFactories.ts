import { sumMoney } from "@/lib/money";
import { DEPRECIATION_ROUNDING_LABEL, depreciationRoundingAdjustment } from "./depreciationPresentation";
import { formatStatementAmount } from "./statementAmountPresentation";
import {
  type ExpenseCategory,
  type MonthData, type StatementRow, type YearTotals, type ComparisonRow,
  EXPENSE_CATEGORY_LABELS, DIRECT_COST_CATEGORIES, OPERATING_EXPENSE_GROUPS,
} from "./types";

export interface RowTotals {
  revenue: number; revenueRentalBooked: number; revenueRentalUnbooked: number; revenueSales: number;
  revenueOtherServices: number;
  revenueDamageRecovery: number;
  creditNotes: number;
  maintenanceCost: number; damageCost: number; depreciation: number;
  depreciationRented: number; depreciationIdle: number;
  cogsForkliftSales: number;
  expenses: MonthData["expenses"];
  grossProfit: number; grossMargin: number | null;
  totalExpenses: number;
  profitBeforeDepreciation: number; marginBeforeDepreciation: number | null;
  netProfit: number; margin: number | null;
}


const directCostRows = (filteredData: MonthData[], totals: RowTotals): StatementRow[] =>
  DIRECT_COST_CATEGORIES.map((c) => ({
    label: `(-) ${EXPENSE_CATEGORY_LABELS[c]}`,
    values: filteredData.map((r) => r.expenses[c]),
    total: totals.expenses[c],
    isCost: true,
  }));

const operatingExpenseGroupRows = (filteredData: MonthData[], totals: RowTotals): StatementRow[] => {
  const rows: StatementRow[] = [];
  for (const group of OPERATING_EXPENSE_GROUPS) {
    for (const c of group.categories) {
      rows.push({
        label: `  (-) ${EXPENSE_CATEGORY_LABELS[c]}`,
        values: filteredData.map((r) => r.expenses[c]),
        total: totals.expenses[c],
        isCost: true,
      });
    }
    const groupValues = filteredData.map((r) =>
      sumMoney(group.categories.map((c) => r.expenses[c])),
    );
    rows.push({
      label: `= Total ${group.label}`,
      values: groupValues,
      total: sumMoney(group.categories.map((c) => totals.expenses[c])),
      isSubtotal: true,
      isCost: true,
    });
  }
  return rows;
};


export function buildStatementRows(filteredData: MonthData[], totals: RowTotals): StatementRow[] {
  const roundingValues = filteredData.map(depreciationRoundingAdjustment);
  const roundingTotal = depreciationRoundingAdjustment(totals);
  const roundingRows: StatementRow[] = roundingTotal !== 0 || roundingValues.some((value) => value !== 0)
    ? [{ label: DEPRECIATION_ROUNDING_LABEL, values: roundingValues, total: roundingTotal, isCost: true }]
    : [];
  return [
    { label: "  Ingresos por Rentas (con reserva)", values: filteredData.map((r) => r.revenueRentalBooked), total: totals.revenueRentalBooked },
    { label: "  Ingresos por Rentas (sin reserva)", values: filteredData.map((r) => r.revenueRentalUnbooked), total: totals.revenueRentalUnbooked },
    { label: "  Ingresos por Ventas de Equipo", values: filteredData.map((r) => r.revenueSales), total: totals.revenueSales },
    { label: "  Otros Ingresos por Servicios", values: filteredData.map((r) => r.revenueOtherServices), total: totals.revenueOtherServices },
    { label: "  Recuperación de Daños", values: filteredData.map((r) => r.revenueDamageRecovery), total: totals.revenueDamageRecovery },
    { label: "(-) Notas de Crédito", values: filteredData.map((r) => r.creditNotes), total: totals.creditNotes, isCost: true },
    { label: "= Ingresos Netos", values: filteredData.map((r) => r.revenue), total: totals.revenue, isSubtotal: true },
    { label: "(-) Mantenimiento", values: filteredData.map((r) => r.maintenanceCost), total: totals.maintenanceCost, isCost: true },
    { label: "(-) Daños", values: filteredData.map((r) => r.damageCost), total: totals.damageCost, isCost: true },
    ...directCostRows(filteredData, totals),
    { label: "(-) Costo de Equipos Vendidos", values: filteredData.map((r) => r.cogsForkliftSales), total: totals.cogsForkliftSales, isCost: true },

    { label: "= Utilidad Bruta", values: filteredData.map((r) => r.grossProfit), total: totals.grossProfit, isSubtotal: true },
    { label: "Margen Bruto", values: filteredData.map((r) => r.grossMargin), total: totals.grossMargin, isPercent: true },
    ...operatingExpenseGroupRows(filteredData, totals),
    { label: "= Total Egresos", values: filteredData.map((r) => r.totalExpenses), total: totals.totalExpenses, isSubtotal: true, isCost: true },
    { label: "= Utilidad antes de Depreciación", values: filteredData.map((r) => r.profitBeforeDepreciation), total: totals.profitBeforeDepreciation, isSubtotal: true },
    { label: "Margen antes de Depreciación", values: filteredData.map((r) => r.marginBeforeDepreciation), total: totals.marginBeforeDepreciation, isPercent: true },
    { label: "(-) Depreciación (Equipos Rentados)", values: filteredData.map((r) => r.depreciationRented), total: totals.depreciationRented, isCost: true },
    { label: "(-) Depreciación (Flota Ociosa)", values: filteredData.map((r) => r.depreciationIdle), total: totals.depreciationIdle, isCost: true },
    ...roundingRows,
    { label: "= Depreciación total", values: filteredData.map((r) => r.depreciation), total: totals.depreciation, isCost: true, isSubtotal: true },
    { label: "= Utilidad Neta", values: filteredData.map((r) => r.netProfit), total: totals.netProfit, isSubtotal: true },
    { label: "Margen Neto", values: filteredData.map((r) => r.margin), total: totals.margin, isPercent: true },
  ];
}


export function buildBreakdownRows(
  filteredData: MonthData[],
  selector: (m: MonthData) => Record<string, number>,
  isCost = false,
) {
  const allNames = new Set<string>();
  filteredData.forEach((r) => Object.keys(selector(r)).forEach((n) => allNames.add(n)));
  return [...allNames].sort().map((name) => ({
    label: `      ${name}`,
    values: filteredData.map((r) => selector(r)[name] ?? 0),
    total: sumMoney(filteredData.map((r) => selector(r)[name] ?? 0)),
    isCost: isCost || undefined,
  }));
}

// PL-05: build per-supplier·description breakdown for a given expense category.
export function buildExpenseDetailBreakdown(
  filteredData: MonthData[],
  category: ExpenseCategory,
) {
  const keyOf = (l: { supplier: string; description: string }) =>
    `${l.supplier} · ${l.description || "Sin descripción"}`;
  const monthlyMaps: Record<string, number>[] = filteredData.map((m) => {
    const lines = m.expensesDetailByCategory?.[category] ?? [];
    return lines.reduce<Record<string, number>>((acc, l) => {
      const k = keyOf(l);
      acc[k] = (acc[k] ?? 0) + Number(l.amount ?? 0);
      return acc;
    }, {});
  });
  const allKeys = new Set<string>();
  monthlyMaps.forEach((m) => Object.keys(m).forEach((k) => allKeys.add(k)));
  return [...allKeys]
    .sort()
    .map((name) => ({
      label: `      ${name}`,
      values: monthlyMaps.map((m) => m[name] ?? 0),
      total: sumMoney(monthlyMaps.map((m) => m[name] ?? 0)),
      isCost: true,
    }));
}

const formatCsvValue = (value: number | null, isPercent?: boolean) =>
  value === null ? "No aplica" : isPercent ? `${value.toFixed(1)}%` : formatStatementAmount(value);

export function buildCsvRows(statementRows: StatementRow[], filteredData: MonthData[]): Record<string, string>[] {
  return statementRows.map((row) => {
    const obj: Record<string, string> = { Concepto: row.label };
    filteredData.forEach((d, i) => {
      obj[d.month] = formatCsvValue(row.values[i], row.isPercent);
    });
    obj["Total"] = formatCsvValue(row.total, row.isPercent);
    return obj;
  });
}

/**
 * G-A1: en modo "Comparativo" la pantalla muestra la tabla año vs año, pero el
 * CSV se armaba con `filteredData` (el detalle mensual de TODOS los años), así
 * que el archivo descargado no cuadraba con lo visible. Este builder exporta
 * exactamente las filas comparativas.
 */
export function buildComparisonCsvRows(
  comparisonRows: ComparisonRow[],
  years: string[],
): Record<string, string>[] {
  return comparisonRows.map((row) => {
    const obj: Record<string, string> = { Concepto: row.label };
    years.forEach((y, i) => {
      obj[y] = formatCsvValue(row.yearValues[i] === undefined ? 0 : row.yearValues[i], row.isPercent);
    });
    obj["Variación"] = row.isPercent && row.delta !== null ? `${row.delta.toFixed(1)} pp` : formatCsvValue(row.delta);
    obj["Variación %"] = row.deltaPct === null ? "—" : `${row.deltaPct.toFixed(1)}%`;
    return obj;
  });
}

interface ComparisonValueOptions {
  isCost?: boolean;
  isSubtotal?: boolean;
  isPercent?: boolean;
}

export function buildComparisonValues(
  yearTotals: YearTotals[],
  extractor: (yt: YearTotals) => number | null,
  opts?: ComparisonValueOptions,
) {
  const vals = yearTotals.map(extractor);
  const last = vals[vals.length - 1];
  const prev = vals[vals.length - 2];
  const delta = last == null || prev == null ? null : last - prev;
  const deltaPct = delta !== null && prev != null && prev !== 0 ? (delta / Math.abs(prev)) * 100 : null;
  return { yearValues: vals, delta, deltaPct, ...opts };
}

/** Reconcile displayed cents without hiding a material source/detail mismatch. */
export function buildDepreciationBreakdownRows(filteredData: MonthData[], total: number) {
  const rows = buildBreakdownRows(filteredData, (month) => month.depreciationByForklift, true);
  const cents = (value: number) => Math.round(Number(formatStatementAmount(value)) * 100);
  const differences = filteredData.map((month, index) =>
    (cents(month.depreciation) - rows.reduce((sum, row) => sum + cents(row.values[index]), 0)) / 100);
  const totalDifference = (cents(total) - rows.reduce((sum, row) => sum + cents(row.total), 0)) / 100;
  if (differences.some((value) => value !== 0) || totalDifference !== 0) {
    const roundingBound = (rows.length + 1) / 200;
    const isRounding = [...differences, totalDifference].every((value) => Math.abs(value) <= roundingBound);
    rows.push({
      label: isRounding ? "      Ajuste de redondeo del detalle" : "      Diferencia pendiente de explicar en el detalle",
      values: differences,
      total: totalDifference,
      isCost: true,
    });
  }
  return rows;
}
