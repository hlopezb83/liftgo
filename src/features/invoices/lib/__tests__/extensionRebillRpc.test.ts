import { beforeEach, describe, expect, it, vi } from "vitest";

const { rpcMock } = vi.hoisted(() => ({
  rpcMock: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: { rpc: rpcMock },
}));

import { setExtensionRebillAuthorization } from "../extensionRebillRpc";

describe("setExtensionRebillAuthorization", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("trims reason when authorizing", async () => {
    rpcMock.mockResolvedValue({ data: null, error: null });

    await expect(
      setExtensionRebillAuthorization("inv-1", { authorize: true, reason: "  Refacturar por cambio RFC  " }),
    ).resolves.toBeUndefined();

    expect(rpcMock).toHaveBeenCalledWith("set_extension_rebill_authorization", {
      p_invoice_id: "inv-1",
      p_authorize: true,
      p_reason: "Refacturar por cambio RFC",
    });
  });

  it("sends null reason when revoking authorization", async () => {
    rpcMock.mockResolvedValue({ data: null, error: null });

    await setExtensionRebillAuthorization("inv-2", { authorize: false, reason: "ignored" });

    expect(rpcMock).toHaveBeenCalledWith("set_extension_rebill_authorization", {
      p_invoice_id: "inv-2",
      p_authorize: false,
      p_reason: null,
    });
  });

  it("throws Error with code when RPC fails", async () => {
    rpcMock.mockResolvedValue({
      data: null,
      error: { message: "No autorizado", code: "42501" },
    });

    await expect(
      setExtensionRebillAuthorization("inv-3", { authorize: true, reason: "Motivo" }),
    ).rejects.toMatchObject({ message: "No autorizado", code: "42501" });
  });
});
