import { describe, expect, it } from "vitest";
import { CLAVE_PROD_SERV, CLAVE_UNIDAD } from "../domain/satCatalogs";

describe("equipment SAT choices preserve the existing catalog", () => {
  it("lists verified service choices in order and appends explicit equipment choices", () => {
    expect(CLAVE_PROD_SERV.map(({ code }) => code)).toEqual([
      "78121604", "78181500", "81141601", "24101602", "24101603",
    ]);
  });
  it("offers no SAT codes whose official meaning is unrelated to the business", () => {
    const codes: string[] = CLAVE_PROD_SERV.map(({ code }) => code);
    for (const wrong of ["78181501", "78181600", "81112100", "78101803"]) expect(codes).not.toContain(wrong);
    expect(CLAVE_PROD_SERV.slice(-2)).toEqual([
      { code: "24101602", label: "24101602 - Montacargas" },
      { code: "24101603", label: "24101603 - Elevadores forklift" },
    ]);
  });
  it("retains every service/time unit and adds piece without replacing defaults", () => {
    expect(CLAVE_UNIDAD.map(({ code }) => code)).toEqual(["E48", "DAY", "WEE", "MON", "HUR", "ACT", "H87"]);
    expect(CLAVE_UNIDAD.at(-1)).toEqual({ code: "H87", label: "H87 - Pieza" });
  });
});
