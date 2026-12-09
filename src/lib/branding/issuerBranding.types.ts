/**
 * Contratos puros (sin dependencias de servidor ni de runtime de consultas)
 * para la resolución de marca y emisor de documentos.
 */

/** Tipos de documento que pueden pedir emisor, con su tabla propietaria. */
export const ISSUER_DOCUMENT_TABLES = {
  invoice: "invoices",
  credit_note: "credit_notes",
  payment: "payments",
  contract: "contracts",
  quote: "quotes",
  customer: "customers",
  booking: "bookings",
} as const;

export type IssuerDocumentType = keyof typeof ISSUER_DOCUMENT_TABLES;

export interface IssuerDocumentRef {
  type: IssuerDocumentType;
  id: string;
}

export interface IssuerBranding {
  organizationId: string;
  razon_social: string;
  rfc: string;
  regimen_fiscal: string;
  lugar_expedicion: string;
  /** Indicador existente (test/live). No es un secreto fiscal. */
  facturapi_mode: string | null;
}

export type IssuerBrandingUnavailableReason =
  | "no_organization"
  | "document_not_found"
  | "document_forbidden"
  | "settings_missing"
  | "settings_ambiguous";

export type IssuerBrandingResult =
  | { status: "ready"; branding: IssuerBranding }
  | { status: "unavailable"; reason: IssuerBrandingUnavailableReason };

interface QueryResult<T> {
  data: T[] | null;
  error: { message: string } | null;
}

type Row = Record<string, unknown>;

/** Contrato mínimo del cliente Supabase (permite pruebas sin red). */
export interface IssuerBrandingClient {
  from(table: string): {
    select(columns: string): {
      eq(
        column: string,
        value: string,
      ): {
        limit(count: number): PromiseLike<QueryResult<Row>>;
      };
    };
  };
}
