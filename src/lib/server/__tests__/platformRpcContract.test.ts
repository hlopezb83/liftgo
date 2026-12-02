import { describe, expect, it, vi } from "vitest";
import { asUntypedRpc } from "../guards/platformOperator.server";

describe("contrato de RPC de plataforma sin argumentos", () => {
  it("acepta el registro vacío generado sin fabricar argumentos", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: true, error: null });
    const client = asUntypedRpc({ rpc });
    await client.rpc("is_platform_operator");
    await client.rpc("get_platform_access");
    await client.rpc("get_platform_session");
    expect(rpc.mock.calls).toEqual([
      ["is_platform_operator"],
      ["get_platform_access"],
      ["get_platform_session"],
    ]);
  });
});