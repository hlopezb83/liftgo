import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useEntityMutation } from "@/hooks/useEntityMutation";
import { supabase } from "@/integrations/supabase/client";
import type { TablesInsert, TablesUpdate } from "@/integrations/supabase/types";
import { defineEntityQueries } from "@/lib/query/defineEntityQueries";
import { LIST_FETCH_LIMIT, LIST_PAGE_LIMIT } from "@/lib/supabase/constants";
import type { ContractViewModel } from "@/types/rental";
import { setContractDeposit } from "../lib/contractDepositRpc";
import { contractKeys } from "../lib/queryKeys";

type Contract = ContractViewModel;

type ContractRelations = { customers?: { name?: string } | null; forklifts?: { name?: string } | null };

function mapRow<T extends ContractRelations>(row: T): T & { customer_name?: string; forklift_name?: string } {
  return {
    ...row,
    customer_name: row.customers?.name ?? undefined,
    forklift_name: row.forklifts?.name ?? undefined,
  };
}

const CONTRACT_LIST_COLUMNS =
  "id, organization_id, contract_number, booking_id, customer_id, forklift_id, start_date, end_date, daily_rate, weekly_rate, monthly_rate, deposit_amount, deposit_status, deposit_settled_amount, deposit_settled_at, deposit_notes, extra_hour_rate, late_interest_rate, max_hours_per_month, payment_frequency, contract_city, usage_location, status, signed_at, signed_by, legal_template_version_id, witness_1, witness_2, notes, created_at, updated_at, customers(name), forklifts(name)";

async function fetchList() {
  const { data, error } = await supabase
    .from("contracts")
    .select(CONTRACT_LIST_COLUMNS)
    .order("created_at", { ascending: false })
    .limit(LIST_FETCH_LIMIT);
  if (error) throw error;
  return (data ?? []).map(mapRow);
}

async function fetchDetail(id: string) {
  const { data, error } = await supabase
    .from("contracts")
    .select("*, customers(name), forklifts(name)")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return data ? mapRow(data) : null;
}

export const contractQueries = defineEntityQueries(
  "contracts",
  {
    list: () => fetchList,
    detail: (id: string) => () => fetchDetail(id),
  },
);

export function useContracts() {
  return useQuery(contractQueries.list());
}

export function useContractsIncremental() {
  return useInfiniteQuery({
    queryKey: [...contractKeys.all, "incremental"],
    initialPageParam: 0,
    queryFn: async ({ pageParam }): Promise<Awaited<ReturnType<typeof fetchList>>> => {
      const { data, error } = await supabase
        .from("contracts")
        .select(CONTRACT_LIST_COLUMNS)
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .range(pageParam * LIST_PAGE_LIMIT, pageParam * LIST_PAGE_LIMIT + LIST_PAGE_LIMIT);
      if (error) throw error;
      return (data ?? []).map(mapRow);
    },
    getNextPageParam: (page, _pages, index) => page.length > LIST_PAGE_LIMIT ? index + 1 : undefined,
  });
}

export function useContract(id: string | undefined) {
  return useQuery({
    ...contractQueries.detail(id ?? ""),
    enabled: !!id,
  });
}

/**
 * Hallazgo 7: antes de crear un contrato ligado a una reserva, buscar si ya
 * existe uno vigente (status <> 'cancelled') para abrirlo en vez de duplicar.
 * El respaldo real vive en el trigger de DB
 * `trg_contract_one_active_per_booking` (v7.421.2), que valida contra TODOS
 * los contratos de la reserva —sin importar fecha— con candado transaccional
 * por booking_id y responde 23505 con el nombre
 * `contracts_one_active_per_booking`. Los duplicados históricos
 * CTR-0002/CTR-0003 se conservan intactos.
 */
export async function findActiveContractForBooking(bookingId: string) {
  const { data, error } = await supabase
    .from("contracts")
    .select("id, contract_number, status")
    .eq("booking_id", bookingId)
    .neq("status", "cancelled")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data;
}

// R17-C: `status` y `signed_at` los define la DB (default 'draft') o la RPC de
// cambio de estatus. `buildContractPayload` ya no los envía desde el form.
// Multi-organización: organization_id lo resuelve la base, el cliente no lo envía.
type NewContract = Omit<Contract, "id" | "contract_number" | "created_at" | "updated_at" | "customer_name" | "forklift_name" | "status" | "signed_at" | "organization_id">;

export function useCreateContract() {
  return useEntityMutation({
    mutationFn: async (contract: NewContract) => {
      const { data, error } = await supabase
        .from("contracts")
        // El trigger asigna el folio dentro de este mismo INSERT. Si falla la
        // operación, el incremento del contador también se revierte.
        .insert({ ...contract, contract_number: "" } as TablesInsert<"contracts">)
        .select()
        .single();
      if (error) {
        // Hallazgo 7: el trigger de DB rechaza el segundo contrato no
        // cancelado de una misma reserva (carrera/doble clic/otros clientes).
        // Traducimos el 23505 a un mensaje claro en vez del error técnico.
        const pgErr = error as { code?: string; message?: string };
        if (pgErr.code === "23505" && (pgErr.message ?? "").includes("contracts_one_active_per_booking")) {
          throw new Error("Ya existe un contrato para esta reserva");
        }
        throw error;
      }
      return data;
    },
    invalidateKeys: [contractKeys.all],
    errorTitle: "Error al crear contrato",
  });
}

export function useUpdateContract() {
  return useEntityMutation({
    mutationFn: async ({ id, expectedUpdatedAt, ...updates }: TablesUpdate<"contracts"> & { id: string; expectedUpdatedAt?: string }) => {
      let query = supabase.from("contracts").update(updates).eq("id", id);
      if (expectedUpdatedAt) query = query.eq("updated_at", expectedUpdatedAt);
      const { data, error } = await query.select().maybeSingle();
      if (error) throw error;
      if (!data) throw new Error("El contrato cambió desde que lo abriste. Actualiza la página antes de guardar.");
      return data;
    },
    invalidateKeys: [contractKeys.all],
    errorTitle: "Error al actualizar contrato",
  });
}

/** A sent contract can receive its missing signer without reopening negotiated terms. */
export function useSetSentContractSigner() {
  return useEntityMutation({
    mutationFn: async ({ id, expectedUpdatedAt, signer }: { id: string; expectedUpdatedAt: string; signer: string }) => {
      const name = signer.trim();
      if (!name) throw new Error("Captura el nombre de quien firmará el contrato.");
      const { data, error } = await supabase.from("contracts")
        .update({ signed_by: name }).eq("id", id).eq("status", "sent")
        .eq("updated_at", expectedUpdatedAt).select("id").maybeSingle();
      if (error) throw error;
      if (!data) throw new Error("El contrato cambió o ya no está enviado. Actualiza la página antes de guardar.");
      return data;
    },
    invalidateKeys: [contractKeys.all],
    errorTitle: "Error al guardar el firmante",
  });
}

/**
 * A6R2-4: registra el destino del depósito en garantía (retenido/aplicado/
 * devuelto). La validación real (rol, monto ≤ depósito) vive en la RPC
 * `set_contract_deposit_status_checked`, con la revisión del borrador.
 */
export function useSetContractDepositStatus() {
  return useEntityMutation({
    mutationFn: setContractDeposit,
    invalidateKeys: [contractKeys.all],
    successMsg: "Depósito actualizado",
    errorTitle: "Error al actualizar el depósito",
  });
}
