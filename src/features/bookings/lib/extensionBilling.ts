import { addDays, differenceInCalendarDays } from "date-fns";
import { toYMD } from "@/lib/date/toYMD";
import { resolveBookingRates } from "@/lib/domain/bookingRates";
import { calculateRentalCost, type LineItem } from "@/lib/domain/invoiceHelpers";


/**
 * Facturación de extensiones de reserva (v7.307.0).
 *
 * Cuando una reserva de renta corta se extiende, el período original ya quedó
 * facturado. Lo cobrable es SÓLO el tramo nuevo:
 *   `original_end_date + 1` … `new_end_date`
 * (el fin es inclusivo, misma convención que `rentalDaysInclusive`).
 *
 * En reservas con facturación recurrente mensual esto NO aplica: el motor
 * mensual ya cubre los días extra dentro de la mensualidad correspondiente.
 */

/** Tarifas efectivas del tramo: se prefiere la pactada en la reserva. */
export interface ExtensionRates {
  daily_rate?: number | null;
  weekly_rate?: number | null;
  monthly_rate?: number | null;
}

export interface ExtensionBillableRange {
  /** Primer día cobrable (YYYY-MM-DD). */
  start: string;
  /** Último día cobrable, inclusivo (YYYY-MM-DD). */
  end: string;
  /** Días cobrables (fin inclusivo). */
  days: number;
}

/** Ancla la fecha al mediodía local: evita el corrimiento de día por timezone. */
function parseYmdNoon(input: string): Date {
  if (/^\d{4}-\d{2}-\d{2}$/.test(input)) return new Date(`${input}T12:00:00`);
  return new Date(input);
}

/**
 * Tramo cobrable de una extensión. Devuelve `null` cuando la extensión no
 * agrega días (o los resta, p. ej. una corrección hacia atrás).
 */
export function extensionBillableRange(
  originalEndDate: string,
  newEndDate: string,
): ExtensionBillableRange | null {
  const start = addDays(parseYmdNoon(originalEndDate), 1);
  const end = parseYmdNoon(newEndDate);
  const days = differenceInCalendarDays(end, start) + 1;
  if (days <= 0) return null;
  const startStr = toYMD(start);
  const endStr = toYMD(end);
  if (!startStr || !endStr) return null;
  return { start: startStr, end: endStr, days };
}

export interface ExtensionLineItemsInput {
  originalEndDate: string;
  newEndDate: string;
  /** Tarifas del equipo (maestras). */
  forkliftRates: ExtensionRates;
  /**
   * Tarifas pactadas en la reserva (diaria/semanal/mensual); cada una gana
   * sobre la maestra si es > 0. Una tarifa en 0 o nula cae al catálogo.
   */
  bookingRates?: ExtensionRates | null;
  forkliftName?: string | null;
  serialNumber?: string | null;
}

/**
 * Tarifas efectivas: CADA tarifa pactada en la reserva (diaria, semanal y
 * mensual) pisa a la maestra si es > 0; en 0 o nula se usa el catálogo.
 *
 * FIX-2: delega en `resolveBookingRates` (regla canónica compartida con la
 * facturación manual) para que ambos caminos nunca diverjan.
 */
export function resolveExtensionRates(
  forkliftRates: ExtensionRates,
  bookingRates?: ExtensionRates | null,
): Required<Record<"daily" | "weekly" | "monthly", number>> {
  return resolveBookingRates(forkliftRates, bookingRates);
}


/** Partida de extensión con su clave de unidad SAT ya resuelta. */
type ExtensionLineItem = LineItem & { clave_unidad: string };

/**
 * Clave de unidad SAT (catálogo c_ClaveUnidad) según cómo se cobró la partida:
 * meses → MON, semanas → WEE, días → DAY. El prorrateo de extensión sale como
 * una sola partida de importe parcial (cantidad 1); no equivale a un mes
 * completo, así que se factura como "Unidad de servicio" (E48), la misma
 * convención que el prorrateo del flujo recurrente.
 */
function satUnitForRentalItem(item: Pick<LineItem, "rate_type" | "description">): string {
  if (item.rate_type === "monthly") {
    return item.description.startsWith("Renta mensual (prorrateo") ? "E48" : "MON";
  }
  if (item.rate_type === "weekly") return "WEE";
  return "DAY";
}

/**
 * Partidas de factura para el tramo extendido. Reutiliza `calculateRentalCost`
 * (mensual → semanal → diario) para respetar el mismo escalonado de tarifas
 * que una renta normal. Devuelve `[]` si no hay días cobrables o tarifas.
 */
export function buildExtensionLineItems({
  originalEndDate,
  newEndDate,
  forkliftRates,
  bookingRates,
  forkliftName,
  serialNumber,
}: ExtensionLineItemsInput): ExtensionLineItem[] {
  const range = extensionBillableRange(originalEndDate, newEndDate);
  if (!range) return [];

  const rates = resolveExtensionRates(forkliftRates, bookingRates);
  // Fix 8.4: isExtension=true evita que el cap BL-15 cobre "mes completo"
  // sobre un tramo que ya es, por definición, adicional a una renta base.
  const items = calculateRentalCost(
    rates.daily,
    rates.weekly,
    rates.monthly,
    parseYmdNoon(range.start),
    parseYmdNoon(range.end),
    true,
  );

  const prefix = forkliftName ? `${forkliftName} — ` : "";
  const serieSuffix = serialNumber ? ` (Serie: ${serialNumber})` : "";
  return items.map((item) => ({
    ...item,
    line_kind: "rental",
    clave_unidad: satUnitForRentalItem(item),
    description: `${prefix}Extensión: ${item.description} (${range.start} al ${range.end})${serieSuffix}`,
  }));
}

/** Datos fiscales mínimos de la factura ligada a una extensión. */
export interface ExtensionLinkedInvoice {
  status: string | null;
  cfdi_status: string | null;
  cancellation_status: string | null;
  cfdi_uuid: string | null;
}

/**
 * Espejo de `extension_invoice_is_definitively_cancelled` (migración 0150):
 * la factura ligada ya no cobra la extensión solo si está cancelada y, de
 * haberse timbrado, el SAT aceptó la cancelación. Sin datos de la factura
 * (lectura fallida o sin permiso) se conserva el bloqueo.
 */
export function linkedInvoiceDefinitivelyCancelled(invoice?: ExtensionLinkedInvoice | null): boolean {
  if (!invoice || invoice.status !== "cancelled") return false;
  const cfdi = invoice.cfdi_status ?? "none";
  if (!invoice.cfdi_uuid && (cfdi === "none" || cfdi === "cancelled")) return true;
  return cfdi === "cancelled" && invoice.cancellation_status === "accepted";
}

/** Autorización registrada al cancelar la factura que cobra la extensión. */
export interface ExtensionRebillAuthorization {
  extension_id: string;
  status: string;
}

/**
 * Extensiones que se liberarán solas cuando la cancelación de su factura quede
 * confirmada. Solo cuentan las autorizaciones pendientes: las aplicadas o
 * descartadas ya no cambian nada.
 */
export function pendingRebillExtensionIds(
  authorizations?: readonly ExtensionRebillAuthorization[] | null,
): Set<string> {
  return new Set(
    (authorizations ?? []).filter((a) => a.status === "pending").map((a) => a.extension_id),
  );
}

/** Texto del estado de cobro de una extensión en la tarjeta de la reserva. */
export function extensionBillingBadgeLabel(view: {
  isBilled: boolean;
  isPendingIssue: boolean;
  invoiceCancelled: boolean;
  releaseAuthorized: boolean;
  days: number;
}): string {
  if (view.invoiceCancelled) return "Factura cancelada";
  if (view.isBilled && view.releaseAuthorized) return "Se liberará al confirmarse la cancelación";
  if (view.isBilled) return "Facturada";
  if (view.isPendingIssue) return "Pendiente de emisión";
  return `${view.days} ${view.days === 1 ? "día" : "días"} por facturar`;
}
