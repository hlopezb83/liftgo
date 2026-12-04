import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { UseFormReturn } from "react-hook-form";
import type { InvoiceFormValues } from "../../../lib/invoiceFormSchema";

const { notifyValidationMock, applySelectedCustomerMock } = vi.hoisted(() => ({
  notifyValidationMock: vi.fn(),
  applySelectedCustomerMock: vi.fn(),
}));

vi.mock("@/lib/ui/appFeedback", () => ({
  notifyValidation: notifyValidationMock,
}));

vi.mock("../bookingRentalLines", () => ({
  applySelectedCustomer: applySelectedCustomerMock,
}));

import { useDetachedCustomerSelection } from "../useDetachedCustomerSelection";

function makeFormState(initial: Partial<Record<string, unknown>> = {}) {
  const store: Record<string, unknown> = {
    customerId: "cust-1",
    bookingIds: ["bk-1"],
    bookingId: "bk-1",
    ...initial,
  };
  const setValue = vi.fn((key: string, value: unknown) => {
    store[key] = value;
  });
  const getValues = vi.fn((key?: string) => (key ? store[key] : store));
  return {
    form: { setValue, getValues } as unknown as UseFormReturn<InvoiceFormValues>,
    store,
    setValue,
  };
}

const CUSTOMERS = [
  { id: "cust-1", name: "Cliente Uno" },
  { id: "cust-2", name: "Cliente Dos" },
];

const BOOKINGS = [
  { id: "bk-1", forklift_id: "fk-1", customer_id: "cust-1", start_date: "2026-05-01", end_date: "2026-05-31" },
];

describe("useDetachedCustomerSelection", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("detaches incompatible bookings on customer switch and restores them if returning to original customer", () => {
    const { form, store } = makeFormState();
    const { result } = renderHook(() => useDetachedCustomerSelection(form, CUSTOMERS, BOOKINGS));

    act(() => {
      result.current.handleCustomerSelect("cust-2");
    });

    expect(store.bookingIds).toEqual([]);
    expect(store.bookingId).toBe("");
    expect(result.current.chargeSelectionError).toContain("Selecciona el cliente anterior");
    expect(notifyValidationMock).toHaveBeenCalledTimes(1);
    expect(applySelectedCustomerMock).toHaveBeenCalledWith(form, CUSTOMERS, "cust-2", undefined);

    act(() => {
      result.current.handleCustomerSelect("cust-1");
    });

    expect(store.bookingIds).toEqual(["bk-1"]);
    expect(store.bookingId).toBe("bk-1");
    expect(result.current.chargeSelectionError).toBeNull();
  });

  it("manages request lifecycle, cancels stale errors, and invalidates on unmount", () => {
    const { form } = makeFormState();
    const { result, unmount } = renderHook(() => useDetachedCustomerSelection(form, CUSTOMERS, BOOKINGS));

    let req1 = 0;
    act(() => {
      const next = result.current.beginSelectionRequest(["bk-1"]);
      if (next === null) throw new Error("expected req1");
      req1 = next;
    });
    expect(result.current.isLoadingCharges).toBe(true);
    expect(result.current.getRetrySelectionIds()).toEqual(["bk-1"]);

    act(() => {
      result.current.handleCustomerSelect("cust-2");
    });
    expect(result.current.isCurrentRequest(req1)).toBe(false);
    expect(result.current.beginSelectionRequest([])).toBeNull();

    let req2 = 0;
    act(() => {
      const next = result.current.beginSelectionRequest(["bk-2"]);
      if (next === null) throw new Error("expected req2");
      req2 = next;
    });
    act(() => {
      result.current.failSelectionRequest(req1, new Error("stale"));
    });
    expect(notifyValidationMock).toHaveBeenCalledTimes(1);

    act(() => {
      result.current.failSelectionRequest(req2, "unexpected");
      result.current.finishSelectionRequest(req2);
    });
    expect(result.current.chargeSelectionError).toBe("No se pudieron recuperar los precios pactados.");
    expect(result.current.isLoadingCharges).toBe(false);

    act(() => {
      result.current.completeSelectionSuccess();
    });
    expect(result.current.chargeSelectionError).toBeNull();

    unmount();
    expect(result.current.isCurrentRequest(req2)).toBe(false);
  });
});
