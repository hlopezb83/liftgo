import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createDriver: vi.fn(),
  updateDriver: vi.fn(),
  createMechanic: vi.fn(),
  updateMechanic: vi.fn(),
  notifySuccess: vi.fn(),
  notifyValidation: vi.fn(),
}));

vi.mock("@/features/fleet", () => ({
  useDrivers: () => ({ data: [], isLoading: false, isError: false, refetch: vi.fn() }),
  useCreateDriver: () => ({ mutate: mocks.createDriver, isPending: false }),
  useUpdateDriver: () => ({ mutate: mocks.updateDriver, isPending: false }),
  useDeleteDriver: () => ({ mutate: vi.fn(), isPending: false }),
}));

vi.mock("@/features/maintenance", () => ({
  useMechanics: () => ({ data: [], isLoading: false, isError: false, refetch: vi.fn() }),
  useCreateMechanic: () => ({ mutate: mocks.createMechanic, isPending: false }),
  useUpdateMechanic: () => ({ mutate: mocks.updateMechanic, isPending: false }),
  useDeleteMechanic: () => ({ mutate: vi.fn(), isPending: false }),
}));

vi.mock("@/lib/ui/appFeedback", () => ({
  notifySuccess: mocks.notifySuccess,
  notifyValidation: mocks.notifyValidation,
}));

import { useDriversTab } from "../useDriversTab";
import { useMechanicsTab } from "../useMechanicsTab";

beforeEach(() => {
  vi.clearAllMocks();
});

describe("useDriversTab & useMechanicsTab (RHF + typedZodResolver)", () => {
  it("useDriversTab valida nombre/correo y envía payload limpio", async () => {
    const { result } = renderHook(() => useDriversTab(true));

    act(() => result.current.openNew());
    act(() => result.current.handleSubmit());
    await waitFor(() => expect(mocks.notifyValidation).toHaveBeenCalledWith({ message: "El nombre es requerido" }));
    expect(mocks.createDriver).not.toHaveBeenCalled();

    act(() => {
      result.current.setField("name", "  Carlos Ruiz  ");
      result.current.setField("email", "bad");
    });
    expect(result.current.isDirty).toBe(true);
    act(() => result.current.handleSubmit());
    await waitFor(() => expect(mocks.notifyValidation).toHaveBeenCalledWith({ message: "Correo inválido" }));

    act(() => result.current.setField("email", "carlos@liftgo.mx"));
    act(() => result.current.handleSubmit());
    await waitFor(() =>
      expect(mocks.createDriver).toHaveBeenCalledWith(
        {
          name: "Carlos Ruiz",
          phone: null,
          email: "carlos@liftgo.mx",
          license_number: null,
          is_active: true,
          notes: null,
        },
        expect.any(Object),
      ),
    );
  });

  it("useMechanicsTab valida nombre requerido y crea mecánico", async () => {
    const { result } = renderHook(() => useMechanicsTab(true));

    act(() => result.current.openNew());
    act(() => result.current.handleSubmit());
    await waitFor(() => expect(mocks.notifyValidation).toHaveBeenCalledWith({ message: "El nombre es requerido" }));
    expect(mocks.createMechanic).not.toHaveBeenCalled();

    act(() => result.current.setField("name", "Pedro Gómez"));
    expect(result.current.isDirty).toBe(true);
    act(() => result.current.handleSubmit());
    await waitFor(() =>
      expect(mocks.createMechanic).toHaveBeenCalledWith(
        {
          name: "Pedro Gómez",
          phone: null,
          email: null,
          specialization: null,
          is_active: true,
          notes: null,
        },
        expect.any(Object),
      ),
    );
  });
});
