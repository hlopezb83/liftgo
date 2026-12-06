import type { FacturapiMode, SupabaseAdminClient } from "./clientTypes.ts";

interface OrgQueryResult<T = Record<string, unknown>> {
  data: T | null;
  error: unknown;
}

interface OrgFilterBuilder {
  eq(column: string, value: string): OrgFilterBuilder;
  neq(column: string, value: string): OrgFilterBuilder;
  limit(
    count: number,
  ): PromiseLike<OrgQueryResult<Array<Record<string, unknown>>>>;
  maybeSingle(): PromiseLike<OrgQueryResult<Record<string, unknown>>>;
}

interface OrgQueryClient {
  from(table: string): {
    select(columns: string): OrgFilterBuilder;
  };
}

function asOrgQueryClient(admin: SupabaseAdminClient): OrgQueryClient {
  return admin as unknown as OrgQueryClient;
}

export interface ResolveKeyInput {
  mode: FacturapiMode;
  dbTestKey?: string | null;
  dbLiveKey?: string | null;
  envTestKey?: string | null | undefined;
  envLiveKey?: string | null | undefined;
}

/**
 * Resuelve la API key según modo, priorizando BD sobre env (mantiene
 * el comportamiento previo a la migración al SDK).
 */
export function resolveFacturapiKey(input: ResolveKeyInput): string | null {
  const { mode, dbTestKey, dbLiveKey, envTestKey, envLiveKey } = input;
  const key = mode === "live"
    ? (dbLiveKey || envLiveKey || null)
    : (dbTestKey || envTestKey || null);
  return key && key.length > 0 ? key : null;
}

export interface FacturapiConfig {
  mode: FacturapiMode;
  apiKey: string | null;
}

export interface OrgFacturapiConfig extends FacturapiConfig {
  organizationId: string;
  /** true cuando la key vino de variables de entorno (compat legado). */
  fromEnvFallback: boolean;
}

export type FacturapiConfigErrorCode =
  | "config_read_error"
  | "config_missing"
  | "config_invalid_mode"
  | "config_invalid_key_mode"
  | "config_duplicate_key"
  | "organization_required";

/**
 * Error explícito de configuración fiscal. NUNCA debe traducirse a un
 * timbrado stub ni a "modo test": significa que no sabemos con qué empresa
 * ni con qué modo operar.
 */
export class FacturapiConfigError extends Error {
  readonly code: FacturapiConfigErrorCode;
  readonly organizationId: string | null;
  constructor(
    code: FacturapiConfigErrorCode,
    message: string,
    organizationId: string | null,
  ) {
    super(message);
    this.name = "FacturapiConfigError";
    this.code = code;
    this.organizationId = organizationId;
  }
}

export function isFacturapiConfigError(
  err: unknown,
): err is FacturapiConfigError {
  return err instanceof FacturapiConfigError;
}

/** La llave determina el ambiente real del proveedor, no el modo del ERP. */
function assertFacturapiKeyMode(
  apiKey: string,
  mode: FacturapiMode,
  organizationId: string,
): void {
  const prefix = mode === "test" ? "sk_test_" : "sk_live_";
  if (!apiKey.startsWith(prefix) || apiKey.length <= prefix.length) {
    throw new FacturapiConfigError(
      "config_invalid_key_mode",
      "La llave de Facturapi no corresponde al ambiente de esta empresa. " +
        "Revisa su configuración fiscal antes de operar.",
      organizationId,
    );
  }
}

async function resolveModeForOrganization(
  admin: OrgQueryClient,
  organizationId: string,
  modeOverride?: string | null | undefined,
): Promise<FacturapiMode> {
  let modeRaw: string | null | undefined = modeOverride;
  if (modeRaw === undefined) {
    const { data: co, error: coErr } = await admin
      .from("company_settings")
      .select("facturapi_mode")
      .eq("organization_id", organizationId)
      .maybeSingle();
    if (coErr) {
      throw new FacturapiConfigError(
        "config_read_error",
        "No se pudo leer la configuración fiscal de la empresa. Reintenta en unos segundos.",
        organizationId,
      );
    }
    modeRaw = (co?.facturapi_mode as string | undefined) ?? null;
  }
  if (modeRaw === null) {
    throw new FacturapiConfigError(
      "config_missing",
      "La empresa no tiene configuración fiscal (facturapi_mode). Configúrala antes de operar.",
      organizationId,
    );
  }
  if (modeRaw !== "test" && modeRaw !== "live") {
    throw new FacturapiConfigError(
      "config_invalid_mode",
      `Modo de facturación inválido para la empresa: ${String(modeRaw)}.`,
      organizationId,
    );
  }
  return modeRaw;
}

async function readDbKeyForOrganization(
  admin: OrgQueryClient,
  organizationId: string,
  mode: FacturapiMode,
): Promise<string | null> {
  const { data: secrets, error: secErr } = await admin
    .from("billing_secrets")
    .select("facturapi_test_key, facturapi_live_key")
    .eq("organization_id", organizationId)
    .maybeSingle();
  if (secErr) {
    throw new FacturapiConfigError(
      "config_read_error",
      "No se pudieron leer las credenciales fiscales de la empresa. Reintenta en unos segundos.",
      organizationId,
    );
  }
  const sec = (secrets ?? {}) as Record<string, unknown>;
  return resolveFacturapiKey({
    mode,
    dbTestKey: sec.facturapi_test_key as string | null | undefined,
    dbLiveKey: sec.facturapi_live_key as string | null | undefined,
  });
}

async function assertExclusiveDbKey(
  admin: OrgQueryClient,
  organizationId: string,
  mode: FacturapiMode,
  dbKey: string,
): Promise<void> {
  const keyColumn = mode === "test"
    ? "facturapi_test_key"
    : "facturapi_live_key";
  const { data: otherOwner, error: ownersErr } = await admin
    .from("billing_secrets")
    .select("organization_id")
    .neq("organization_id", organizationId)
    .eq(keyColumn, dbKey)
    .maybeSingle();
  if (ownersErr) {
    throw new FacturapiConfigError(
      "config_read_error",
      "No se pudo verificar la exclusividad de la llave fiscal. Reintenta en unos segundos.",
      organizationId,
    );
  }
  if ((otherOwner as { organization_id?: string } | null)?.organization_id) {
    throw new FacturapiConfigError(
      "config_duplicate_key",
      "La llave de Facturapi está configurada en otra empresa. Usa una llave propia de esta organización emisora.",
      organizationId,
    );
  }
}

/**
 * Multiempresa · Fase 1. Resuelve modo + API key SIEMPRE acotados a la
 * organización del documento. Nunca usa `limit(1)` "a ciegas".
 *
 * POLÍTICA DE CONFIGURACIÓN (v8.8.7):
 *  - Error de lectura en `company_settings`, `billing_secrets` u
 *    `organizations` ⇒ `FacturapiConfigError("config_read_error")`.
 *  - Configuración ausente ⇒ `FacturapiConfigError("config_missing")`.
 *  - `facturapi_mode` distinto de 'test'/'live' ⇒ `FacturapiConfigError("config_invalid_mode")`.
 *  - Sin credenciales en `billing_secrets` (y sin fallback legado aplicable)
 *    se devuelve `apiKey: null` con el modo real.
 */
export async function getFacturapiConfigForOrganization(input: {
  admin: SupabaseAdminClient;
  env: (key: string) => string | undefined;
  organizationId: string | null | undefined;
  modeOverride?: string | null | undefined;
}): Promise<OrgFacturapiConfig> {
  const { admin, env, organizationId } = input;
  if (!organizationId) {
    throw new FacturapiConfigError(
      "organization_required",
      "No se puede resolver la configuración fiscal sin empresa (organization_id).",
      null,
    );
  }

  const queryAdmin = asOrgQueryClient(admin);
  const mode = await resolveModeForOrganization(
    queryAdmin,
    organizationId,
    input.modeOverride,
  );
  const dbKey = await readDbKeyForOrganization(
    queryAdmin,
    organizationId,
    mode,
  );
  if (dbKey) {
    assertFacturapiKeyMode(dbKey, mode, organizationId);
    await assertExclusiveDbKey(queryAdmin, organizationId, mode, dbKey);
    return { mode, apiKey: dbKey, organizationId, fromEnvFallback: false };
  }

  const legacyAllowed = await readSoleLegacyOrganizationStrict(
    queryAdmin,
    organizationId,
  );
  if (!legacyAllowed) {
    return { mode, apiKey: null, organizationId, fromEnvFallback: false };
  }

  const envKey = resolveFacturapiKey({
    mode,
    envTestKey: env("FACTURAPI_TEST_KEY"),
    envLiveKey: env("FACTURAPI_LIVE_KEY"),
  });
  if (envKey) assertFacturapiKeyMode(envKey, mode, organizationId);
  return {
    mode,
    apiKey: envKey,
    organizationId,
    fromEnvFallback: envKey !== null,
  };
}

export type FacturapiConfigOutcome =
  | { ok: true; apiKey: string | null; mode: FacturapiMode }
  | {
    ok: false;
    code: FacturapiConfigErrorCode;
    message: string;
    status: number;
  };

/**
 * 8.8.7: variante sin excepciones de `getFacturapiConfigForOrganization`,
 * para handlers que deben LIBERAR su claim antes de responder.
 */
export async function loadFacturapiConfigOutcome(input: {
  admin: SupabaseAdminClient;
  env: (key: string) => string | undefined;
  organizationId: string | null | undefined;
  modeOverride?: string | null | undefined;
}): Promise<FacturapiConfigOutcome> {
  try {
    const cfg = await getFacturapiConfigForOrganization(input);
    return { ok: true, apiKey: cfg.apiKey, mode: cfg.mode };
  } catch (err) {
    if (isFacturapiConfigError(err)) {
      return {
        ok: false,
        code: err.code,
        message: err.message,
        status: err.code === "config_read_error" ? 503 : 400,
      };
    }
    throw err;
  }
}

export async function isSoleLegacyOrganization(
  admin: SupabaseAdminClient,
  organizationId: string,
): Promise<boolean> {
  const res = await asOrgQueryClient(admin)
    .from("organizations")
    .select("id")
    .limit(2);
  if (res?.error) return false;
  const rows = (res?.data ?? []) as Array<{ id?: string }>;
  return rows.length === 1 && rows[0]?.id === organizationId;
}

/**
 * 8.8.8: variante ESTRICTA usada por el resolver de configuración fiscal.
 */
export async function readSoleLegacyOrganizationStrict(
  admin: SupabaseAdminClient,
  organizationId: string,
): Promise<boolean> {
  const res = await asOrgQueryClient(admin)
    .from("organizations")
    .select("id")
    .limit(2);
  if (res?.error) {
    throw new FacturapiConfigError(
      "config_read_error",
      "No se pudo verificar la empresa para resolver la configuración fiscal. Reintenta en unos segundos.",
      organizationId,
    );
  }
  const rows = (res?.data ?? []) as Array<{ id?: string }>;
  return rows.length === 1 && rows[0]?.id === organizationId;
}
