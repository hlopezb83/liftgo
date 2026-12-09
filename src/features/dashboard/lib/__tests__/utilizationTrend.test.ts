import { describe, expect, it } from "vitest";
import { computeUtilizationTrend } from "../utilizationTrend";

describe("computeUtilizationTrend", () => {
  it("handles empty and single-point series as flat", () => {
    expect(computeUtilizationTrend([])).toEqual({
      points: [],
      delta: 0,
      direction: "flat",
      labelText: "Estable",
    });

    expect(computeUtilizationTrend([{ month_label: "Ene", utilization: 42 }])).toEqual({
      points: [{ month_label: "Ene", utilization: 42, trend: 42 }],
      delta: 0,
      direction: "flat",
      labelText: "Estable",
    });
  });

  it("computes upward trend and clamps values at 100", () => {
    const result = computeUtilizationTrend([
      { month_label: "Ene", utilization: 20 },
      { month_label: "Feb", utilization: 50 },
      { month_label: "Mar", utilization: 80 },
      { month_label: "Abr", utilization: 110 },
    ]);
    expect(result.direction).toBe("up");
    expect(result.delta).toBe(80);
    expect(result.labelText).toBe("Subiendo 80 p.p.");
    expect(result.points.map((p) => p.trend)).toEqual([20, 50, 80, 100]);
  });

  it("computes downward trend and clamps values at 0", () => {
    const result = computeUtilizationTrend([
      { month_label: "Ene", utilization: 60 },
      { month_label: "Feb", utilization: 30 },
      { month_label: "Mar", utilization: 0 },
      { month_label: "Abr", utilization: -20 },
    ]);
    expect(result.direction).toBe("down");
    expect(result.delta).toBe(-58);
    expect(result.labelText).toBe("Bajando 58 p.p.");
    expect(result.points.every((p) => p.trend >= 0 && p.trend <= 100)).toBe(true);
  });

  it("treats delta within [-1, 1] as stable", () => {
    const result = computeUtilizationTrend([
      { month_label: "Ene", utilization: 50 },
      { month_label: "Feb", utilization: 51 },
    ]);
    expect(result.direction).toBe("flat");
    expect(result.labelText).toBe("Estable");
  });
});
