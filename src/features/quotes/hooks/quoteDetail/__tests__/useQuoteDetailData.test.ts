import { describe, expect, it } from "vitest";
import { computeDurationDays } from "../useQuoteDetailData";

describe("computeDurationDays", () => {
  it("calcula días inclusivos usando calendario local", () => {
    expect(computeDurationDays("2026-03-01", "2026-03-01")).toBe(1);
    expect(computeDurationDays("2026-03-01", "2026-03-10")).toBe(10);
    expect(computeDurationDays("2026-03-01", "2026-03-31")).toBe(31);
  });

  it("devuelve 0 cuando falta o es inválida alguna fecha", () => {
    expect(computeDurationDays(null, "2026-03-10")).toBe(0);
    expect(computeDurationDays("2026-03-01", undefined)).toBe(0);
    expect(computeDurationDays("not-a-date", "2026-03-10")).toBe(0);
  });
});
