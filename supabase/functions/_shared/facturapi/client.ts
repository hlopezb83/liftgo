// Wrapper centralizado del SDK oficial de Facturapi.
// Barrel público estable: reexporta tipos, resolución de credenciales por
// organización y utilidades de transporte/reintento.

export {
  Facturapi,
  type FacturapiClient,
  type FacturapiConstructor,
  FacturapiError,
  type FacturapiErrorConstructor,
  type FacturapiInvoiceListResult,
  type FacturapiInvoiceResult,
  type FacturapiInvoicesResource,
  type FacturapiMode,
  type FacturapiSdkClient,
  type FacturapiSdkInvoicesResource,
  type FacturapiTransport,
  type FacturapiWebhooksResource,
  type SupabaseAdminClient,
} from "./clientTypes.ts";

export {
  type FacturapiConfig,
  FacturapiConfigError,
  type FacturapiConfigErrorCode,
  type FacturapiConfigOutcome,
  getFacturapiConfigForOrganization,
  isFacturapiConfigError,
  isSoleLegacyOrganization,
  loadFacturapiConfigOutcome,
  type OrgFacturapiConfig,
  readSoleLegacyOrganizationStrict,
  resolveFacturapiKey,
  type ResolveKeyInput,
} from "./orgCredentials.ts";

export {
  binaryToBytes,
  binaryToText,
  cancelInvoiceWithSignal,
  createFacturapiClient,
  createInvoiceWithSignal,
  describeFacturapiError,
  downloadInvoicePdfWithSignal,
  retrieveInvoiceWithSignal,
  retryOnFacturapi5xx,
  updateInvoiceStatusWithSignal,
} from "./transport.ts";
