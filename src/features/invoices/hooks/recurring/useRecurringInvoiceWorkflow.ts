import { useState } from "react";
import { notifySuccess } from "@/lib/ui/appFeedback";
import { useGenerateRecurringInvoices } from "./useGenerateRecurringInvoices";
import { usePreviewRecurringInvoices, type RecurringPreviewLine, type RecurringPreviewScope } from "./usePreviewRecurringInvoices";

export type RecurringBookingDetails = Pick<RecurringPreviewLine, "bookingId" | "bookingCode" | "customerName">;

export function useRecurringInvoiceWorkflow(setPreviewOpen: (o: boolean) => void, setResultOpen: (o: boolean) => void) {
  const generateRecurring = useGenerateRecurringInvoices({ onShowDetails: () => setResultOpen(true) });
  const previewRecurring = usePreviewRecurringInvoices();
  const [resultBookingDetails, setResultBookingDetails] = useState<RecurringBookingDetails[]>([]);

  const openPreview = () => {
    setPreviewOpen(true);
    previewRecurring.mutate();
  };

  const handleConfirm = (
    selections: Array<{ bookingId: string; periodStart: string; expectedFingerprint?: string }>,
    allowStaleRate = false,
    scope: RecurringPreviewScope = { includeFuturePeriods: false },
  ) => {
    const request = { selections, allowStaleRate, ...scope };
    // Keep this result's labels even after another preview is opened or canceled.
    const bookingDetails = previewRecurring.data?.lines.map(({ bookingId, bookingCode, customerName }) => ({
      bookingId, bookingCode, customerName,
    })) ?? [];
    generateRecurring.mutate(request, {
      onSuccess: (data) => {
        setResultBookingDetails(bookingDetails);
        setPreviewOpen(false);
        setResultOpen(true);
        const count = data?.invoicesCreated ?? 0;
        const failedCount = data?.failed?.length ?? 0;
        if (count > 0) {
          notifySuccess(`${count} factura${count === 1 ? "" : "s"} generada${count === 1 ? "" : "s"}`, {
            description: failedCount > 0 ? `${failedCount} fallida${failedCount === 1 ? "" : "s"}.` : "Borradores creados.",
          });
        }
      },
    });
  };

  const handleRetry = () => {
    // A failed booking may also own a successfully generated period. Never
    // replay a partially consumed selection or its now-stale fingerprints.
    setResultOpen(false);
    openPreview();
  };

  return { generateRecurring, previewRecurring, resultBookingDetails, openPreview, handleConfirm, handleRetry };
}
