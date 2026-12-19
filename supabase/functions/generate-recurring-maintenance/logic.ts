// R8-01 / R8-07 / R8-08: núcleo del catch-up mensual de pólizas de
// mantenimiento, extraído de index.ts para poder probarlo sin red.
//
// Invariante: la generación mensual es estrictamente secuencial, idempotente y
// monótona bajo concurrencia.
//   · El claim (`claim_maintenance_policy_month`) sólo avanza hacia adelante.
//   · Un choque con el índice único parcial (policy_id, policy_month) → 23505 →
//     significa que ese mes YA fue generado: se trata como éxito (R8-01).
//   · El rollback ante otros errores es compare-and-set sobre el mes que esta
//     corrida reclamó, así una corrida concurrente nunca retrocede (R8-07).
//   · Un fallo al reclamar corta el catch-up de la póliza: continuar a meses
//     posteriores dejaría un hueco permanente (R8-08).

export interface MaintenancePolicyRow {
  id: string;
  // Fase 1 multiempresa: organización dueña de la póliza. Se propaga
  // explícitamente a cada `maintenance_logs` insertado; nunca se infiere del
  // caller ni del payload.
  organization_id: string;
  forklift_id: string;
  service_type: string;
  description: string | null;
  provider_name: string | null;
  monthly_cost: number;
  last_generated_month: string | null;
  forklifts?:
    | {
      name?: string | null;
      status?: string | null;
      organization_id?: string | null;
    }
    | null;
}

export interface PostgrestErrorLike {
  message?: string;
  code?: string;
}

interface MaintenanceRowsResult {
  data: Record<string, unknown>[] | null;
  error: PostgrestErrorLike | null;
}

/** Filtro encadenado que además puede devolver las filas afectadas. */
type MaintenanceUpdateFilter =
  & PromiseLike<{ error: PostgrestErrorLike | null }>
  & { select(columns?: string): PromiseLike<MaintenanceRowsResult> };

export interface MaintenanceClientLike {
  rpc(
    fn: string,
    args: Record<string, unknown>,
  ): PromiseLike<{ data: boolean | null; error: PostgrestErrorLike | null }>;
  from(table: string): {
    insert(
      row: Record<string, unknown>,
    ): PromiseLike<{ error: PostgrestErrorLike | null }>;
    select(columns: string): {
      eq(column: string, value: unknown): {
        eq(column: string, value: unknown): {
          limit(n: number): PromiseLike<MaintenanceRowsResult>;
        };
      };
    };
    update(patch: Record<string, unknown>): {
      eq(column: string, value: unknown): {
        eq(column: string, value: unknown): MaintenanceUpdateFilter;
      };
    };
  };
}

/** Blindaje ante datos corruptos / pólizas muy antiguas. */
const MAX_CATCHUP_MONTHS = 12;

/** Código Postgres de violación de índice único. */
const UNIQUE_VIOLATION = "23505";

function nextMonth(yyyyMm: string): string {
  const [y, m] = yyyyMm.split("-").map(Number);
  const d = new Date(Date.UTC(y, m, 1));
  return `${d.getUTCFullYear()}-${
    String(d.getUTCMonth() + 1).padStart(2, "0")
  }`;
}

export function pendingMonthsFor(
  lastGeneratedMonth: string | null,
  currentMonth: string,
): string[] {
  const months: string[] = [];
  let cursor = lastGeneratedMonth
    ? nextMonth(lastGeneratedMonth)
    : currentMonth;
  while (cursor <= currentMonth && months.length < MAX_CATCHUP_MONTHS) {
    months.push(cursor);
    cursor = nextMonth(cursor);
  }
  return months;
}

/**
 * R9-17: cuántos meses siguen pendientes después de `lastOkMonth` (sin tope).
 * Sirve sólo para INFORMAR el remanente; no crea cola ni cambia el cursor.
 */
function remainingMonthsCount(
  lastOkMonth: string | null,
  currentMonth: string,
): number {
  let cursor = lastOkMonth ? nextMonth(lastOkMonth) : currentMonth;
  let count = 0;
  while (cursor <= currentMonth) {
    count += 1;
    cursor = nextMonth(cursor);
  }
  return count;
}

export interface GenerationResult {
  generated: number;
  skipped: number;
  /** Pólizas interrumpidas por un error o una inconsistencia que requiere revisión. */
  failedPolicies: number;
  details: string[];
  /**
   * R9-17: total de meses que quedaron pendientes al terminar la corrida
   * (por el tope de 12 meses por póliza o por un corte de error). La próxima
   * corrida retoma exactamente en el primer mes no procesado.
   */
  pendingRemaining: number;
}

/**
 * Multiempresa: la póliza debe tener organización y el montacargas ligado
 * debe pertenecer a la MISMA organización. Cuando la corrida está acotada
 * (persona autenticada) también debe coincidir con la suya. Cualquier mezcla
 * se rechaza ANTES de escribir un solo `maintenance_logs`.
 */
export function policyOrganizationIssue(
  policy: MaintenancePolicyRow,
  scopeOrganizationId: string | null,
): string | null {
  const policyOrg = policy.organization_id ?? null;
  if (!policyOrg) return "la póliza no tiene empresa asignada";
  // Falla cerrada: sin unidad ligada, o con unidad sin organización, se
  // omite — nunca se asume la organización de la póliza para la unidad.
  const forkliftOrg = policy.forklifts?.organization_id ?? null;
  if (!policy.forklifts || !forkliftOrg) {
    return "la unidad no tiene empresa asignada";
  }
  if (forkliftOrg !== policyOrg) {
    return "la unidad pertenece a otra empresa";
  }
  if (scopeOrganizationId !== null && scopeOrganizationId !== policyOrg) {
    return "la póliza pertenece a otra empresa";
  }
  return null;
}

export async function generateForPolicies(
  supabase: MaintenanceClientLike,
  candidates: MaintenancePolicyRow[],
  currentMonth: string,
  scopeOrganizationId: string | null = null,
  onError?: (err: unknown, stage: string) => void,
): Promise<GenerationResult> {
  let generated = 0;
  let skipped = 0;
  let failedPolicies = 0;
  let pendingRemaining = 0;
  const details: string[] = [];

  for (const policy of candidates) {
    const orgIssue = policyOrganizationIssue(policy, scopeOrganizationId);
    if (orgIssue) {
      failedPolicies += 1;
      pendingRemaining += remainingMonthsCount(
        policy.last_generated_month,
        currentMonth,
      );
      details.push(
        `⊘ ${
          policy.forklifts?.name ?? policy.id
        } — omitida sin escribir: ${orgIssue}`,
      );
      continue;
    }
    let lastOkMonth = policy.last_generated_month;

    for (const month of pendingMonthsFor(lastOkMonth, currentMonth)) {
      const monthFirstDay = `${month}-01`;

      const { data: claimed, error: claimErr } = await supabase.rpc(
        "claim_maintenance_policy_month",
        { p_policy_id: policy.id, p_month: month },
      );

      if (claimErr) {
        failedPolicies += 1;
        onError?.(claimErr, "maintenance_claim_error");
        // R8-08: NO continuar a meses posteriores. Saltarse este mes y
        // reclamar el siguiente movería `last_generated_month` hacia adelante
        // dejando un hueco que ningún catch-up posterior podría llenar.
        details.push(
          `Error al reclamar ${policy.id} (${month}): ${claimErr.message}`,
        );
        break;
      }
      if (claimed !== true) {
        // R9-05: un claim rechazado NO puede darse por bueno a ciegas. Sólo es
        // "ya generado" si existe realmente el log único de ese mes; si no
        // existe, la póliza quedó desfasada y avanzar a M+1 dejaría un hueco
        // permanente. En ese caso se corta y se reporta para reparación.
        const { data: existing, error: checkErr } = await supabase
          .from("maintenance_logs")
          .select("id")
          .eq("policy_id", policy.id)
          .eq("policy_month", month)
          .limit(1);

        if (checkErr) {
          failedPolicies += 1;
          onError?.(checkErr, "maintenance_log_check_error");
          details.push(
            `Error al verificar log de ${policy.id} (${month}): ${checkErr.message}`,
          );
          break;
        }
        if ((existing?.length ?? 0) > 0) {
          lastOkMonth = month;
          skipped += 1;
          continue;
        }
        failedPolicies += 1;
        onError?.(
          new Error("Claimed month missing maintenance log"),
          "maintenance_claim_orphan",
        );
        details.push(
          `⚠ ${
            policy.forklifts?.name ?? policy.id
          } (${month}) — mes reclamado ` +
            `por otra corrida pero sin log generado: requiere revisión manual`,
        );
        break;
      }

      // BL-40: el log queda 'scheduled'; no carga P&L hasta que el mecánico lo
      // confirme como 'completed'.
      // FIX-R2-02 (N2): el importe va en manual_cost y NO se escribe
      // next_service_date (no debe activar el buffer de disponibilidad ±3d).
      const { error: insertErr } = await supabase
        .from("maintenance_logs")
        .insert({
          // Fase 1 multiempresa: organization_id explícito, heredado de la
          // póliza de origen (nunca del caller/cron).
          organization_id: policy.organization_id,
          forklift_id: policy.forklift_id,
          service_type: policy.service_type,
          description: policy.description ||
            `Póliza mensual - ${policy.provider_name}`,
          manual_cost: policy.monthly_cost,
          performed_by: policy.provider_name,
          performed_at: monthFirstDay,
          work_status: "scheduled",
          policy_id: policy.id,
          policy_month: month,
        });

      if (insertErr?.code === UNIQUE_VIOLATION) {
        // R8-01: el log de ese mes ya existe (reintento / corrida concurrente).
        // Es un éxito idempotente: avanzamos el cursor y seguimos el catch-up.
        lastOkMonth = month;
        skipped += 1;
        details.push(
          `= ${
            policy.forklifts?.name ?? "(sin nombre)"
          } (${monthFirstDay}) — ya generado`,
        );
        continue;
      }

      if (insertErr) {
        failedPolicies += 1;
        onError?.(insertErr, "maintenance_insert_error");
        // R8-07: rollback compare-and-set. Sólo retrocedemos si
        // `last_generated_month` sigue siendo el mes que ESTA corrida reclamó;
        // si otra corrida ya avanzó, no la movemos hacia atrás.
        // R9-05: el resultado del rollback ya NO se ignora. Si falla o si otra
        // corrida desplazó el cursor, se emite una señal explícita: el mes
        // quedó reclamado sin log y necesita reparación/reintento dirigido.
        const rollback = await supabase
          .from("maintenance_policies")
          .update({ last_generated_month: lastOkMonth })
          .eq("id", policy.id)
          .eq("last_generated_month", month)
          .select("id");

        details.push(
          `Error al insertar log ${policy.id} (${month}): ${insertErr.message}`,
        );
        if (rollback.error) {
          onError?.(rollback.error, "maintenance_rollback_error");
          details.push(
            `⚠ Rollback fallido en ${policy.id} (${month}): ${rollback.error.message}. ` +
              `El mes quedó reclamado sin log: requiere revisión manual`,
          );
        } else if ((rollback.data?.length ?? 0) === 0) {
          details.push(
            `⚠ Rollback desplazado en ${policy.id} (${month}) por otra corrida: ` +
              `verificar que el log del mes exista`,
          );
        }
        break;
      }

      lastOkMonth = month;
      generated += 1;
      details.push(
        `✓ ${policy.forklifts?.name ?? "(sin nombre)"} (${monthFirstDay})`,
      );
    }

    // R9-17: si quedaron meses sin procesar (tope de 12 o corte por error),
    // se informa explícitamente. El cursor NO se mueve más allá de lo
    // realmente creado, así la siguiente corrida continúa desde ahí.
    const remaining = remainingMonthsCount(lastOkMonth, currentMonth);
    if (remaining > 0) {
      pendingRemaining += remaining;
      details.push(
        `⏳ ${policy.forklifts?.name ?? policy.id} — ${
          remaining === 1 ? "queda" : "quedan"
        } ${remaining} ${
          remaining === 1 ? "periodo pendiente" : "periodos pendientes"
        }; ` +
          `la siguiente corrida continúa desde ${
            lastOkMonth ? nextMonth(lastOkMonth) : currentMonth
          }`,
      );
    }
  }

  return { generated, skipped, failedPolicies, details, pendingRemaining };
}
