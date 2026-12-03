import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { BookingWithForklift } from "../../useBookings";

const mockNavigate = vi.fn();
const mockUpdateMutateAsync = vi.fn();
const mockDeleteMutate = vi.fn();
const mockCancelMutate = vi.fn();
const mockCancelMutateAsync = vi.fn();
const mockExtendMutate = vi.fn();
const mockNotifySuccess = vi.fn();

vi.mock("@/hooks/useNavigateTransition", () => ({
  useNavigateTransition: () => mockNavigate,
}));

vi.mock("@/lib/ui/appFeedback", () => ({
  notifySuccess: (...args: unknown[]) => mockNotifySuccess(...args),
}));

vi.mock("../../useBookings", () => ({
  useUpdateBooking: () => ({ mutateAsync: mockUpdateMutateAsync, isPending: false }),
  useDeleteBooking: () => ({ mutate: mockDeleteMutate, isPending: false }),
  useCancelBooking: () => ({
    mutate: mockCancelMutate,
    mutateAsync: mockCancelMutateAsync,
    isPending: false,
  }),
}));

vi.mock("../useBookingExtensions", () => ({
  useCreateBookingExtension: () => ({ mutate: mockExtendMutate, isPending: false }),
}));

import { useBookingActions } from "../useBookingActions";

const baseBooking = {
  id: "bk-1",
  status: "confirmed",
  version: 3,
  end_date: "2026-11-30",
} as unknown as BookingWithForklift;

describe("useBookingActions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("handles delete and navigates to /bookings on success", () => {
    const { result } = renderHook(() => useBookingActions(baseBooking));
    act(() => {
      result.current.handleDelete();
    });

    expect(mockDeleteMutate).toHaveBeenCalledTimes(1);
    const [id, opts] = mockDeleteMutate.mock.calls[0] as [string, { onSuccess: () => void }];
    expect(id).toBe("bk-1");
    opts.onSuccess();
    expect(mockNotifySuccess).toHaveBeenCalledWith("Reserva eliminada");
    expect(mockNavigate).toHaveBeenCalledWith("/bookings");
  });

  it("handles cancel with optional reason and callback", () => {
    const onDone = vi.fn();
    const { result } = renderHook(() => useBookingActions(baseBooking));
    act(() => {
      result.current.handleCancel("Cliente canceló", onDone);
    });

    const [payload, opts] = mockCancelMutate.mock.calls[0] as [
      { bookingId: string; reason: string | null },
      { onSuccess: () => void },
    ];
    expect(payload).toEqual({ bookingId: "bk-1", reason: "Cliente canceló" });
    opts.onSuccess();
    expect(mockNotifySuccess).toHaveBeenCalledWith("Reserva cancelada");
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it("ignores empty or unchanged status in handleStatusChange", async () => {
    const onSuccess = vi.fn();
    const { result } = renderHook(() => useBookingActions(baseBooking));

    await act(async () => {
      await result.current.handleStatusChange("", onSuccess);
      await result.current.handleStatusChange("confirmed", onSuccess);
    });

    expect(mockCancelMutateAsync).not.toHaveBeenCalled();
    expect(mockUpdateMutateAsync).not.toHaveBeenCalled();
    expect(onSuccess).not.toHaveBeenCalled();
  });

  it("routes cancelled status through cancelBooking.mutateAsync and other statuses through updateBooking", async () => {
    mockCancelMutateAsync.mockResolvedValue(undefined);
    mockUpdateMutateAsync.mockResolvedValue(undefined);
    const onSuccess = vi.fn();
    const { result } = renderHook(() => useBookingActions(baseBooking));

    await act(async () => {
      await result.current.handleStatusChange("cancelled", onSuccess);
    });
    expect(mockCancelMutateAsync).toHaveBeenCalledWith({ bookingId: "bk-1", reason: null });
    expect(mockNotifySuccess).toHaveBeenCalledWith("Estatus cambiado a Cancelada");

    await act(async () => {
      await result.current.handleStatusChange("completed", onSuccess);
    });
    expect(mockUpdateMutateAsync).toHaveBeenCalledWith({
      id: "bk-1",
      status: "completed",
      expectedVersion: 3,
    });
    expect(mockNotifySuccess).toHaveBeenCalledWith("Estatus cambiado a Completada");
    expect(onSuccess).toHaveBeenCalledTimes(2);
  });

  it("silences errors in handleStatusChange without calling onSuccess or notifySuccess", async () => {
    mockUpdateMutateAsync.mockRejectedValue(new Error("conflict"));
    const onSuccess = vi.fn();
    const { result } = renderHook(() => useBookingActions(baseBooking));

    await act(async () => {
      await result.current.handleStatusChange("completed", onSuccess);
    });

    expect(mockNotifySuccess).not.toHaveBeenCalled();
    expect(onSuccess).not.toHaveBeenCalled();
  });

  it("formats newEndDate and invokes extendBooking.mutate when date is provided", () => {
    const onDone = vi.fn();
    const { result } = renderHook(() => useBookingActions(baseBooking));

    act(() => {
      result.current.handleExtend(undefined, onDone);
    });
    expect(mockExtendMutate).not.toHaveBeenCalled();

    act(() => {
      result.current.handleExtend(new Date(2026, 11, 15), onDone);
    });
    const [payload, opts] = mockExtendMutate.mock.calls[0] as [
      { booking_id: string; original_end_date: string; new_end_date: string },
      { onSuccess: () => void },
    ];
    expect(payload).toEqual({
      booking_id: "bk-1",
      original_end_date: "2026-11-30",
      new_end_date: "2026-12-15",
    });
    opts.onSuccess();
    expect(onDone).toHaveBeenCalledTimes(1);
  });
});
