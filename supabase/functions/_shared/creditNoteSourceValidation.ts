import {
  type CreditNoteLine,
  failCreditNoteValidation,
  presentFiniteNumber,
  type SourceBoundCreditNoteLine,
  validateCreditNoteLine,
  type ValidationFailure,
} from "./creditNoteLineValidation.ts";
import { fromCents, toCents } from "./money.ts";

export type CreditNoteSourceValidation =
  | {
    ok: true;
    lines: SourceBoundCreditNoteLine[];
    subtotal: number;
    taxAmount: number;
    total: number;
  }
  | ValidationFailure;

function verifyPersistedTotals(
  creditNote: Record<string, unknown>,
  subtotal: number,
  taxAmount: number,
  total: number,
): ValidationFailure | null {
  const persistedTotals: Array<[string, unknown, number]> = [
    ["subtotal", creditNote.subtotal, subtotal],
    ["IVA", creditNote.tax_amount, taxAmount],
    ["total", creditNote.total, total],
  ];
  const mismatch = persistedTotals.find(([, stored, canonical]) => {
    const storedNumber = presentFiniteNumber(stored);
    return storedNumber === null ||
      toCents(storedNumber) !== toCents(canonical);
  });
  if (!mismatch) return null;
  const [field, stored, canonical] = mismatch;
  return failCreditNoteValidation(
    "CREDIT_NOTE_TOTALS_MISMATCH",
    `El ${field} guardado en la nota de crédito (${
      String(stored)
    }) no coincide con el cálculo de la factura origen (${
      canonical.toFixed(2)
    }). Recrea el borrador antes de timbrar.`,
    true,
  );
}

/**
 * Liga cada partida de una nota de crédito con una única partida de su factura
 * timbrada y deriva de ella identidad fiscal, descuento e impuestos. Los
 * importes guardados en el borrador sólo se aceptan si cuadran, al centavo,
 * con el cálculo canónico.
 */
export function validateCreditNoteSourceLines(
  creditNote: Record<string, unknown>,
  sourceInvoice: Record<string, unknown>,
): CreditNoteSourceValidation {
  const selectedLines = Array.isArray(creditNote.line_items)
    ? (creditNote.line_items as CreditNoteLine[])
    : [];
  const sourceLines = Array.isArray(sourceInvoice.line_items)
    ? (sourceInvoice.line_items as CreditNoteLine[])
    : [];

  if (selectedLines.length === 0) {
    return failCreditNoteValidation(
      "INVALID_CREDIT_NOTE_LINE",
      "La nota de crédito no contiene partidas acreditables. Recrea el borrador antes de timbrar.",
      true,
    );
  }

  const sourceTaxRate = sourceInvoice.tax_rate == null
    ? 16
    : presentFiniteNumber(sourceInvoice.tax_rate);
  if (sourceTaxRate === null || sourceTaxRate < 0 || sourceTaxRate > 100) {
    return failCreditNoteValidation(
      "INVALID_CREDIT_NOTE_LINE",
      "La factura origen no contiene una tasa de IVA válida; no es seguro timbrar la nota de crédito.",
    );
  }

  const seenSourceIndexes = new Set<number>();
  const boundLines: SourceBoundCreditNoteLine[] = [];
  let subtotalCents = 0;
  let taxCents = 0;

  for (let lineIndex = 0; lineIndex < selectedLines.length; lineIndex += 1) {
    const lineOutcome = validateCreditNoteLine(
      selectedLines[lineIndex],
      lineIndex,
      sourceLines,
      seenSourceIndexes,
      sourceTaxRate,
    );
    if (!lineOutcome.ok) return lineOutcome;
    subtotalCents += lineOutcome.subtotalCents;
    taxCents += lineOutcome.taxCents;
    boundLines.push(lineOutcome.boundLine);
  }

  const subtotal = fromCents(subtotalCents);
  const taxAmount = fromCents(taxCents);
  const total = fromCents(subtotalCents + taxCents);
  const totalsError = verifyPersistedTotals(
    creditNote,
    subtotal,
    taxAmount,
    total,
  );
  if (totalsError) return totalsError;

  return { ok: true, lines: boundLines, subtotal, taxAmount, total };
}
