import { describe, it, expect } from "vitest";
import {
  buildForkliftPayload,
  resolveEquipmentModelId,
  validateForkliftUniqueness,
  mapForkliftMutationError,
} from "../forkliftPayload";
import type { ForkliftFormData } from "../forkliftFormSchema";

const base: ForkliftFormData = {
  name: "MC-01",
  model: "8FBE",
  manufacturer: "Toyota",
  year: "2024",
  capacity_kg: "2500",
  mast_height_m: "4.5",
  fuel_type: "lpg",
  serial_number: "SN-1",
  status: "available",
  daily_rate: "500",
  weekly_rate: "2500",
  monthly_rate: "8000",
  acquisition_cost: "250000",
  notes: "",
  insurance_provider: "",
  insurance_policy_number: "",
  insurance_expiry: "",
  insurance_cost: "",
};

describe("buildForkliftPayload", () => {
  it("coerce numéricos y aplica null para opcionales vacíos", () => {
    const r = buildForkliftPayload({ ...base, manufacturer: "", insurance_cost: "" }, "model-1");
    expect(r.equipment_model_id).toBe("model-1");
    expect(r.year).toBe(2024);
    expect(r.capacity_kg).toBe(2500);
    expect(r.manufacturer).toBeNull();
    expect(r.insurance_cost).toBeNull();
    expect(r.daily_rate).toBe(500);
  });

  it("usa 0 como fallback en rates vacíos", () => {
    const r = buildForkliftPayload({ ...base, daily_rate: "", monthly_rate: "" }, "model-1");
    expect(r.daily_rate).toBe(0);
    expect(r.monthly_rate).toBe(0);
  });
});

describe("validateForkliftUniqueness", () => {
  it("detecta nombre duplicado", () => {
    const err = validateForkliftUniqueness({ form: base, others: [{ name: "MC-01", serial_number: null }] });
    expect(err).toContain("nombre");
  });

  it("detecta serial duplicado", () => {
    const err = validateForkliftUniqueness({ form: base, others: [{ name: "MC-99", serial_number: "SN-1" }] });
    expect(err).toContain("serie");
  });

  it("retorna null cuando es único", () => {
    expect(validateForkliftUniqueness({ form: base, others: [] })).toBeNull();
  });

  it("ignora serial duplicado cuando el form no tiene serial", () => {
    const err = validateForkliftUniqueness({
      form: { ...base, serial_number: "" },
      others: [{ name: "MC-99", serial_number: "SN-1" }],
    });
    expect(err).toBeNull();
  });
});

describe("mapForkliftMutationError", () => {
  it("mapea constraint de nombre", () => {
    expect(mapForkliftMutationError("violates forklifts_name_unique")).toContain("nombre");
  });
  it("mapea constraint de serial", () => {
    expect(mapForkliftMutationError("violates forklifts_serial_number_unique")).toContain("serie");
  });
  it("retorna undefined si no matchea ningún constraint conocido", () => {
    expect(mapForkliftMutationError("otro error")).toBeUndefined();
    expect(mapForkliftMutationError("new row violates row-level security policy")).toBeUndefined();
  });
});

// F7: frontera de persistencia monetaria — las tarifas/costos se redondean a
// 2 decimales antes de llegar a la BD.
describe("buildForkliftPayload · redondeo monetario (F7)", () => {
  const form = {
    ...base,
    daily_rate: "500.999",
    weekly_rate: "2500.005",
    monthly_rate: "8000.4449",
    acquisition_cost: "250000.126",
    insurance_cost: "1200.567",
  };

  it("redondea tarifas y costos a 2 decimales", () => {
    const payload = buildForkliftPayload(form, "model-1");
    expect(payload.daily_rate).toBe(501);
    expect(payload.weekly_rate).toBe(2500.01);
    expect(payload.monthly_rate).toBe(8000.44);
    expect(payload.acquisition_cost).toBe(250000.13);
    expect(payload.insurance_cost).toBe(1200.57);
  });

  it("conserva los fallbacks de campos vacíos", () => {
    const payload = buildForkliftPayload({ ...form, daily_rate: "", insurance_cost: "" }, "model-1");
    expect(payload.daily_rate).toBe(0);
    expect(payload.insurance_cost).toBeNull();
  });
});

describe("resolveEquipmentModelId", () => {
  const models = [
    { id: "org-1-model", manufacturer: "Toyota", model: "8FBE" },
    { id: "other-model", manufacturer: "LiftGo", model: "8FBE" },
  ];

  it("vincula la unidad al modelo habilitado que corresponde al fabricante", () => {
    expect(resolveEquipmentModelId(base, models)).toBe("org-1-model");
  });

  it("impide crear una unidad sin modelo cargado o con coincidencias ambiguas", () => {
    expect(resolveEquipmentModelId(base, undefined)).toBeNull();
    expect(resolveEquipmentModelId(base, [...models, models[0]])).toBeNull();
  });
});
