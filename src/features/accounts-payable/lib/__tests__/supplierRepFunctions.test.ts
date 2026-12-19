import { describe, expect, it, vi } from "vitest";
import { mockCreateServerFn } from "@/test/mockCreateServerFn";

const state = vi.hoisted(() => ({
  requireRole: vi.fn(),
  enforceRateLimit: vi.fn(),
  loadPaymentAndBill: vi.fn(),
  assertRepUuidNotDuplicated: vi.fn(),
  markRepReceived: vi.fn(),
  recordRepActivity: vi.fn(),
  uploadRepFiles: vi.fn(),
  setVerifiedServerIdentity: vi.fn(),
}));
vi.mock("@/lib/observability/serverSentry.server", () => ({
  setVerifiedServerIdentity: state.setVerifiedServerIdentity,
}));

vi.mock("@tanstack/react-start", () => ({
  createServerFn: mockCreateServerFn,
}));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/lib/server/adminGuards.server", () => ({
  HttpError: class HttpError extends Error {
    constructor(public status: number, message: string) {
      super(message);
    }
  },
  isUUID: (v: unknown) => typeof v === "string" && v.length > 10,
  requireRole: state.requireRole,
  enforceRateLimit: state.enforceRateLimit,
}));
vi.mock("../../server/supplierRep.data.server", () => ({
  loadPaymentAndBill: state.loadPaymentAndBill,
  assertRepUuidNotDuplicated: state.assertRepUuidNotDuplicated,
  markRepReceived: state.markRepReceived,
  recordRepActivity: state.recordRepActivity,
}));
vi.mock("../../server/supplierRep.storage.server", () => ({
  uploadRepFiles: state.uploadRepFiles,
}));

import { validateSupplierRepFn } from "../supplierRep.functions";

type Handler = (args: { data: unknown; context: { userId: string; supabase: { rpc: () => Promise<unknown> } } }) => Promise<unknown>;

describe("validateSupplierRepFn", () => {
  it.each([null, undefined, {}, { payment_id: "bad", xml_base64: "YQ==" }, { payment_id: "11111111-1111-4111-8111-111111111111", xml_base64: "" }])(
    "rechaza entradas nulas o malformadas (%j) con 400 antes del handler",
    async (payload) => {
      await expect(
        (validateSupplierRepFn as unknown as Handler)({
          data: payload,
          context: {
            userId: "user-1",
            supabase: { rpc: async () => ({ data: null, error: { message: "none" } }) },
          },
        }),
      ).rejects.toMatchObject({ status: 400 });
      expect(state.requireRole).not.toHaveBeenCalled();
    },
  );

  it("rechaza cuando no puede resolver la organización activa", async () => {
    state.requireRole.mockResolvedValueOnce({ admin: {} });
    await expect(
      (validateSupplierRepFn as unknown as Handler)({
        data: {
          payment_id: "11111111-1111-4111-8111-111111111111",
          xml_base64: "YQ==",
        },
        context: {
          userId: "user-1",
          supabase: { rpc: async () => ({ data: null, error: { message: "none" } }) },
        },
      }),
    ).rejects.toThrow("No se pudo resolver la organización activa");
    expect(state.setVerifiedServerIdentity).not.toHaveBeenCalled();
  });

  it("etiqueta identidad verificada del servidor tras resolver organización y rol", async () => {
    state.requireRole.mockResolvedValueOnce({ admin: {}, role: "admin" });
    state.enforceRateLimit.mockResolvedValueOnce(undefined);
    state.loadPaymentAndBill.mockRejectedValueOnce(new Error("stop-after-identity"));
    await expect(
      (validateSupplierRepFn as unknown as Handler)({
        data: {
          payment_id: "11111111-1111-4111-8111-111111111111",
          xml_base64: "YQ==",
        },
        context: {
          userId: "user-1",
          supabase: { rpc: async () => ({ data: "org-1", error: null }) },
        },
      }),
    ).rejects.toThrow("stop-after-identity");
    expect(state.setVerifiedServerIdentity).toHaveBeenCalledWith({
      userId: "user-1",
      organizationId: "org-1",
      role: "admin",
      workspace: "organization",
    });
  });
});
