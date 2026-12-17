import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { buildRentalLines } from "./executeGroup.ts";
import type { PlanItem } from "./planTypes.ts";

Deno.test("buildRentalLines: usa clave_unidad E48 para líneas prorrateadas y MON para meses completos", () => {
  const base: PlanItem = {
    bookingId: "b-1",
    organizationId: "org-1",
    customerId: "cust-1",
    forkliftId: "fl-1",
    forkliftName: "Montacargas 1",
    forkliftSerial: null,
    billingStart: new Date("2026-12-01T00:00:00Z"),
    billingEnd: new Date("2026-12-15T00:00:00Z"),
    billedAmount: 5000,
    isProrated: true,
    proratedDays: 15,
    monthlyRate: 10000,
    currency: "MXN",
    isExtension: false,
    fiscalFingerprint: null,
  } as unknown as PlanItem;

  const lines = buildRentalLines([
    base,
    { ...base, bookingId: "b-2", isProrated: false, proratedDays: 31 },
  ]);

  assertEquals(lines[0]?.clave_unidad, "E48");
  assertEquals(lines[1]?.clave_unidad, "MON");
});
