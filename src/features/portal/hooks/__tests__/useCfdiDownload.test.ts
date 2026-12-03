import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mockDownloadCfdiBlob = vi.fn();
const mockNotifyError = vi.fn();

vi.mock("@/features/invoices", () => ({
  downloadCfdiBlob: (...args: unknown[]) => mockDownloadCfdiBlob(...args),
}));

vi.mock("@/lib/ui/appFeedback", () => ({
  notifyError: (...args: unknown[]) => mockNotifyError(...args),
}));

import { useCfdiDownload } from "../useCfdiDownload";

describe("useCfdiDownload", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("does nothing when invoice is undefined or cfdi_uuid is null", async () => {
    const { result: r1 } = renderHook(() => useCfdiDownload(undefined));
    await act(async () => {
      await r1.current.download("pdf");
    });
    expect(mockDownloadCfdiBlob).not.toHaveBeenCalled();

    const { result: r2 } = renderHook(() =>
      useCfdiDownload({ id: "inv-1", invoice_number: "FAC-1", cfdi_uuid: null }),
    );
    await act(async () => {
      await r2.current.download("xml");
    });
    expect(mockDownloadCfdiBlob).not.toHaveBeenCalled();
  });

  it("downloads PDF/XML with expected filename and resets downloading state", async () => {
    let resolveDownload!: () => void;
    mockDownloadCfdiBlob.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          resolveDownload = resolve;
        }),
    );

    const { result } = renderHook(() =>
      useCfdiDownload({ id: "inv-2", invoice_number: "FAC-200", cfdi_uuid: "uuid-123" }),
    );
    expect(result.current.downloading).toBeNull();

    let downloadPromise!: Promise<void>;
    act(() => {
      downloadPromise = result.current.download("pdf");
    });
    expect(result.current.downloading).toBe("pdf");
    expect(mockDownloadCfdiBlob).toHaveBeenCalledWith(
      { invoice_id: "inv-2" },
      "pdf",
      "FAC-200.pdf",
    );

    await act(async () => {
      resolveDownload();
      await downloadPromise;
    });
    expect(result.current.downloading).toBeNull();
  });

  it("notifies error and clears downloading state when download fails", async () => {
    const err = new Error("network failure");
    mockDownloadCfdiBlob.mockRejectedValue(err);

    const { result } = renderHook(() =>
      useCfdiDownload({ id: "inv-3", invoice_number: "FAC-300", cfdi_uuid: "uuid-456" }),
    );

    await act(async () => {
      await result.current.download("xml");
    });

    expect(mockNotifyError).toHaveBeenCalledWith({
      error: err,
      message: "No se pudo descargar el XML SAT",
    });
    expect(result.current.downloading).toBeNull();
  });
});
