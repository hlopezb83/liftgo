import { describe, expect, it } from "vitest";
import {
  clabeOptional,
  isValidClabe,
  nonNegativeAmountCoerced,
  optionalEmail,
  positiveAmount,
  positiveAmountCoerced,
  regimenFiscalMatchesRfc,
  regimenFiscalOptional,
  rfcOptional,
  rfcRequired,
} from "../common";

describe("schemas/common", () => {
  it("validates optionalEmail", () => {
    const schema = optionalEmail();
    expect(schema.parse("")).toBe("");
    expect(schema.parse("qa@example.com")).toBe("qa@example.com");
    expect(schema.safeParse("not-an-email").success).toBe(false);
  });

  it("validates rfcOptional and rfcRequired with trim, uppercase, and checksum", () => {
    expect(rfcOptional().parse("")).toBe("");
    expect(rfcOptional().parse("  xaxx010101000  ")).toBe("XAXX010101000");
    expect(rfcOptional().safeParse("BAD").success).toBe(false);
    expect(rfcOptional().safeParse("AAAA010101AAZ").success).toBe(false);

    expect(rfcRequired().safeParse("").success).toBe(false);
    expect(rfcRequired().parse(" xexx010101000 ")).toBe("XEXX010101000");
  });

  it("validates CLABE length, non-zero rule, and Banxico check digit", () => {
    expect(isValidClabe("")).toBe(true);
    expect(isValidClabe(null)).toBe(true);
    expect(isValidClabe("0".repeat(18))).toBe(false);
    expect(isValidClabe("032180000118359719")).toBe(true);
    expect(isValidClabe("032180000118359710")).toBe(false);

    const schema = clabeOptional();
    expect(schema.parse("")).toBe("");
    expect(schema.safeParse("12345").success).toBe(false);
    expect(schema.safeParse("032180000118359719").success).toBe(true);
  });

  it("validates strict and coerced numeric amount schemas", () => {
    expect(positiveAmount().safeParse("10").success).toBe(false);
    expect(positiveAmount().safeParse(0).success).toBe(false);
    expect(positiveAmount().parse(10)).toBe(10);

    expect(positiveAmountCoerced().parse("15.5")).toBe(15.5);
    expect(positiveAmountCoerced().safeParse("0").success).toBe(false);

    expect(nonNegativeAmountCoerced().parse("0")).toBe(0);
    expect(nonNegativeAmountCoerced().safeParse("-1").success).toBe(false);
  });

  it("validates SAT regimenFiscalOptional and regimenFiscalMatchesRfc", () => {
    const regimen = regimenFiscalOptional();
    expect(regimen.parse("")).toBe("");
    expect(regimen.parse("601")).toBe("601");
    expect(regimen.safeParse("999").success).toBe(false);

    expect(regimenFiscalMatchesRfc("", "601")).toBe(true);
    expect(regimenFiscalMatchesRfc("XAX010101000", "601")).toBe(true);
    expect(regimenFiscalMatchesRfc("XAX010101000", "612")).toBe(false);
    expect(regimenFiscalMatchesRfc("ABCD010101000", "612")).toBe(true);
  });
});
