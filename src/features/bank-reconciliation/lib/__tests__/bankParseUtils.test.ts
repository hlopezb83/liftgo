import { describe, expect, it } from "vitest";
import {
  assignOccurrences,
  BankStatementLineLimitError,
  buildLine,
  computePeriod,
  parseAmount,
  parseDateFlexible,
  signedFromChargeCredit,
} from "../bankParseUtils";

describe("bankParseUtils", () => {
  describe("parseDateFlexible", () => {
    it("normalizes ISO, slash/dash, 2-digit year, and month-name dates", () => {
      expect(parseDateFlexible("2026-07-01")).toBe("2026-07-01");
      expect(parseDateFlexible("2026-07-01T14:30:00Z")).toBe("2026-07-01");
      expect(parseDateFlexible("1/7/2026")).toBe("2026-07-01");
      expect(parseDateFlexible("01-07-2026")).toBe("2026-07-01");
      expect(parseDateFlexible("01/07/26")).toBe("2026-07-01");
      expect(parseDateFlexible("01JUL2026")).toBe("2026-07-01");
      expect(parseDateFlexible("01-ENE-2026")).toBe("2026-01-01");
      expect(parseDateFlexible("15 AUG 2026")).toBe("2026-08-15");
    });

    it("rejects empty values and impossible calendar dates", () => {
      expect(parseDateFlexible("")).toBeNull();
      expect(parseDateFlexible("   ")).toBeNull();
      expect(parseDateFlexible("31/02/2026")).toBeNull();
      expect(parseDateFlexible("30/02/2026")).toBeNull();
      expect(parseDateFlexible("31/04/2026")).toBeNull();
      expect(parseDateFlexible("2026-02-29")).toBeNull();
      expect(parseDateFlexible("not-a-date")).toBeNull();
    });
  });

  describe("parseAmount", () => {
    it("parses US, es-MX comma-decimal, thousands-only, and parenthesized negatives", () => {
      expect(parseAmount("$1,234.56")).toBe(1234.56);
      expect(parseAmount("(1,234.56)")).toBe(-1234.56);
      expect(parseAmount(" -50.25\u00A0")).toBe(-50.25);
      expect(parseAmount("1.500,50")).toBe(1500.5);
      expect(parseAmount("1,500")).toBe(1500);
      expect(parseAmount("12,345,678")).toBe(12345678);
      expect(parseAmount("1.500")).toBe(1500);
      expect(parseAmount("12.345.678")).toBe(12345678);
      expect(parseAmount("1,50")).toBe(1.5);
      expect(parseAmount("1.50")).toBe(1.5);
    });

    it("returns null for empty or non-numeric strings", () => {
      expect(parseAmount("")).toBeNull();
      expect(parseAmount("  $  ")).toBeNull();
      expect(parseAmount("abc")).toBeNull();
    });
  });

  describe("buildLine and assignOccurrences", () => {
    it("hashes content independently of lineSeq and distinguishes long descriptions", async () => {
      const prefix = "A".repeat(80);
      const a1 = await buildLine({
        postedDate: "2026-07-01",
        description: `${prefix} ONE`,
        signedAmount: 100,
        reference: "REF-1",
        lineSeq: 1,
      });
      const a2 = await buildLine({
        postedDate: "2026-07-01",
        description: `${prefix} ONE`,
        signedAmount: 100,
        reference: "REF-1",
        lineSeq: 99,
      });
      const b = await buildLine({
        postedDate: "2026-07-01",
        description: `${prefix} TWO`,
        signedAmount: 100,
        reference: "REF-1",
        lineSeq: 2,
      });

      expect(a1.hash).toMatch(/^[0-9a-f]{20}$/);
      expect(a1.hash).toBe(a2.hash);
      expect(a1.hash).not.toBe(b.hash);

      const numbered = assignOccurrences([a1, b, a2]);
      expect(numbered.map((l) => l.occurrence)).toEqual([1, 1, 2]);
    });
  });

  describe("signedFromChargeCredit, computePeriod, and BankStatementLineLimitError", () => {
    it("computes signed amount and period bounds", async () => {
      expect(signedFromChargeCredit(250, null)).toBe(-250);
      expect(signedFromChargeCredit(-250, 1000)).toBe(750);
      expect(computePeriod([])).toEqual({ periodStart: null, periodEnd: null });

      const l1 = await buildLine({
        postedDate: "2026-07-10",
        description: "P1",
        signedAmount: 10,
        reference: null,
        lineSeq: 1,
      });
      const l2 = await buildLine({
        postedDate: "2026-07-02",
        description: "P2",
        signedAmount: 20,
        reference: null,
        lineSeq: 2,
      });
      expect(computePeriod([l1, l2])).toEqual({
        periodStart: "2026-07-02",
        periodEnd: "2026-07-10",
      });
    });

    it("formats BankStatementLineLimitError message", () => {
      const err = new BankStatementLineLimitError(5001, 5000);
      expect(err.name).toBe("BankStatementLineLimitError");
      expect(err.lineCount).toBe(5001);
      expect(err.maxLines).toBe(5000);
      expect(err.message).toContain("5001");
      expect(err.message).toContain("5000");
    });
  });
});
