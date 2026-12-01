import { describe, it, expect } from "vitest";
import { buildLinesForBooking, prefillBillingPeriod } from "../useInvoiceFormHandlers";
import type { Forklift } from "@/features/fleet";

const forklift: Forklift = {
  id: "fk-1",
  name: "Toyota 8FGCU25",
  daily_rate: 500,
  weekly_rate: 2_000,
  monthly_rate: 10_000,
} as unknown as Forklift;

describe("buildLinesForBooking", () => {
  it("usa la tarifa pactada en la reserva cuando existe (no la del montacargas)", () => {
    const items = buildLinesForBooking(
      {
        id: "bk-1",
        forklift_id: "fk-1",
        start_date: "2026-01-01",
        end_date: "2026-01-31",
        // Reserva pactada a precio distinto (mayor) al del montacargas.
        daily_rate: 600,
        weekly_rate: 2_500,
        monthly_rate: 12_000,
      },
      [forklift],
    );
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      description: "Toyota 8FGCU25 — Renta mensual",
      quantity: 1,
      unit_price: 12_000,
      total: 12_000,
    });
    expect(items[0].unit_price).not.toBe(10_000);
  });

  it("cae a la tarifa del montacargas cuando la reserva no capturó tarifa (null)", () => {
    const items = buildLinesForBooking(
      {
        id: "bk-2",
        forklift_id: "fk-1",
        start_date: "2026-01-01",
        end_date: "2026-01-31",
        daily_rate: null,
        weekly_rate: null,
        monthly_rate: null,
      },
      [forklift],
    );
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ unit_price: 10_000, total: 10_000 });
  });

  it("marca las partidas con clave_prod_serv, clave_unidad y objeto_imp", () => {
    const items = buildLinesForBooking(
      {
        id: "bk-3",
        forklift_id: "fk-1",
        start_date: "2026-01-01",
        end_date: "2026-01-31",
        daily_rate: 600,
        weekly_rate: 2_500,
        monthly_rate: 12_000,
      },
      [forklift],
    );
    expect(items[0]).toMatchObject({
      clave_prod_serv: "78121604",
      clave_unidad: "MON",
      objeto_imp: "02",
    });
  });

  it("una semana cobrada a tarifa semanal sale con unidad SAT WEE, no DAY", () => {
    const items = buildLinesForBooking(
      { id: "bk-w", forklift_id: "fk-1", start_date: "2026-11-06", end_date: "2026-11-12", weekly_rate: 8_000 },
      [forklift],
    );
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ quantity: 1, unit_price: 8_000, total: 8_000, clave_unidad: "WEE" });
  });

  it("semanas con días sueltos salen con WEE y DAY por separado", () => {
    const items = buildLinesForBooking(
      { id: "bk-wd", forklift_id: "fk-1", start_date: "2026-11-06", end_date: "2026-11-14", daily_rate: 600, weekly_rate: 2_500 },
      [forklift],
    );
    expect(items.map((i) => [i.quantity, i.clave_unidad])).toEqual([[1, "WEE"], [2, "DAY"]]);
  });

  it("devuelve [] si no encuentra el montacargas", () => {
    const items = buildLinesForBooking(
      { id: "bk-4", forklift_id: "otro", start_date: "2026-01-01", end_date: "2026-01-31" },
      [forklift],
    );
    expect(items).toEqual([]);
  });
});

describe("buildLinesForBooking · primer ciclo de reservas largas", () => {
  it("reserva de 1 año que inicia a mitad de mes: días restantes al precio diario", () => {
    const items = buildLinesForBooking(
      {
        id: "bk-5",
        forklift_id: "fk-1",
        start_date: "2026-09-12",
        end_date: "2027-09-11",
        monthly_rate: 30_000,
        recurring_billing: true,
      },
      [forklift],
    );
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      description: "Toyota 8FGCU25 — Renta septiembre 2026 (19 días al precio diario)",
      quantity: 19,
      unit_price: 1_000,
      total: 19_000,
    });
  });

  it("mes de 31 días: precio diario con decimales, total = qty × precio", () => {
    const items = buildLinesForBooking(
      {
        id: "bk-8",
        forklift_id: "fk-1",
        start_date: "2026-10-15",
        end_date: "2027-10-14",
        monthly_rate: 10_000,
        recurring_billing: true,
      },
      [forklift],
    );
    expect(items[0]).toMatchObject({ quantity: 17, unit_price: 322.580645, total: 5_483.87 });
  });

  it("reserva de 1 año que inicia el día 1: mes completo, sin prorrateo", () => {
    const items = buildLinesForBooking(
      {
        id: "bk-6",
        forklift_id: "fk-1",
        start_date: "2026-09-01",
        end_date: "2027-08-31",
        monthly_rate: 30_000,
        recurring_billing: true,
      },
      [forklift],
    );
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ quantity: 1, unit_price: 30_000, total: 30_000 });
  });

  it("renta corta dentro del mismo mes: cálculo sin cambios", () => {
    const items = buildLinesForBooking(
      { id: "bk-7", forklift_id: "fk-1", start_date: "2026-09-05", end_date: "2026-09-11" },
      [forklift],
    );
    expect(items.reduce((s, i) => s + i.total, 0)).toBeGreaterThan(0);
    expect(items.every((i) => !i.description.includes("prorrateo"))).toBe(true);
  });

  it("reserva no recurrente de un año conserva el rango completo", () => {
    const items = buildLinesForBooking(
      {
        id: "bk-9",
        forklift_id: "fk-1",
        start_date: "2026-09-12",
        end_date: "2027-09-11",
        monthly_rate: 30_000,
        recurring_billing: false,
      },
      [forklift],
    );
    expect(items).toEqual(expect.arrayContaining([
      expect.objectContaining({ quantity: 12, rate_type: "monthly" }),
    ]));
    expect(items.reduce((sum, item) => sum + item.total, 0)).toBeGreaterThan(30_000);
  });
});

describe("prefillBillingPeriod (Bug 4: periodo acotado a la reserva)", () => {
  const issue = new Date(2026, 9, 15); // 15-oct-2026 (emisión posterior a la reserva)

  it("no recurrente: exactamente el rango de la reserva", () => {
    const p = prefillBillingPeriod(
      { start_date: "2026-09-05", end_date: "2026-09-20", recurring_billing: false },
      issue,
    );
    expect(p).toEqual({ start: "2026-09-05", end: "2026-09-20" });
  });

  it("recurrente que termina DENTRO de su mes inicial: usa la reserva, no el mes de emisión", () => {
    // Regresión del bug: antes caía a monthBounds(issue) → 2026-10-01..31,
    // un mes completamente fuera de la reserva.
    const p = prefillBillingPeriod(
      { start_date: "2026-09-10", end_date: "2026-09-25", recurring_billing: true },
      issue,
    );
    expect(p).toEqual({ start: "2026-09-10", end: "2026-09-25" });
  });

  it("recurrente multi-mes: primer ciclo (inicio → fin del mes inicial)", () => {
    const p = prefillBillingPeriod(
      { start_date: "2026-09-12", end_date: "2027-09-11", recurring_billing: true },
      issue,
    );
    expect(p).toEqual({ start: "2026-09-12", end: "2026-09-30" });
  });

  it("fin de mes: reserva recurrente que inicia el último día del mes", () => {
    const p = prefillBillingPeriod(
      { start_date: "2026-01-31", end_date: "2026-06-30", recurring_billing: true },
      issue,
    );
    expect(p).toEqual({ start: "2026-01-31", end: "2026-01-31" });
  });

  it("cambio de mes/año: diciembre corta al 31-dic aunque la emisión sea en enero", () => {
    const p = prefillBillingPeriod(
      { start_date: "2026-12-15", end_date: "2027-12-14", recurring_billing: true },
      new Date(2027, 0, 5),
    );
    expect(p).toEqual({ start: "2026-12-15", end: "2026-12-31" });
  });

  it("sin reserva: cae al mes de la fecha de emisión (fallback)", () => {
    expect(prefillBillingPeriod(undefined, new Date(2026, 9, 15)))
      .toEqual({ start: "2026-10-01", end: "2026-10-31" });
  });

  it("zonas horarias: la fecha de emisión usa componentes locales, no UTC", () => {
    // 23:59 local del 31-oct → sigue siendo octubre aunque en UTC ya sea 1-nov.
    const lateNight = new Date(2026, 9, 31, 23, 59, 0);
    expect(prefillBillingPeriod(undefined, lateNight))
      .toEqual({ start: "2026-10-01", end: "2026-10-31" });
  });
});

describe("completed recurring recovery monthly amounts", () => {
  const base = { id: "b1", forklift_id: "fk-1", start_date: "2026-07-15", end_date: "2026-10-31", recurring_billing: true, monthly_rate: 10000 };
  it.each([
    ["2026-07-15", "2026-07-31", 5483.87],
    ["2026-08-01", "2026-08-31", 10000],
    ["2026-09-01", "2026-09-10", 3333.33],
    ["2028-02-01", "2028-02-29", 10000],
  ])("uses canonical monthly cents for %s through %s", (start, end, expected) => {
    const lines = buildLinesForBooking({ ...base, pending_billing_period: { start, end } }, [forklift]);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ quantity: 1, unit_price: expected, total: expected, clave_unidad: "E48" });
  });
  it("preserves zero agreed monthly rate like the recurring engine", () => {
    expect(buildLinesForBooking({ ...base, monthly_rate: 0, pending_billing_period: { start: "2026-08-01", end: "2026-08-31" } }, [forklift])[0].total).toBe(0);
  });
  it("keeps the existing first-cycle amount for positive agreed monthly rates", () => {
    const previous = buildLinesForBooking(base, [forklift]);
    const recovered = buildLinesForBooking({ ...base, pending_billing_period: { start: "2026-07-15", end: "2026-07-31" } }, [forklift]);
    expect(recovered[0].total).toBe(previous[0].total);
  });
});

describe("active anniversary monthly rental", () => {
  const active = { id: "b046", forklift_id: "fk-1", start_date: "2026-09-11", end_date: "2027-01-10",
    recurring_billing: true, monthly_rate: 27000, pending_billing_cycle: "anniversary" as const,
    pending_billing_period: { start: "2026-11-11", end: "2026-12-10" } };
  it("bills one complete monthly rental of 27000 before tax without November truncation", () => {
    expect(buildLinesForBooking(active, [forklift])).toEqual([expect.objectContaining({ quantity: 1, unit_price: 27000, total: 27000 })]);
    expect(prefillBillingPeriod(active, new Date("2026-11-28T12:00:00Z"))).toEqual({ start: "2026-11-11", end: "2026-12-10" });
  });
  it("prorates only a final contract fragment against its complete monthly cycle", () => {
    expect(buildLinesForBooking({ ...active, end_date: "2026-11-25", pending_billing_period: { start: "2026-11-11", end: "2026-11-25" } }, [forklift]))
      .toEqual([expect.objectContaining({ quantity: 1, unit_price: 13500, total: 13500 })]);
  });
  it("retains a zero agreed rate instead of borrowing the equipment rate", () => {
    expect(buildLinesForBooking({ ...active, monthly_rate: 0 }, [forklift])).toEqual([expect.objectContaining({ total: 0 })]);
  });
});


it("blocks missing recurring monthly rate rather than inventing a zero amount", () => {
  expect(() => buildLinesForBooking({ id: "b1", forklift_id: "fk-1", start_date: "2026-07-01", end_date: "2026-08-31", recurring_billing: true, monthly_rate: null,
    pending_billing_period: { start: "2026-08-01", end: "2026-08-31" } }, [{ ...forklift, monthly_rate: null }])).toThrow(/tarifa mensual/);
});
