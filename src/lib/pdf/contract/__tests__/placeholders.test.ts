import { describe, expect, it } from "vitest";
import type { ContractData } from "../data";
import {
  buildPagareVars,
  buildPlaceholderVars,
  customerLegalAddress,
  resolvePagareAmount,
} from "../placeholders";

const baseContract = (overrides?: Partial<ContractData>): ContractData => ({
  id: "c-1",
  contract_number: "CON-2026-001",
  booking_id: "b-1",
  customer_id: "cust-1",
  forklift_id: "f-1",
  start_date: "2026-07-01",
  end_date: "2026-08-01",
  daily_rate: 1000,
  weekly_rate: 5000,
  monthly_rate: 18000,
  deposit_amount: 10000,
  terms_text: null,
  status: "active",
  signed_at: "2026-06-30",
  signed_by: "Juan Pérez",
  usage_location: "Monterrey, NL",
  max_hours_per_month: 0,
  extra_hour_rate: 250,
  payment_frequency: "Mensual",
  late_interest_rate: 0,
  contract_city: "Monterrey",
  witness_1: null,
  witness_2: null,
  customer_name: "Cliente Demo",
  ...overrides,
});

describe("pdf/contract/placeholders", () => {
  it("formats customer legal address with postal code", () => {
    expect(customerLegalAddress({ address: "Av. Reforma 100", domicilio_fiscal_cp: "64000" })).toContain("64000");
    expect(customerLegalAddress(null)).toBe("");
  });

  it("resolves pagare amount from acquisition_cost or falls back to deposit_amount", () => {
    expect(resolvePagareAmount({ deposit_amount: 10000 }, { acquisition_cost: 250000 })).toBe(250000);
    expect(resolvePagareAmount({ deposit_amount: 10000 }, { acquisition_cost: 0 })).toBe(10000);
    expect(resolvePagareAmount({ deposit_amount: 0 }, null)).toBe(0);
  });

  it("preserves explicit zeros in buildPlaceholderVars and applies overrides", () => {
    const vars = buildPlaceholderVars(
      baseContract({ signed_at: null, contract_city: null }),
      { razon_social: "Arrendadora QA", rfc: "XAXX010101000", lugar_expedicion: "64000" },
      { name: "Cliente Fiscal", rfc: "XEXX010101000", representante_legal: "María López", domicilio_fiscal_cp: "64100" },
      { manufacturer: "Toyota", model: "8FGCU25", serial_number: "SN-1", capacity_kg: 2500, fuel_type: "Gas", acquisition_cost: 300000 },
      { city: "San Pedro", jurisdiction: "Nuevo León", legal_representative: "Carlos Ruiz" },
    );

    expect(vars.interes_moratorio).toBe("0");
    expect(vars.horas_max).toBe("0");
    expect(vars.ciudad).toBe("San Pedro");
    expect(vars.jurisdiccion).toBe("Nuevo León");
    expect(vars.representante_legal_arrendador).toBe("Carlos Ruiz");
    expect(vars.monto_pagare).toBe("$300,000.00");
    expect(vars.fecha_firma).toBe("01/07/2026");
  });

  it("builds pagare vars preserving 0% interest and defaulting invalid/negative rates to 5", () => {
    const vars = buildPlaceholderVars(baseContract(), null, null, { acquisition_cost: 120000 });
    expect(buildPagareVars(vars)).toMatchObject({
      deposito: "$120,000.00",
      interes_moratorio: "0",
    });

    expect(buildPagareVars({ ...vars, interes_moratorio: "-2" }).interes_moratorio).toBe("5");
    expect(buildPagareVars({ ...vars, interes_moratorio: "" }).interes_moratorio).toBe("5");
    expect(buildPagareVars({ ...vars, interes_moratorio: "abc" }).interes_moratorio).toBe("5");
  });
});
