import { subDays } from "date-fns";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { nowMty } from "@/lib/utils";
import { makeSchema } from "../reportTransferSchema";

const balance = 1234.5;
const schema = makeSchema(balance);

const valid = {
  // SEC-M2: el schema ahora exige fecha no futura y ≤60 días en el pasado;
  // usar una fecha reciente dinámica para que el test no dependa del reloj.
  transferDate: new Date("2026-10-20T18:00:00.000Z"),
  amount: 100,
  senderBank: "",
  senderLast4: "",
  trackingKey: "",
  proofFile: null,
};

describe("ReportTransferDialog — validación de monto (R9-P2-04)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-10-21T18:00:00.000Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });
  it("acepta un monto menor al saldo", () => {
    expect(schema.safeParse(valid).success).toBe(true);
  });

  it("acepta exactamente el saldo pendiente", () => {
    expect(schema.safeParse({ ...valid, amount: balance }).success).toBe(true);
  });

  it("rechaza un sobrepago e indica el saldo exacto en el mensaje", () => {
    const res = schema.safeParse({ ...valid, amount: balance + 1 });
    expect(res.success).toBe(false);
    if (res.success) return;
    const msg = res.error.issues.map((i) => i.message).join(" ");
    expect(msg).toContain("1,234.5");
    expect(msg).toMatch(/saldo pendiente/i);
  });

  it("rechaza montos en cero o negativos", () => {
    expect(schema.safeParse({ ...valid, amount: 0 }).success).toBe(false);
    expect(schema.safeParse({ ...valid, amount: -50 }).success).toBe(false);
  });

  it("valida que los últimos 4 dígitos sean 4 números", () => {
    expect(schema.safeParse({ ...valid, senderLast4: "12" }).success).toBe(false);
    expect(schema.safeParse({ ...valid, senderLast4: "1234" }).success).toBe(true);
  });

  it("rechaza una transferencia con fecha de mañana", () => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const result = schema.safeParse({ ...valid, transferDate: tomorrow });
    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.error.issues.map((issue) => issue.message).join(" ")).toContain("no puede ser futura");
  });
  it("acepta el día 60 y rechaza el día 61 con el calendario de Monterrey", () => {
    const today = nowMty();
    expect(schema.safeParse({ ...valid, transferDate: subDays(today, 60) }).success).toBe(true);
    expect(schema.safeParse({ ...valid, transferDate: subDays(today, 61) }).success).toBe(false);
  });
});
