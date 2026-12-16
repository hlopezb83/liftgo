import { createClientOnlyFn } from "@tanstack/react-start";
import { useEntityMutation } from "@/hooks/useEntityMutation";
import { callRpc } from "@/lib/rpc";
import { paymentBatchExportRows, paymentBatchSnapshotSchema } from "../lib/paymentBatchSnapshot";
import type { PaymentExportRow } from "../lib/buildPaymentsXlsx";

const downloadPaymentsXlsxClient = createClientOnlyFn(async (rows: PaymentExportRow[], batchId?: string) => {
  const { downloadPaymentsXlsx } = await import("../lib/buildPaymentsXlsx");
  return downloadPaymentsXlsx(rows, batchId);
});

async function downloadPaymentBatch(batchId: string): Promise<string> {
  const snapshot = paymentBatchSnapshotSchema.parse(
    await callRpc<unknown>("get_supplier_payment_batch_snapshot", { p_batch_id: batchId }),
  );
  if (snapshot.id !== batchId) throw new Error("El lote recibido no corresponde a la descarga.");
  return downloadPaymentsXlsxClient(paymentBatchExportRows(snapshot), snapshot.id);
}

export function useDownloadPaymentBatch() {
  return useEntityMutation({
    mutationFn: downloadPaymentBatch,
    successMsg: "Archivo del lote descargado",
    errorTitle: "No se pudo descargar el lote",
    errorMessage: "El lote sigue guardado. Reintenta la descarga desde el historial.",
  });
}

