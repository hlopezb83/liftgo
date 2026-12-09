export interface MonthlyUtilizationItem {
  month_label: string;
  utilization: number;
}

interface UtilizationTrendPoint extends MonthlyUtilizationItem {
  trend: number;
}

export type UtilizationTrendDirection = "up" | "down" | "flat";

interface UtilizationTrendSummary {
  points: UtilizationTrendPoint[];
  delta: number;
  direction: UtilizationTrendDirection;
  labelText: string;
}

/**
 * Fits a clamped [0, 100] linear OLS trend over monthly utilization points
 * and summarizes direction/labelText using a +/- 1 p.p. stability band.
 */
export function computeUtilizationTrend(
  data: ReadonlyArray<MonthlyUtilizationItem>,
): UtilizationTrendSummary {
  const n = data.length;
  if (n < 2) {
    return {
      points: data.map((d) => ({ ...d, trend: d.utilization })),
      delta: 0,
      direction: "flat",
      labelText: "Estable",
    };
  }

  let sumX = 0;
  let sumY = 0;
  for (let i = 0; i < n; i++) {
    sumX += i;
    sumY += data[i].utilization;
  }
  const meanX = sumX / n;
  const meanY = sumY / n;

  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    const dx = i - meanX;
    num += dx * (data[i].utilization - meanY);
    den += dx * dx;
  }

  const slope = den === 0 ? 0 : num / den;
  const intercept = meanY - slope * meanX;
  const points = data.map((d, i) => ({
    ...d,
    trend: Math.max(0, Math.min(100, Math.round(slope * i + intercept))),
  }));
  const delta = points[n - 1].trend - points[0].trend;

  if (delta > 1) {
    return { points, delta, direction: "up", labelText: `Subiendo ${Math.abs(delta)} p.p.` };
  }
  if (delta < -1) {
    return { points, delta, direction: "down", labelText: `Bajando ${Math.abs(delta)} p.p.` };
  }
  return { points, delta, direction: "flat", labelText: "Estable" };
}
