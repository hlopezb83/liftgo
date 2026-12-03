import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ForkliftFormData } from "../../../lib/forkliftFormSchema";

const mockNavigate = vi.fn();
const mockNotifyError = vi.fn();
const mockNotifySuccess = vi.fn();
const mockCreateMutate = vi.fn();
const mockUpdateMutate = vi.fn();
const mockValidateUniqueness = vi.fn();
const mockResolveModel = vi.fn();
const mockBuildPayload = vi.fn();

let mockCreatePending = false;
let mockUpdatePending = false;
let mockForkliftsData: Array<{ id: string }> = [{ id: "fk-1" }, { id: "fk-2" }];

vi.mock("@/hooks/useNavigateTransition", () => ({
  useNavigateTransition: () => mockNavigate,
}));

vi.mock("@/lib/ui/appFeedback", () => ({
  notifyError: (...args: unknown[]) => mockNotifyError(...args),
  notifySuccess: (...args: unknown[]) => mockNotifySuccess(...args),
}));

vi.mock("../../forklifts/useForklifts", () => ({
  useCreateForklift: () => ({ mutate: mockCreateMutate, isPending: mockCreatePending }),
  useUpdateForklift: () => ({ mutate: mockUpdateMutate, isPending: mockUpdatePending }),
  useForklifts: () => ({ data: mockForkliftsData }),
}));

vi.mock("../../../lib/forkliftPayload", () => ({
  validateForkliftUniqueness: (...args: unknown[]) => mockValidateUniqueness(...args),
  resolveEquipmentModelIdForSave: (...args: unknown[]) => mockResolveModel(...args),
  buildForkliftPayload: (...args: unknown[]) => mockBuildPayload(...args),
}));

import { useForkliftFormSubmit } from "../useForkliftFormSubmit";

const sampleValues = {
  code: "MT-01",
  serial_number: "SN-100",
} as unknown as ForkliftFormData;

describe("useForkliftFormSubmit", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCreatePending = false;
    mockUpdatePending = false;
    mockForkliftsData = [{ id: "fk-1" }, { id: "fk-2" }];
    mockValidateUniqueness.mockReturnValue(null);
    mockResolveModel.mockReturnValue({ ok: true, id: "model-1" });
    mockBuildPayload.mockReturnValue({ code: "MT-01", equipment_model_id: "model-1" });
  });

  it("aborts submit when create or update is already pending", () => {
    mockCreatePending = true;
    const onSaved = vi.fn();
    const { result } = renderHook(() =>
      useForkliftFormSubmit({ isEdit: false, onSaved }),
    );

    act(() => {
      result.current.onSubmit(sampleValues);
    });

    expect(result.current.isPending).toBe(true);
    expect(mockValidateUniqueness).not.toHaveBeenCalled();
    expect(mockCreateMutate).not.toHaveBeenCalled();
  });

  it("requires expectedUpdatedAt when editing", () => {
    const onSaved = vi.fn();
    const { result } = renderHook(() =>
      useForkliftFormSubmit({ id: "fk-1", isEdit: true, expectedUpdatedAt: null, onSaved }),
    );

    act(() => {
      result.current.onSubmit(sampleValues);
    });

    expect(mockNotifyError).toHaveBeenCalledWith({
      error: expect.objectContaining({
        message: "Espera a que cargue el equipo antes de guardar.",
      }),
    });
    expect(mockUpdateMutate).not.toHaveBeenCalled();
  });

  it("stops and notifies when uniqueness validation or model resolution fails", () => {
    mockValidateUniqueness.mockReturnValueOnce(new Error("Código duplicado"));
    const onSaved = vi.fn();
    const { result } = renderHook(() =>
      useForkliftFormSubmit({ id: "fk-1", isEdit: false, onSaved }),
    );

    act(() => {
      result.current.onSubmit(sampleValues);
    });
    expect(mockValidateUniqueness).toHaveBeenCalledWith({
      form: sampleValues,
      others: [{ id: "fk-2" }],
    });
    expect(mockNotifyError).toHaveBeenCalledWith({
      error: expect.objectContaining({ message: "Código duplicado" }),
    });

    mockResolveModel.mockReturnValueOnce({ ok: false });
    act(() => {
      result.current.onSubmit(sampleValues);
    });
    expect(mockNotifyError).toHaveBeenLastCalledWith({
      error: expect.objectContaining({
        message: "Selecciona un modelo habilitado y vuelve a intentar",
      }),
    });
  });

  it("creates forklift, calls onSaved, notifies, and navigates to /fleet", () => {
    const onSaved = vi.fn();
    const { result } = renderHook(() =>
      useForkliftFormSubmit({ isEdit: false, onSaved }),
    );

    act(() => {
      result.current.onSubmit(sampleValues);
    });

    const [payload, opts] = mockCreateMutate.mock.calls[0] as [
      Record<string, unknown>,
      { onSuccess: () => void },
    ];
    expect(payload).toEqual({ code: "MT-01", equipment_model_id: "model-1" });
    opts.onSuccess();
    expect(onSaved).toHaveBeenCalledWith(sampleValues);
    expect(mockNotifySuccess).toHaveBeenCalledWith("Montacargas agregado");
    expect(mockNavigate).toHaveBeenCalledWith("/fleet");
  });

  it("updates forklift with expectedUpdatedAt, calls onSaved, notifies, and navigates to /fleet/:id", () => {
    const onSaved = vi.fn();
    const { result } = renderHook(() =>
      useForkliftFormSubmit({
        id: "fk-1",
        isEdit: true,
        expectedUpdatedAt: "2026-11-01T00:00:00Z",
        onSaved,
      }),
    );

    act(() => {
      result.current.onSubmit(sampleValues);
    });

    const [payload, opts] = mockUpdateMutate.mock.calls[0] as [
      Record<string, unknown>,
      { onSuccess: () => void },
    ];
    expect(payload).toEqual({
      id: "fk-1",
      expectedUpdatedAt: "2026-11-01T00:00:00Z",
      code: "MT-01",
      equipment_model_id: "model-1",
    });
    opts.onSuccess();
    expect(onSaved).toHaveBeenCalledWith(sampleValues);
    expect(mockNotifySuccess).toHaveBeenCalledWith("Montacargas actualizado");
    expect(mockNavigate).toHaveBeenCalledWith("/fleet/fk-1");
  });
});
