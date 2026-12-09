import type { Tables } from "@/integrations/supabase/types";
import { toYMD } from "@/lib/date/toYMD";
import type { AppRole } from "@/lib/domain/roles";
import { nowMty, parseDateLocal } from "@/lib/utils";

/**
 * Reglas de dominio para cotizaciones. Fuente única de verdad para
 * decidir edición, conversión y acciones desde el portal del cliente.
 */

type QuoteLike = Pick<Tables<"quotes">, "status"> & Partial<Pick<Tables<"quotes">, "accepted_at">>;

const QUOTE_ACCEPTED_CANCEL_ROLES: readonly AppRole[] = ["admin", "administrativo"] as const;

const EDITABLE_STATUSES = new Set(["draft", "sent"]);
// GUI-FE-01 (G-VEN-03): sólo una cotización ACEPTADA puede convertirse en
// reserva. Ofrecer "Convertir a Reserva" en draft/sent habilitaba el bypass
// de la aceptación del cliente (G-VEN-01).
const CONVERTIBLE_STATUSES = new Set(["accepted"]);

export function isQuoteEditable(quote: Pick<Tables<"quotes">, "status">): boolean {
  return EDITABLE_STATUSES.has(quote.status);
}

export function isQuoteAccepted(quote: QuoteLike): boolean {
  return quote.status === "accepted" || Boolean(quote.accepted_at);
}

export function canConvertQuote(
  quote: Pick<Tables<"quotes">, "status">,
  opts: { isSale: boolean; alreadyConverted: boolean },
): boolean {
  if (opts.isSale || opts.alreadyConverted) return false;
  return CONVERTIBLE_STATUSES.has(quote.status);
}

export function canCancelAcceptedQuote(
  quote: Pick<Tables<"quotes">, "status">,
  role: string | null | undefined,
): boolean {
  return quote.status === "accepted" && Boolean(role && (QUOTE_ACCEPTED_CANCEL_ROLES as readonly string[]).includes(role));
}

export function canActOnPortalQuote(quote: Pick<Tables<"quotes">, "status">): boolean {
  return quote.status === "sent";
}

/**
 * True cuando `valid_until` es estrictamente anterior al día operativo en Monterrey.
 * FIX B4: usa `nowMty()` para fijar el "hoy" del negocio (America/Monterrey).
 */
export function isQuoteExpired(
  quote: Pick<Tables<"quotes">, "valid_until"> | { valid_until?: string | null },
  now: Date = nowMty(),
): boolean {
  const validUntil = quote.valid_until ? parseDateLocal(quote.valid_until) : null;
  const today = parseDateLocal(toYMD(now));
  return Boolean(validUntil && today && validUntil.getTime() < today.getTime());
}
