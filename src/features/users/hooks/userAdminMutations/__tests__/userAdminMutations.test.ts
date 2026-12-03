import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createQueryWrapper } from "@/test/helpers/queryClient";
import { userKeys } from "../../../lib/queryKeys";

const mockDeleteUserFn = vi.fn();
const mockResetUserPasswordFn = vi.fn();
const mockToggleUserStatusFn = vi.fn();
const mockNotifySuccess = vi.fn();
const mockNotifyError = vi.fn();
const mockNotifyWarning = vi.fn();
const mockCopyWithFeedback = vi.fn();

vi.mock("../../../lib/userAdmin.functions", () => ({
  deleteUserFn: (...args: unknown[]) => mockDeleteUserFn(...args),
  resetUserPasswordFn: (...args: unknown[]) => mockResetUserPasswordFn(...args),
  toggleUserStatusFn: (...args: unknown[]) => mockToggleUserStatusFn(...args),
}));

vi.mock("@/lib/ui/appFeedback", () => ({
  notifySuccess: (...args: unknown[]) => mockNotifySuccess(...args),
  notifyError: (...args: unknown[]) => mockNotifyError(...args),
  notifyWarning: (...args: unknown[]) => mockNotifyWarning(...args),
}));

vi.mock("@/lib/ui/copyWithFeedback", () => ({
  copyWithFeedback: (...args: unknown[]) => mockCopyWithFeedback(...args),
}));

import { useDeleteUser } from "../useDeleteUser";
import { useResetPassword } from "../useResetPassword";
import { useToggleStatus } from "../useToggleStatus";

describe("useDeleteUser", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("calls deleteUserFn, invalidates userKeys.all, and shows success toast", async () => {
    mockDeleteUserFn.mockResolvedValue({ ok: true });
    const { Wrapper, queryClient } = createQueryWrapper();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    const { result } = renderHook(() => useDeleteUser(), { wrapper: Wrapper });
    await act(async () => {
      await result.current.mutateAsync("user-123");
    });

    expect(mockDeleteUserFn).toHaveBeenCalledWith({ data: { user_id: "user-123" } });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: userKeys.all });
    expect(mockNotifySuccess).toHaveBeenCalledWith("Usuario eliminado");
  });
});

describe("useResetPassword", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("generates recovery link and wires copy action on success", async () => {
    mockResetUserPasswordFn.mockResolvedValue({
      email: "user@test.com",
      recovery_link: "https://app.test/recover?token=abc",
    });
    const { Wrapper } = createQueryWrapper();

    const { result } = renderHook(() => useResetPassword(), { wrapper: Wrapper });
    await act(async () => {
      await result.current.mutateAsync({ userId: "user-123" });
    });

    expect(mockResetUserPasswordFn).toHaveBeenCalledWith({ data: { user_id: "user-123" } });
    expect(mockNotifySuccess).toHaveBeenCalledTimes(1);
    const [title, opts] = mockNotifySuccess.mock.calls[0] as [
      string,
      { durationMs: number; action: { label: string; onClick: () => void } },
    ];
    expect(title).toBe("Enlace de recuperación generado");
    expect(opts.durationMs).toBe(15_000);
    opts.action.onClick();
    expect(mockCopyWithFeedback).toHaveBeenCalledWith(
      "https://app.test/recover?token=abc",
      "Enlace",
    );
  });

  it("calls notifyError on failure", async () => {
    const err = new Error("reset failed");
    mockResetUserPasswordFn.mockRejectedValue(err);
    const { Wrapper } = createQueryWrapper();

    const { result } = renderHook(() => useResetPassword(), { wrapper: Wrapper });
    await act(async () => {
      await expect(result.current.mutateAsync({ userId: "user-123" })).rejects.toThrow(
        "reset failed",
      );
    });

    expect(mockNotifyError).toHaveBeenCalledWith({
      title: "Error al generar enlace de recuperación",
      error: err,
    });
  });
});

describe("useToggleStatus", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("notifies synchronized activation and deactivation", async () => {
    mockToggleUserStatusFn.mockResolvedValueOnce({
      status: "synchronized",
      is_active: true,
    });
    mockToggleUserStatusFn.mockResolvedValueOnce({
      status: "synchronized",
      is_active: false,
    });
    const { Wrapper, queryClient } = createQueryWrapper();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    const { result } = renderHook(() => useToggleStatus(), { wrapper: Wrapper });
    await act(async () => {
      await result.current.mutateAsync({ userId: "u-1", isActive: true, expectedVersion: "v1" });
      await result.current.mutateAsync({ userId: "u-1", isActive: false });
    });

    expect(mockToggleUserStatusFn).toHaveBeenNthCalledWith(1, {
      data: { user_id: "u-1", is_active: true, expected_version: "v1" },
    });
    expect(mockNotifySuccess).toHaveBeenNthCalledWith(1, "Usuario activado");
    expect(mockNotifySuccess).toHaveBeenNthCalledWith(2, "Usuario desactivado");
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: userKeys.all });
  });

  it("warns on superseded and profile_state_unconfirmed statuses", async () => {
    mockToggleUserStatusFn.mockResolvedValueOnce({ status: "superseded" });
    mockToggleUserStatusFn.mockResolvedValueOnce({ status: "profile_state_unconfirmed" });
    const { Wrapper } = createQueryWrapper();

    const { result } = renderHook(() => useToggleStatus(), { wrapper: Wrapper });
    await act(async () => {
      await result.current.mutateAsync({ userId: "u-1", isActive: false });
      await result.current.mutateAsync({ userId: "u-1", isActive: true });
    });

    expect(mockNotifyWarning).toHaveBeenNthCalledWith(
      1,
      "El estado del usuario cambió durante la actualización. Revisa el estado actual.",
    );
    expect(mockNotifyWarning).toHaveBeenNthCalledWith(
      2,
      "No se pudo confirmar el estado de la cuenta. Revisa el estado actual.",
    );
  });

  it("shows deduplicated warning with retry action on pending sync statuses", async () => {
    mockToggleUserStatusFn
      .mockResolvedValueOnce({
        status: "auth_sync_pending",
        desired_is_active: true,
        profile: { updated_at: "2026-11-01T00:00:00Z" },
      })
      .mockResolvedValueOnce({
        status: "synchronized",
        is_active: true,
      });
    const { Wrapper } = createQueryWrapper();

    const { result } = renderHook(() => useToggleStatus(), { wrapper: Wrapper });
    await act(async () => {
      await result.current.mutateAsync({ userId: "u-9", isActive: true });
    });

    expect(mockNotifyWarning).toHaveBeenCalledTimes(1);
    const [payload, opts] = mockNotifyWarning.mock.calls[0] as [
      { title: string; action: { label: string; onClick: () => void } },
      { dedupeKey: string },
    ];
    expect(payload.title).toBe("La sincronización de la cuenta está pendiente.");
    expect(opts.dedupeKey).toBe("user-status-sync:u-9");

    await act(async () => {
      payload.action.onClick();
    });
    expect(mockToggleUserStatusFn).toHaveBeenLastCalledWith({
      data: {
        user_id: "u-9",
        is_active: true,
        expected_version: "2026-11-01T00:00:00Z",
      },
    });
  });
});
