// Wrapper centralizado del SDK oficial de Facturapi.
// Barrel público estable: reexporta tipos, resolución de credenciales por
// organización y utilidades de transporte/reintento.

export {
  type FacturapiClient,
  FacturapiError,
  type FacturapiMode,
} from "./clientTypes.ts";

export {
  FacturapiConfigError,
  type FacturapiConfigOutcome,
  getFacturapiConfigForOrganization,
  isFacturapiConfigError,
  loadFacturapiConfigOutcome,
} from "./orgCredentials.ts";

export {
  downloadInvoicePdf,
  downloadInvoiceXml,
} from "./downloads.ts";

export {
  binaryToBytes,
  binaryToText,
  cancelInvoiceWithSignal,
  createFacturapiClient,
  createInvoiceWithSignal,
  describeFacturapiError,
  downloadInvoicePdfWithSignal,
  downloadInvoiceXmlWithSignal,
  retrieveInvoiceWithSignal,
  retryOnFacturapi5xx,
  updateInvoiceStatusWithSignal,
} from "./transport.ts";
