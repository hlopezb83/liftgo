/** Reject obsolete VAT (11%) on NEW sales documents, never rewrite historical rates.
 * Related historical credit notes/REP are intentionally outside this policy.
 */
export const LEGACY_VAT_MESSAGE =
  "La tasa de IVA del 11% es obsoleta. Selecciona explícitamente una tasa vigente antes de crear o emitir el documento.";

export function isNotObsoleteVat(rate: unknown): boolean {
  return !(
    (typeof rate === "number" || typeof rate === "string") &&
    Number(rate) === 11
  );
}

export function hasLegacyVat(
  document: { tax_rate?: unknown; line_items?: unknown },
): boolean {
  return (
    !isNotObsoleteVat(document.tax_rate) ||
    (Array.isArray(document.line_items) &&
      document.line_items.some(
        (line) =>
          line != null &&
          typeof line === "object" &&
          !isNotObsoleteVat((line as { tax_rate?: unknown }).tax_rate),
      ))
  );
}

export function assertNoLegacyVat(
  document: { tax_rate?: unknown; line_items?: unknown },
): void {
  if (hasLegacyVat(document)) throw new Error(LEGACY_VAT_MESSAGE);
}

function normalizeForComparison(_key: string, item: unknown): unknown {
  if (item == null || typeof item !== "object" || Array.isArray(item)) {
    return item;
  }
  return Object.fromEntries(
    Object.entries(item).sort(([a], [b]) => a.localeCompare(b)),
  );
}

export function sameFiscalLines(left: unknown, right: unknown): boolean {
  // JSON invokes Date.toJSON before the replacer; dates must not collapse to {}.
  const serialize = (value: unknown) =>
    JSON.stringify(value, normalizeForComparison);
  return serialize(left) === serialize(right);
}

export function legacyVatNeedsCorrection(
  current: { tax_rate?: unknown; line_items?: unknown },
  previous?: { tax_rate?: unknown; line_items?: unknown },
): boolean {
  return (
    hasLegacyVat(current) &&
    (!previous ||
      Number(current.tax_rate) !== Number(previous.tax_rate) ||
      !sameFiscalLines(current.line_items, previous.line_items))
  );
}
