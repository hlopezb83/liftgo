import type {
  FacturapiClient,
  FacturapiInvoicesResource,
  FacturapiTransport,
} from "./clientTypes.ts";
import {
  binaryToBytes,
  binaryToText,
  downloadInvoicePdfWithSignal,
  downloadInvoiceXmlWithSignal,
  retryOnFacturapi5xx,
} from "./transport.ts";
import { sdkCallWithTimeout } from "./withTimeout.ts";

type SignalClient =
  | FacturapiClient
  | {
    invoices:
      & Partial<FacturapiInvoicesResource>
      & { client?: FacturapiTransport };
  };

function hasSignalTransport(client: SignalClient): boolean {
  return typeof client.invoices?.client?.request === "function";
}

/** Download XML with per-request timeout, AbortSignal (when supported) and 5xx retries. */
export async function downloadInvoiceXml(
  client: SignalClient,
  invoiceId: string,
): Promise<string> {
  return await binaryToText(
    await retryOnFacturapi5xx(() =>
      sdkCallWithTimeout((signal) => {
        if (hasSignalTransport(client)) {
          return downloadInvoiceXmlWithSignal(client, invoiceId, { signal });
        }
        if (typeof client.invoices.downloadXml !== "function") {
          throw new Error(
            "Facturapi client does not support invoices.downloadXml",
          );
        }
        return client.invoices.downloadXml(invoiceId);
      })
    ),
  );
}

/** Download PDF with per-request timeout, AbortSignal (when supported) and 5xx retries. */
export async function downloadInvoicePdf(
  client: SignalClient,
  invoiceId: string,
): Promise<Uint8Array> {
  return await binaryToBytes(
    await retryOnFacturapi5xx(() =>
      sdkCallWithTimeout((signal) => {
        if (hasSignalTransport(client)) {
          return downloadInvoicePdfWithSignal(client, invoiceId, { signal });
        }
        if (typeof client.invoices.downloadPdf !== "function") {
          throw new Error(
            "Facturapi client does not support invoices.downloadPdf",
          );
        }
        return client.invoices.downloadPdf(invoiceId);
      })
    ),
  );
}
