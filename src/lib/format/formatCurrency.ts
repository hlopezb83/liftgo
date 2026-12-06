import { APP_CONFIG } from "@/lib/config";

/**
 * Format a number as currency using the Mexican Peso (MXN) locale.
 * Example: formatCurrency(1234.5) → "$1,234.50"
 *
 * Perf: `Intl.NumberFormat` se instancia una sola vez por moneda y se
 * reutiliza (construcción ~50-200µs cada vez). Crítico en tablas grandes.
 */
const formatterCache = new Map<string, Intl.NumberFormat>();

function getCachedFormatter(key: string, create: () => Intl.NumberFormat): Intl.NumberFormat {
  let f = formatterCache.get(key);
  if (!f) {
    f = create();
    formatterCache.set(key, f);
  }
  return f;
}

function getFormatter(currency: string): Intl.NumberFormat {
  return getCachedFormatter(
    `${APP_CONFIG.LOCALE}:${currency}`,
    () =>
      new Intl.NumberFormat(APP_CONFIG.LOCALE, {
        style: "currency",
        currency,
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }),
  );
}

// Bloque 5.3 (R4): un `NaN`/`null`/`undefined` en cash-flow disparaba "$NaN"
// en la UI. Centralizamos el guard aquí para cubrir todos los callsites.
function isRenderable(n: unknown): n is number {
  return typeof n === "number" && Number.isFinite(n);
}

export function formatCurrency(amount: number | null | undefined): string {
  if (!isRenderable(amount)) return "—";
  return getFormatter(APP_CONFIG.CURRENCY).format(amount);
}

/**
 * Format a number as currency using a dynamic currency code.
 * Example: formatCurrencyWithCode(1234.5, "USD") → "$1,234.50"
 */
export function formatCurrencyWithCode(
  amount: number | null | undefined,
  currencyCode: string = "MXN",
): string {
  if (!isRenderable(amount)) return "—";
  // Un campo pendiente/vacío no es MXN. Evitar RangeError sin inventar divisa.
  const code = currencyCode.trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(code)) return "—";
  return getFormatter(code).format(amount);
}

/**
 * Format a number as currency using an explicit currency code display (e.g. "MXN 1,234.50").
 */
export function formatCurrencyWithDisplayCode(
  amount: number | null | undefined,
  currencyCode: string = "MXN",
  locale: string = APP_CONFIG.LOCALE,
): string {
  if (!isRenderable(amount)) return "—";
  const code = currencyCode.trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(code)) return "—";
  return getCachedFormatter(
    `code:${locale}:${code}`,
    () =>
      new Intl.NumberFormat(locale, {
        style: "currency",
        currency: code,
        currencyDisplay: "code",
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }),
  ).format(amount);
}

/**
 * Format a plain 2-decimal number using a cached Intl.NumberFormat.
 */
export function formatDecimal(
  amount: number,
  options?: { locale?: string; useGrouping?: boolean },
): string {
  const locale = options?.locale ?? APP_CONFIG.LOCALE;
  const useGrouping = options?.useGrouping ?? true;
  return getCachedFormatter(
    `dec:${locale}:${useGrouping}`,
    () =>
      new Intl.NumberFormat(locale, {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
        useGrouping,
      }),
  ).format(amount);
}

/**
 * Compact MXN formatter for chart axes ("$1.2 M", "$845 K"). Returns "" for non-finite values.
 */
export function formatCompactMxnAxis(n: number | string): string {
  const v = typeof n === "string" ? Number(n) : n;
  if (!isRenderable(v)) return "";
  return getCachedFormatter(
    "es-MX:MXN:compact:1",
    () =>
      new Intl.NumberFormat("es-MX", {
        style: "currency",
        currency: "MXN",
        notation: "compact",
        maximumFractionDigits: 1,
      }),
  ).format(v);
}

/**
 * R21 C-3: formato compacto en es-MX para KPIs y ejes de gráfica.
 * $1,234,567 → "$1.23 M"  ·  $845,000 → "$845 K"  ·  $99,000 → "$99,000.00".
 * Debajo de $100K devuelve el formato completo (aún cabe en la card).
 */
export function formatCompactCurrency(
  amount: number | null | undefined,
  currency: string = "MXN",
): string {
  if (!isRenderable(amount)) return "—";
  const abs = Math.abs(amount);
  if (abs >= 1_000_000) {
    const v = getCachedFormatter(
      "es-MX:dec:2",
      () => new Intl.NumberFormat("es-MX", { maximumFractionDigits: 2 }),
    ).format(amount / 1_000_000);
    return `$${v} M`;
  }
  if (abs >= 100_000) {
    const v = getCachedFormatter(
      "es-MX:dec:0",
      () => new Intl.NumberFormat("es-MX", { maximumFractionDigits: 0 }),
    ).format(amount / 1_000);
    return `$${v} K`;
  }
  return getFormatter(currency).format(amount);
}

/**
 * R21 C-3: escala tipográfica del KPI según longitud del string formateado.
 * Evita ellipsis en el número principal: mejor bajar tamaño que truncar.
 */
export function kpiSizeClass(formatted: string): string {
  // R24-D: un escalón extra — con 15+ caracteres `text-lg` seguía clipeándose
  // a 1280-1440px.
  if (formatted.length > 14) return "text-base";
  if (formatted.length > 12) return "text-lg";
  if (formatted.length > 10) return "text-xl";
  return "text-2xl";
}

