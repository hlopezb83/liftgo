import { describe, expect, it, vi } from "vitest";
import type { AdminClient } from "@/lib/server/adminGuards.server";

const mockCaptureServerError = vi.hoisted(() => vi.fn());
vi.mock("@/lib/observability/serverSentry.server", () => ({
  captureServerError: mockCaptureServerError,
}));

import { recordRepActivity } from "../supplierRep.data.server";
import { uploadRepFiles } from "../supplierRep.storage.server";

describe("supplierRep server Sentry capture", () => {
  it("captures swallowed activity_feed insert { error }", async () => {
    mockCaptureServerError.mockClear();
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const insertErr = { code: "42501", message: "insert failed" };
    const supabase = {
      from: () => ({ insert: async () => ({ error: insertErr }) }),
    } as unknown as AdminClient;
    try {
      await expect(
        recordRepActivity(supabase, {
          paymentId: "pay-1",
          organizationId: "org-1",
          repUuid: "rep-uuid",
          billUuid: "bill-uuid",
          userId: "user-1",
        }),
      ).resolves.toBeUndefined();
      expect(mockCaptureServerError).toHaveBeenCalledWith(insertErr, {
        source: "validate-supplier-rep.activity_feed",
      });
    } finally {
      errSpy.mockRestore();
    }
  });

  it("captures swallowed PDF upload { error } and returns pdfPath: null", async () => {
    mockCaptureServerError.mockClear();
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const pdfErr = { message: "bucket quota exceeded" };
    const upload = vi.fn()
      .mockResolvedValueOnce({ error: null })
      .mockResolvedValueOnce({ error: pdfErr });
    const supabase = {
      storage: { from: () => ({ upload }) },
    } as unknown as AdminClient;
    try {
      const orgId = "11111111-1111-4111-8111-111111111111";
      const result = await uploadRepFiles(
        supabase,
        orgId,
        "22222222-2222-4222-8222-222222222222",
        "33333333-3333-4333-8333-333333333333",
        "<xml/>",
        "JVBERi0xLjQK",
      );
      expect(result.xmlPath).toContain("supplier-rep/22222222-2222-4222-8222-222222222222/33333333-3333-4333-8333-333333333333.xml");
      expect(result.pdfPath).toBeNull();
      expect(mockCaptureServerError).toHaveBeenCalledWith(pdfErr, {
        source: "validate-supplier-rep.pdfUpload",
      });
    } finally {
      errSpy.mockRestore();
    }
  });
});
