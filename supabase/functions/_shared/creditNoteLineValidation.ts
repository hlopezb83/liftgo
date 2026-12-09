import { creditNoteDiscountForSelection } from "./creditNoteDiscount.ts";
import { roundMoney, toCents } from "./money.ts";

export type CreditNoteLine = {
  description?: unknown;
  quantity?: unknown;
  unit_price?: unknown;
  product_key?: unknown;
  clave_prod_serv?: unknown;
  clave_unidad?: unknown;
  unit_key?: unknown;
  objeto_imp?: unknown;
  tax_rate?: unknown;
  discount?: unknown;
  discount_type?: unknown;
  source_line_index?: unknown;
};

export type SourceBoundCreditNoteLine = {
  sourceLineIndex: number;
  description: string;
  productKey: string;
  unitKey: string;
  objetoImp: string;
  taxRatePct: number;
  quantity: number;
  unitPrice: number;
  discountAmount: number;
};

export type ValidationFailure = {
  ok: false;
  code:
    | "CREDIT_NOTE_RECREATE_REQUIRED"
    | "INVALID_SOURCE_LINE_INDEX"
    | "DUPLICATE_SOURCE_LINE_INDEX"
    | "INVALID_CREDIT_NOTE_LINE"
    | "CREDIT_NOTE_LINE_EXCEEDS_SOURCE"
    | "CREDIT_NOTE_TOTALS_MISMATCH";
  message: string;
  recreateRequired: boolean;
};

export function failCreditNoteValidation(
  code: ValidationFailure["code"],
  message: string,
  recreateRequired = false,
): ValidationFailure {
  return { ok: false, code, message, recreateRequired };
}

export function presentFiniteNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function sourceString(value: unknown, fallback: string): string {
  return typeof value === "string" && value.trim() ? value.trim() : fallback;
}

function grossAmount(unitPrice: number, quantity: number): number {
  return roundMoney(roundMoney(unitPrice) * quantity);
}

function resolveSourceLineIndex(
  selected: CreditNoteLine,
  lineIndex: number,
  sourceLength: number,
  seenSourceIndexes: Set<number>,
): { ok: true; index: number } | ValidationFailure {
  if (
    selected.source_line_index === null ||
    selected.source_line_index === undefined
  ) {
    return failCreditNoteValidation(
      "CREDIT_NOTE_RECREATE_REQUIRED",
      "Este borrador es anterior al vínculo seguro de partidas (falta source_line_index). Elimínalo y crea de nuevo la nota de crédito antes de timbrar.",
      true,
    );
  }
  if (!Number.isInteger(selected.source_line_index)) {
    return failCreditNoteValidation(
      "INVALID_SOURCE_LINE_INDEX",
      `La partida ${
        lineIndex + 1
      } tiene un source_line_index inválido. Recrea el borrador antes de timbrar.`,
      true,
    );
  }
  const sourceLineIndex = Number(selected.source_line_index);
  if (sourceLineIndex < 0 || sourceLineIndex >= sourceLength) {
    return failCreditNoteValidation(
      "INVALID_SOURCE_LINE_INDEX",
      `La partida ${
        lineIndex + 1
      } no corresponde a una partida de la factura origen. Recrea el borrador antes de timbrar.`,
      true,
    );
  }
  if (seenSourceIndexes.has(sourceLineIndex)) {
    return failCreditNoteValidation(
      "DUPLICATE_SOURCE_LINE_INDEX",
      `La partida origen ${
        sourceLineIndex + 1
      } aparece más de una vez en la nota de crédito.`,
    );
  }
  seenSourceIndexes.add(sourceLineIndex);
  return { ok: true, index: sourceLineIndex };
}

function resolveLineQuantities(
  selected: CreditNoteLine,
  source: CreditNoteLine,
  lineIndex: number,
): {
  ok: true;
  quantity: number;
  canonicalUnitPrice: number;
  selectedGross: number;
  originalGross: number;
} | ValidationFailure {
  const quantity = presentFiniteNumber(selected.quantity);
  const unitPrice = presentFiniteNumber(selected.unit_price);
  const sourceQuantity = presentFiniteNumber(source.quantity);
  const sourceUnitPrice = presentFiniteNumber(source.unit_price);
  if (
    quantity === null || quantity <= 0 ||
    unitPrice === null || unitPrice <= 0 ||
    sourceQuantity === null || sourceQuantity <= 0 ||
    sourceUnitPrice === null || sourceUnitPrice <= 0
  ) {
    return failCreditNoteValidation(
      "INVALID_CREDIT_NOTE_LINE",
      `La partida ${lineIndex + 1} contiene cantidad o precio inválido.`,
    );
  }
  if (quantity > sourceQuantity || unitPrice > sourceUnitPrice) {
    return failCreditNoteValidation(
      "CREDIT_NOTE_LINE_EXCEEDS_SOURCE",
      `La partida ${
        lineIndex + 1
      } excede la cantidad o el precio unitario de la factura origen.`,
    );
  }
  const canonicalUnitPrice = roundMoney(unitPrice);
  const selectedGross = grossAmount(canonicalUnitPrice, quantity);
  const originalGross = grossAmount(sourceUnitPrice, sourceQuantity);
  if (canonicalUnitPrice <= 0 || selectedGross <= 0 || originalGross <= 0) {
    return failCreditNoteValidation(
      "INVALID_CREDIT_NOTE_LINE",
      `La partida ${lineIndex + 1} no produce un importe acreditable positivo.`,
    );
  }
  return {
    ok: true,
    quantity,
    canonicalUnitPrice,
    selectedGross,
    originalGross,
  };
}

function computeBoundLineTotals(
  source: CreditNoteLine,
  sourceLineIndex: number,
  amounts: {
    quantity: number;
    canonicalUnitPrice: number;
    selectedGross: number;
    originalGross: number;
  },
  sourceTaxRate: number,
): {
  ok: true;
  boundLine: SourceBoundCreditNoteLine;
  subtotalCents: number;
  taxCents: number;
} | ValidationFailure {
  const discountType = source.discount_type === "$" ? "$" : "%";
  const sourceDiscount = presentFiniteNumber(source.discount) ?? 0;
  if (sourceDiscount < 0) {
    return failCreditNoteValidation(
      "INVALID_CREDIT_NOTE_LINE",
      `La partida origen ${
        sourceLineIndex + 1
      } contiene un descuento inválido.`,
    );
  }
  const normalizedDiscount = creditNoteDiscountForSelection({
    originalGross: amounts.originalGross,
    selectedGross: amounts.selectedGross,
    originalDiscount: sourceDiscount,
    discountType,
  });
  const discountAmount = discountType === "$"
    ? roundMoney(normalizedDiscount)
    : roundMoney((amounts.selectedGross * normalizedDiscount) / 100);
  const lineSubtotal = roundMoney(
    Math.max(0, amounts.selectedGross - discountAmount),
  );

  const sourceLineRate = source.tax_rate == null
    ? sourceTaxRate
    : presentFiniteNumber(source.tax_rate);
  if (sourceLineRate === null || sourceLineRate < 0 || sourceLineRate > 100) {
    return failCreditNoteValidation(
      "INVALID_CREDIT_NOTE_LINE",
      `La partida origen ${
        sourceLineIndex + 1
      } contiene una tasa de IVA inválida.`,
    );
  }
  const objetoImp = sourceString(source.objeto_imp, "02");
  const lineTax = objetoImp === "01"
    ? 0
    : roundMoney((lineSubtotal * sourceLineRate) / 100);

  return {
    ok: true,
    subtotalCents: toCents(lineSubtotal),
    taxCents: toCents(lineTax),
    boundLine: {
      sourceLineIndex,
      description: sourceString(source.description, "Servicio de renta"),
      productKey: sourceString(
        source.clave_prod_serv,
        sourceString(source.product_key, "78121604"),
      ),
      unitKey: sourceString(
        source.clave_unidad,
        sourceString(source.unit_key, "E48"),
      ),
      objetoImp,
      taxRatePct: sourceLineRate,
      quantity: amounts.quantity,
      unitPrice: amounts.canonicalUnitPrice,
      discountAmount,
    },
  };
}

export function validateCreditNoteLine(
  selected: CreditNoteLine,
  lineIndex: number,
  sourceLines: CreditNoteLine[],
  seenSourceIndexes: Set<number>,
  sourceTaxRate: number,
) {
  if (!selected || typeof selected !== "object") {
    return failCreditNoteValidation(
      "INVALID_CREDIT_NOTE_LINE",
      `La partida ${lineIndex + 1} de la nota de crédito no es válida.`,
    );
  }
  const indexOutcome = resolveSourceLineIndex(
    selected,
    lineIndex,
    sourceLines.length,
    seenSourceIndexes,
  );
  if (!indexOutcome.ok) return indexOutcome;

  const source = sourceLines[indexOutcome.index];
  if (!source || typeof source !== "object") {
    return failCreditNoteValidation(
      "INVALID_SOURCE_LINE_INDEX",
      `La partida origen ${indexOutcome.index + 1} no es válida.`,
    );
  }
  const amounts = resolveLineQuantities(selected, source, lineIndex);
  if (!amounts.ok) return amounts;

  return computeBoundLineTotals(
    source,
    indexOutcome.index,
    amounts,
    sourceTaxRate,
  );
}
