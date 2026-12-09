/**
 * Query key factory para la feature `invoices`.
 *
 * Todos los namespaces derivan de `createEntityKeys` para garantizar una
 * estructura jerárquica consistente (`all` → `list`/`detail`). Las keys
 * especializadas (`withBalance`, `reconciliation`, etc.) extienden la base
 * sin romper el patrón de invalidación por scope.
 */
import { createEntityKeys } from "@/lib/query/createEntityKeys";
export { invoiceKeys } from "@/lib/query/entityKeys";

const paymentBase = createEntityKeys("payments");

export const paymentKeys = {
  ...paymentBase,
  byInvoice: (invoiceId: string) => [...paymentBase.all, invoiceId] as const,
} as const;

const creditNoteBase = createEntityKeys("credit_notes");

export const creditNoteKeys = {
  ...creditNoteBase,
  byInvoice: (invoiceId: string) =>
    [...creditNoteBase.all, "invoice", invoiceId] as const,
} as const;

const collectionNoteBase = createEntityKeys("collection_notes");

export const collectionNoteKeys = {
  ...collectionNoteBase,
  byInvoice: (invoiceId: string) =>
    [...collectionNoteBase.all, invoiceId] as const,
} as const;

const invoiceBookingBase = createEntityKeys("invoice_bookings");

export const invoiceBookingKeys = {
  ...invoiceBookingBase,
  byInvoice: (invoiceId: string) =>
    [...invoiceBookingBase.all, invoiceId] as const,
} as const;
