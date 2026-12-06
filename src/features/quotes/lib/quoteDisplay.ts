import { formatDecimal } from "@/lib/format/formatCurrency";

export function formatQuoteTotal(quote: { total: number; currency?: string | null }): string {
  const code = quote.currency?.trim().toUpperCase() || "MXN";
  if (!Number.isFinite(quote.total)) return "—";
  return `${formatDecimal(quote.total)} ${code}`;
}
