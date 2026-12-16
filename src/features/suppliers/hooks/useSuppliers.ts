import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useEntityMutation } from "@/hooks/useEntityMutation";
import { supabase } from "@/integrations/supabase/client";
import { getErrorMessage } from "@/lib/errors";
import { CONSTRAINT_MESSAGES } from "@/lib/errors/pgErrorCatalog";
import { observeDatabaseRead } from "@/lib/observability/databaseReadContext";
import { defineEntityQueries } from "@/lib/query/defineEntityQueries";
import { assertRowsAffected } from "@/lib/supabase/assertRowsAffected";
import { LIST_FETCH_LIMIT, LIST_PAGE_LIMIT } from "@/lib/supabase/constants";

const sel = (s: string): string => s;

const SUPPLIER_COLUMNS = sel(
  "id, name, contact_person, email, phone, website, address, rfc, regimen_fiscal, category, notes, default_payment_terms_days, created_at, updated_at"
);

export interface Supplier {
  id: string;
  name: string;
  contact_person: string | null;
  email: string | null;
  phone: string | null;
  website: string | null;
  address: string | null;
  rfc: string | null;
  regimen_fiscal: string | null;
  category: string | null;
  notes: string | null;
  default_payment_terms_days: number | null;
  created_at: string;
  updated_at: string;
}

export const SUPPLIER_CATEGORIES: Record<string, string> = {
  refacciones: "Refacciones",
  mantenimiento: "Mantenimiento",
  combustible: "Combustible",
  transporte: "Transporte",
  otro: "Otro",
};

const suppliersQueries = defineEntityQueries<"suppliers", Supplier[], Supplier | null>("suppliers", {
  staleTime: 5 * 60_000,
  list: () => async () => {
    const request = supabase
      .from("suppliers")
      .select(SUPPLIER_COLUMNS)
      .is("deleted_at", null)
      .order("name")
      .limit(LIST_FETCH_LIMIT)
      .returns<Supplier[]>();
    const { data, error } = await observeDatabaseRead("suppliers", request);
    if (error) throw error;
    return data ?? [];
  },
  detail: (id) => async () => {
    const { data, error } = await supabase
      .from("suppliers")
      .select(SUPPLIER_COLUMNS)
      .eq("id", id)
      .is("deleted_at", null)
      .maybeSingle()
      .returns<Supplier | null>();
    if (error) throw error;
    return data;
  },
});

export function useSuppliers(options?: { enabled?: boolean }) {
  return useQuery({
    ...suppliersQueries.list(),
    enabled: options?.enabled ?? true,
  });
}

export function useSuppliersIncremental() {
  return useInfiniteQuery({
    queryKey: [...suppliersQueries.keys.all, "incremental"],
    initialPageParam: 0,
    queryFn: async ({ pageParam }): Promise<Supplier[]> => {
      const { data, error } = await supabase
        .from("suppliers")
        .select(SUPPLIER_COLUMNS)
        .is("deleted_at", null)
        .order("name")
        .order("id")
        .range(pageParam * LIST_PAGE_LIMIT, pageParam * LIST_PAGE_LIMIT + LIST_PAGE_LIMIT)
        .returns<Supplier[]>();
      if (error) throw error;
      return data ?? [];
    },
    getNextPageParam: (page, _pages, index) => page.length > LIST_PAGE_LIMIT ? index + 1 : undefined,
  });
}

export function useSupplier(id: string | undefined) {
  return useQuery({
    ...suppliersQueries.detail(id ?? ""),
    enabled: Boolean(id),
  });
}

// Nota: `useDeleteSupplier` se retiró por estar sin uso. La eliminación se
// invoca directamente desde la página de proveedores vía el RPC soft delete.

/**
 * Subtramo 6.1: el RFC de proveedor sigue siendo único en todo el sistema, así
 * que el choque puede venir de un proveedor de otra empresa que el usuario no
 * puede ver. El catálogo central de errores da el mensaje seguro y accionable.
 */
function translateSupplierError(err: Error): string {
  const msg = err.message || "";
  if (msg.includes("suppliers_rfc_unique_idx") || (msg.includes("duplicate key") && msg.toLowerCase().includes("rfc"))) {
    return CONSTRAINT_MESSAGES.suppliers_rfc_unique_idx.message;
  }
  return getErrorMessage(err);
}

export function useCreateSupplier() {
  return useEntityMutation({
    mutationFn: async (supplier: Omit<Supplier, "id" | "created_at" | "updated_at">) => {
      const { data, error } = await supabase.from("suppliers").insert(supplier).select().single();
      if (error) throw new Error(translateSupplierError(error));
      return data;
    },
    invalidateKeys: [suppliersQueries.keys.all],
    successMsg: "Proveedor creado",
    errorTitle: "Error al crear proveedor",
  });
}

export function useUpdateSupplier() {
  return useEntityMutation({
    mutationFn: async ({ id, ...updates }: Partial<Supplier> & { id: string }) => {
      // R10 Bloque 12.7: no actualizar proveedores archivados.
      const { data, error } = await supabase.from("suppliers").update(updates).eq("id", id).is("deleted_at", null).select();

      if (error) throw new Error(translateSupplierError(error));
      // GUI-FE-08: 0 filas = sin permisos (RLS) o registro archivado/inexistente.
      assertRowsAffected(data, "Actualizar proveedor");
      return data[0];
    },
    invalidateKeys: [suppliersQueries.keys.all],
    successMsg: "Proveedor actualizado",
    errorTitle: "Error al actualizar proveedor",
  });
}
