import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createQueryWrapper } from "@/test/helpers/queryClient";
import { supplierBillKeys } from "../useSupplierBills";

const { callRpcMock, validateSupplierRepFnMock, notifySuccessMock, notifyWarningMock, notifyErrorMock } = vi.hoisted(
  () => ({
    callRpcMock: vi.fn(),
    validateSupplierRepFnMock: vi.fn(),
    notifySuccessMock: vi.fn(),
    notifyWarningMock: vi.fn(),
    notifyErrorMock: vi.fn(),
  }),
);

vi.mock("@/lib/rpc", () => ({
  callRpc: callRpcMock,
}));

vi.mock("../../lib/supplierRep.functions", () => ({
  validateSupplierRepFn: validateSupplierRepFnMock,
}));

vi.mock("@/lib/ui/appFeedback", () => ({
  notifySuccess: notifySuccessMock,
  notifyWarning: notifyWarningMock,
  notifyError: notifyErrorMock,
}));

import {
  useRejectSupplierRep,
  useResetSupplierRep,
  useUploadSupplierRep,
} from "../useSupplierRepMutations";

describe("useSupplierRepMutations", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("uploads XML + PDF, strips data-URL prefix, and notifies success when pdf_url is returned", async () => {
    validateSupplierRepFnMock.mockResolvedValue({ pdf_url: "https://storage.local/rep.pdf" });
    const { Wrapper, queryClient } = createQueryWrapper();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    const { result } = renderHook(() => useUploadSupplierRep(), { wrapper: Wrapper });
    const xmlFile = new File(["<xml/>"], "rep.xml", { type: "text/xml" });
    const pdfFile = new File(["%PDF"], "rep.pdf", { type: "application/pdf" });

    await act(async () => {
      await result.current.mutateAsync({ paymentId: "pay-1", xmlFile, pdfFile, billId: "bill-1" });
    });

    expect(validateSupplierRepFnMock).toHaveBeenCalledWith({
      data: {
        payment_id: "pay-1",
        xml_base64: Buffer.from("<xml/>").toString("base64"),
        pdf_base64: Buffer.from("%PDF").toString("base64"),
      },
    });
    expect(notifySuccessMock).toHaveBeenCalledWith("REP recibido y validado", {
      description: "El PDF adjunto quedó guardado.",
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: supplierBillKeys.detail("bill-1") });
  });

  it("warns when PDF was provided but pdf_url is missing, and omits bill detail invalidation without billId", async () => {
    validateSupplierRepFnMock.mockResolvedValue({ pdf_url: null });
    const { Wrapper, queryClient } = createQueryWrapper();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    const { result } = renderHook(() => useUploadSupplierRep(), { wrapper: Wrapper });
    const xmlFile = new File(["<xml/>"], "rep.xml", { type: "text/xml" });
    const pdfFile = new File(["%PDF"], "rep.pdf", { type: "application/pdf" });

    await act(async () => {
      await result.current.mutateAsync({ paymentId: "pay-2", xmlFile, pdfFile });
    });

    expect(notifyWarningMock).toHaveBeenCalledWith("XML del REP validado", {
      description: "No se pudo guardar el PDF adjunto.",
    });
    expect(invalidateSpy).not.toHaveBeenCalledWith({ queryKey: supplierBillKeys.detail("bill-1") });
  });

  it("rejects and notifies error when FileReader fails", async () => {
    const originalFileReader = globalThis.FileReader;
    class FailingFileReader {
      result: string | ArrayBuffer | null = null;
      error = new Error("disk read failure");
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      readAsDataURL() {
        this.onerror?.();
      }
    }
    vi.stubGlobal("FileReader", FailingFileReader);

    try {
      const { Wrapper } = createQueryWrapper();
      const { result } = renderHook(() => useUploadSupplierRep(), { wrapper: Wrapper });
      const xmlFile = new File(["<xml/>"], "rep.xml", { type: "text/xml" });

      await expect(
        act(async () => {
          await result.current.mutateAsync({ paymentId: "pay-3", xmlFile });
        }),
      ).rejects.toThrow("disk read failure");
      expect(notifyErrorMock).toHaveBeenCalled();
    } finally {
      vi.stubGlobal("FileReader", originalFileReader);
    }
  });

  it("calls mark_supplier_rep_rejected and reset_supplier_rep_pending RPCs", async () => {
    callRpcMock.mockResolvedValue(null);
    const { Wrapper } = createQueryWrapper();

    const rejectHook = renderHook(() => useRejectSupplierRep(), { wrapper: Wrapper });
    await act(async () => {
      await rejectHook.result.current.mutateAsync({ paymentId: "pay-1", notes: "UUID no coincide", billId: "bill-1" });
    });
    expect(callRpcMock).toHaveBeenCalledWith("mark_supplier_rep_rejected", {
      p_payment_id: "pay-1",
      p_notes: "UUID no coincide",
    });

    const resetHook = renderHook(() => useResetSupplierRep(), { wrapper: Wrapper });
    await act(async () => {
      await resetHook.result.current.mutateAsync({ paymentId: "pay-1", billId: "bill-1" });
    });
    expect(callRpcMock).toHaveBeenCalledWith("reset_supplier_rep_pending", {
      p_payment_id: "pay-1",
    });
  });
});
