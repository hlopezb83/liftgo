import { formatDecimal } from "@/lib/format/formatCurrency";

// Decimal text shares Intl's visible currency rounding with screen/PDF.
// A decimal point and no grouping keep the CSV importable and allow the
// depreciation presentation to count the exact same displayed cents.
export const formatStatementAmount = (amount: number): string =>
  formatDecimal(amount, { locale: "en-US", useGrouping: false });
