import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  requirePlatformOperator: vi.fn(),
  enforceRateLimit: vi.fn(),
  rpc: vi.fn(),
}));

vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => {
    let validatorFn: ((data: unknown) => unknown) | undefined;
    const builder = {
      middleware: () => builder,
      validator: (fn: (data: unknown) => unknown) => {
        validatorFn = fn;
        return builder;
      },
      handler: (fn: (ctx: { data: unknown; context: unknown }) => unknown) => {
        const validate = validatorFn;
        return async (input: { data: unknown; context: unknown }) => {
          const validated = validate ? validate(input?.data) : input?.data;
          return fn({ ...input, data: validated });
        };
      },
    };
    return builder;
  },
}));

vi.mock("@/integrations/supabase/auth-middleware", () => ({
  requireSupabaseAuth: {},
}));

vi.mock("@/lib/server/adminGuards.server", async () => {
  const { HttpError } = await import("@/lib/server/guards/httpError");
  const { isUUID } = await import("@/lib/server/guards/validation");
  return {
    HttpError,
    isUUID,
    requirePlatformOperator: state.requirePlatformOperator,
    enforceRateLimit: state.enforceRateLimit,
    asUntypedRpc: () => ({ rpc: state.rpc }),
  };
});

import {
  getPlatformEquipmentModelFn,
  getPlatformPartCatalogFn,
  savePlatformEquipmentModelFn,
  savePlatformPartCatalogFn,
  setPlatformEquipmentModelActiveFn,
  setPlatformPartCatalogActiveFn,
} from "../platformCatalog.functions";

type FnCaller = (input: {
  data: unknown;
  context: { userId: string; supabase: object };
}) => Promise<unknown>;

const getModel = getPlatformEquipmentModelFn as unknown as FnCaller;
const saveModel = savePlatformEquipmentModelFn as unknown as FnCaller;
const setModelActive = setPlatformEquipmentModelActiveFn as unknown as FnCaller;
const getPart = getPlatformPartCatalogFn as unknown as FnCaller;
const savePart = savePlatformPartCatalogFn as unknown as FnCaller;
const setPartActive = setPlatformPartCatalogActiveFn as unknown as FnCaller;

const VALID_ID = "10100000-0000-4000-8000-000000000011";
const context = { userId: "verified-user", supabase: {} };

describe("platformCatalog.functions runtime Zod validation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    state.requirePlatformOperator.mockResolvedValue({ userId: "verified-user", admin: {} });
    state.enforceRateLimit.mockResolvedValue(undefined);
    state.rpc.mockResolvedValue({ data: VALID_ID, error: null });
  });

  it.each([getModel, getPart])(
    "rejects null/malformed ID payload cleanly before guard",
    async (fn) => {
      for (const payload of [null, undefined, "str", {}, { id: "not-a-uuid" }]) {
        await expect(fn({ data: payload, context })).rejects.toMatchObject({ status: 400 });
      }
      expect(state.requirePlatformOperator).not.toHaveBeenCalled();
    },
  );

  it.each([
    null,
    undefined,
    {},
    { manufacturer: "   ", model: "8FGU25" },
    { manufacturer: "Toyota", model: "" },
    { manufacturer: "Toyota", model: "8FGU25", capacity_kg: -10 },
    { manufacturer: "Toyota", model: "8FGU25", mast_height_m: 0 },
    { id: "bad-uuid", manufacturer: "Toyota", model: "8FGU25" },
    { id: VALID_ID, manufacturer: "Toyota", model: "8FGU25" },
    { id: VALID_ID, expected_updated_at: "not-a-date", manufacturer: "Toyota", model: "8FGU25" },
  ])("savePlatformEquipmentModelFn rejects %j with 400 before guard or RPC", async (payload) => {
    await expect(saveModel({ data: payload, context })).rejects.toMatchObject({ status: 400 });
    expect(state.requirePlatformOperator).not.toHaveBeenCalled();
    expect(state.rpc).not.toHaveBeenCalled();
  });

  it.each([
    null,
    undefined,
    {},
    { sku: "  ", name: "Filtro", unit_of_measure: "pieza" },
    { sku: "FLT-001", name: "Filtro", unit_of_measure: "   " },
    { sku: "FLT-001", name: "Filtro" },
    { sku: "FLT-001", name: "Filtro", unit_of_measure: "pieza", equipment_model_ids: ["bad"] },
    { id: VALID_ID, sku: "FLT-001", name: "Filtro", unit_of_measure: "pieza" },
  ])("savePlatformPartCatalogFn rejects %j with 400 before guard or RPC", async (payload) => {
    await expect(savePart({ data: payload, context })).rejects.toMatchObject({ status: 400 });
    expect(state.requirePlatformOperator).not.toHaveBeenCalled();
    expect(state.rpc).not.toHaveBeenCalled();
  });

  it.each([setModelActive, setPartActive])(
    "active toggle rejects null/malformed payloads before guard or RPC",
    async (fn) => {
      for (const payload of [null, undefined, {}, { id: "bad", active: true }, { id: VALID_ID, active: "true" }]) {
        await expect(fn({ data: payload, context })).rejects.toMatchObject({ status: 400 });
      }
      expect(state.requirePlatformOperator).not.toHaveBeenCalled();
      expect(state.rpc).not.toHaveBeenCalled();
    },
  );

  it("accepts valid create payloads for model and part", async () => {
    await expect(
      saveModel({
        data: { manufacturer: "Toyota", model: "8FGU25", capacity_kg: 2500 },
        context,
      }),
    ).resolves.toEqual({ id: VALID_ID });

    await expect(
      savePart({
        data: {
          sku: "FLT-001",
          name: "Filtro",
          unit_of_measure: "pieza",
          equipment_model_ids: [VALID_ID],
        },
        context,
      }),
    ).resolves.toEqual({ id: VALID_ID });

    expect(state.rpc).toHaveBeenCalledTimes(2);
  });
});
