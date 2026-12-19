import { renderHook, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { createQueryWrapper } from "@/test/helpers/queryClient";

const { invokeMock, notifySuccessMock, notifyWarningMock } = vi.hoisted(() => ({
  invokeMock: vi.fn(),
  notifySuccessMock: vi.fn(),
  notifyWarningMock: vi.fn(),
}));

vi.mock("../../lib/userAdmin.functions", () => ({
  inviteUserFn: invokeMock,
}));

vi.mock("@/lib/ui/appFeedback", () => ({
  notifySuccess: notifySuccessMock,
  notifyWarning: notifyWarningMock,
  notifyError: vi.fn(),
}));

import { useInviteUser } from "../userAdminMutations/useInviteUser";

const payload = { email: "nuevo@liftgo.mx", full_name: "Nuevo Usuario", role: "ventas" };

describe("useInviteUser (FIX-R2-02 / N8: recovery_link visible)", () => {
  beforeEach(() => {
    invokeMock.mockReset();
    notifySuccessMock.mockReset();
    notifyWarningMock.mockReset();
  });

  it("muestra el enlace de un solo uso cuando la edge lo devuelve", async () => {
    invokeMock.mockResolvedValue({
      success: true,
      user_id: "u1",
      email: payload.email,
      recovery_link: "https://liftgo.lovable.app/recover#token",
    });
    const { Wrapper } = createQueryWrapper();
    const { result } = renderHook(() => useInviteUser(), { wrapper: Wrapper });

    result.current.mutate(payload);

    await waitFor(() => expect(notifySuccessMock).toHaveBeenCalled());
    const [title, opts] = notifySuccessMock.mock.calls[0] as [string, { description: string; action?: unknown }];
    expect(title).toBe("Usuario creado");
    expect(opts.description).not.toContain("https://liftgo.lovable.app/recover#token");
    expect(opts.description).toContain(payload.email);
    expect(opts.action).toBeDefined();
  });

  it("orienta a “Restablecer contraseña” cuando no hay enlace", async () => {
    invokeMock.mockResolvedValue({
      success: true,
      user_id: "u2",
      email: payload.email,
      recovery_link: null,
    });
    const { Wrapper } = createQueryWrapper();
    const { result } = renderHook(() => useInviteUser(), { wrapper: Wrapper });

    result.current.mutate(payload);

    await waitFor(() => expect(notifyWarningMock).toHaveBeenCalled());
    const [, opts] = notifyWarningMock.mock.calls[0] as [string, { description: string; durationMs?: number; action?: unknown }];
    expect(opts.description).toContain("Restablecer contraseña");
    expect(opts.durationMs).toBe(10_000);
    expect(opts.action).toBeUndefined();
  });

  it("confirma acceso directo cuando el admin definió la contraseña", async () => {
    invokeMock.mockResolvedValue({
      success: true,
      user_id: "u3",
      email: payload.email,
      recovery_link: null,
      password_set_manually: true,
    });
    const { Wrapper } = createQueryWrapper();
    const { result } = renderHook(() => useInviteUser(), { wrapper: Wrapper });

    result.current.mutate({ ...payload, password: "Contrasena1!Segura" });

    await waitFor(() => expect(notifySuccessMock).toHaveBeenCalled());
    const [, opts] = notifySuccessMock.mock.calls[0] as [string, { description: string; action?: unknown }];
    expect(opts.description).toContain(payload.email);
    expect(opts.description).not.toContain("Contrasena1!Segura");
    expect(opts.action).toBeUndefined();
  });
});
