import { supabase } from "@/integrations/supabase/client";
import { defineEntityQueries } from "@/lib/query/defineEntityQueries";

export type BreadcrumbTable =
  | "forklifts"
  | "invoices"
  | "quotes"
  | "customers"
  | "contracts"
  | "bookings"
  | "deliveries"
  | "return_inspections"
  | "suppliers";

export interface BreadcrumbResolver {
  table: BreadcrumbTable;
  select: string;
  format: (row: Record<string, unknown>) => string | null;
}

export interface BreadcrumbFilter extends Record<string, unknown> {
  table: BreadcrumbTable | null;
  select: string | null;
  id: string | null;
}

const ID_REGEX = /^[0-9a-f-]{20,}$/i;

/**
 * Devuelve un string si `value` es string no vacío, o `null`.
 * Tipado estricto: nunca usa `as`.
 */
function pickString(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

export const BREADCRUMB_RESOLVERS: Record<string, BreadcrumbResolver> = {
  fleet: {
    table: "forklifts",
    select: "name,model,manufacturer",
    format: (r) => {
      const parts = [pickString(r.manufacturer), pickString(r.model)].filter(Boolean).join(" ");
      return parts || pickString(r.name);
    },
  },
  invoices: {
    table: "invoices",
    select: "invoice_number",
    format: (r) => pickString(r.invoice_number),
  },
  quotes: {
    table: "quotes",
    select: "quote_number",
    format: (r) => pickString(r.quote_number),
  },
  customers: {
    table: "customers",
    select: "name",
    format: (r) => pickString(r.name),
  },
  contracts: {
    table: "contracts",
    select: "contract_number",
    format: (r) => pickString(r.contract_number),
  },
  bookings: {
    table: "bookings",
    select: "booking_number,customer_name",
    format: (r) => pickString(r.booking_number) ?? pickString(r.customer_name),
  },
  deliveries: {
    table: "deliveries",
    select: "delivery_number",
    format: (r) => pickString(r.delivery_number),
  },
  returns: {
    table: "return_inspections",
    select: "inspection_number",
    format: (r) => pickString(r.inspection_number),
  },
  suppliers: {
    table: "suppliers",
    select: "name",
    format: (r) => pickString(r.name),
  },
};

export function resolveBreadcrumbTarget(
  pathname: string,
): { id: string | null; resolver: BreadcrumbResolver | null } {
  const segments = pathname.split("/").filter(Boolean);
  if (segments.length < 2) return { id: null, resolver: null };
  const resolver = BREADCRUMB_RESOLVERS[segments[0]] ?? null;
  if (!resolver || !ID_REGEX.test(segments[1])) return { id: null, resolver: null };
  return { id: segments[1], resolver };
}

export const breadcrumbLabelQueries = defineEntityQueries("breadcrumb-label", {
  list: (filter?: Readonly<Record<string, unknown>>) => async (): Promise<Record<string, unknown> | null> => {
    const { table, select, id } = (filter ?? {}) as BreadcrumbFilter;
    if (!table || !select || !id) return null;
    // Boundary: supabase typings no soportan select dinámico desde unión de tablas.
    // Castigo aislado a una sola línea; el resto del hook es 100% tipado.
    const { data, error } = await supabase
      .from(table)
      .select(select)
      .eq("id", id)
      .maybeSingle<Record<string, unknown>>();
    if (error || !data) return null;
    return data;
  },
  staleTime: 60_000,
});
