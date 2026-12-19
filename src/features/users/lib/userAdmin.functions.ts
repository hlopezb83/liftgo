/**
 * Administración de usuarios internos (antes Edge Functions
 * invite-user / delete-user / reset-user-password / toggle-user-status).
 * Mismas reglas, mismos mensajes y mismos límites de intentos.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { zodValidator } from "@/lib/server/zodValidator";
import {
  assertNotLastActiveAdmin,
  assertResettableTarget,
  finalizeInvitedUser,
  validateInviteInput,
} from "./userAdmin.helpers";

const VALID_USER_ROLES = new Set([
  "admin",
  "administrativo",
  "dispatcher",
  "mechanic",
  "auditor",
  "ventas",
]);
const PASSWORD_POLICY_MESSAGE =
  "La contraseña debe tener 12-72 caracteres e incluir mayúsculas, minúsculas, números y símbolos";
const inviteUserInputSchema = z.object({
  email: z.string().trim().min(6, "A valid email is required (max 255 chars)").max(254, "A valid email is required (max 255 chars)").pipe(z.email("A valid email is required (max 255 chars)")),
  full_name: z.string().refine((v) => v.trim().length > 0 && v.length <= 200, "full_name is required (max 200 chars)"),
  role: z.string().refine((v) => VALID_USER_ROLES.has(v), "Invalid role"),
  password: z.string().min(12, PASSWORD_POLICY_MESSAGE).max(72, PASSWORD_POLICY_MESSAGE).regex(/[a-z]/, PASSWORD_POLICY_MESSAGE).regex(/[A-Z]/, PASSWORD_POLICY_MESSAGE).regex(/[0-9]/, PASSWORD_POLICY_MESSAGE).regex(/[^A-Za-z0-9]/, PASSWORD_POLICY_MESSAGE).optional(),
});
const deleteUserInputSchema = z.object({ user_id: z.uuid("El identificador del usuario no es válido. Actualiza la lista.") });
const resetUserPasswordInputSchema = z.object({ user_id: z.uuid("user_id must be a valid UUID") });
const toggleUserStatusInputSchema = z.object({
  user_id: z.uuid("El identificador del usuario no es válido. Actualiza la lista."),
  is_active: z.boolean("is_active must be a boolean"),
  expected_version: z.string("No se pudo verificar la versión del perfil.").optional(),
});

export interface InviteUserInput {
  email: string;
  full_name: string;
  role: string;
  password?: string;
}

export interface InviteUserResult {
  success: boolean;
  user_id: string;
  email: string;
  recovery_link: string | null;
  /** true cuando el administrador definió la contraseña manualmente. */
  password_set_manually: boolean;
}

type Guards = typeof import("@/lib/server/adminGuards.server");
type AdminClient = Awaited<ReturnType<Guards["requireAdmin"]>>["admin"];

function classifyCreateUserStatus(error: { status?: number } | null): 400 | 500 {
  if (!error) return 500;
  return typeof error.status === "number" && error.status >= 500 ? 500 : 400;
}

async function throwCreateUserError(
  g: Guards,
  createErr: { message?: string; status?: number } | null,
): Promise<never> {
  console.error("[invite-user] createUser:", createErr);
  if (/already|registered|exists/i.test(createErr?.message ?? "")) {
    throw new g.HttpError(409, "Ya existe un usuario con ese correo");
  }
  const status = classifyCreateUserStatus(createErr);
  const isKnownClientStatus =
    typeof createErr?.status === "number" && createErr.status >= 400 && createErr.status < 500;
  if (!isKnownClientStatus) {
    const { captureServerError } = await import("@/lib/observability/serverSentry.server");
    captureServerError(createErr ?? new Error("createUser returned no user"), {
      source: "invite-user.createUser",
      status,
    });
  }
  throw new g.HttpError(
    status,
    "No se pudo procesar la solicitud",
    status >= 500 && createErr ? { cause: createErr } : undefined,
  );
}

async function generateInviteRecoveryLink(
  admin: AdminClient,
  email: string,
  redirectTo: string | undefined,
): Promise<string | null> {
  const { data: linkData, error: linkErr } = await admin.auth.admin.generateLink({
    type: "recovery",
    email,
    options: { redirectTo },
  });
  if (linkErr) {
    console.error("[invite-user] generateLink:", linkErr.message);
    const { captureServerError } = await import("@/lib/observability/serverSentry.server");
    captureServerError(linkErr, { source: "invite-user.generateLink" });
  }
  return linkData?.properties?.action_link ?? null;
}

export const inviteUserFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator(zodValidator(inviteUserInputSchema))
  .handler(async ({ data, context }): Promise<InviteUserResult> => {
    const g = await import("@/lib/server/adminGuards.server");
    const { admin } = await g.requireAdmin(context.supabase, context.userId);
    // Tramo 5: la empresa sale del contexto verificado, nunca del navegador.
    const organizationId = await g.requireInternalOrganization(
      context.supabase,
      context.userId,
    );
    await g.enforceRateLimit(admin, "invite-user", context.userId);

    const { email, full_name, password } = data;
    validateInviteInput(g, data);
    const { getInviteRecoveryRedirect } = await import("../server/recoveryRedirect.server");
    const redirectTo = getInviteRecoveryRedirect(password);

    // AUTH-001 / B-2: unicidad de email con comparación exacta en minúsculas.
    const emailLc = email.toLowerCase();
    const { data: existingProfile } = await admin
      .from("profiles")
      .select("user_id")
      .eq("email", emailLc)
      .maybeSingle();
    if (existingProfile) {
      throw new g.HttpError(409, "Ya existe un usuario con ese correo");
    }

    const finalPassword = password || g.generateSecurePassword();
    const { data: newUser, error: createErr } = await admin.auth.admin.createUser({
      email,
      password: finalPassword,
      email_confirm: true,
      // Tramo 12 (0033): el contexto de empresa viaja en `app_metadata`, canal
      // que sólo puede escribir el service role. `handle_new_user` ignora
      // `user_metadata.organization_id`. La membresía la crea
      // `finalizeInvitedUser`, nunca el trigger.
      user_metadata: { full_name },
      app_metadata: { organization_id: organizationId },
    });

    if (createErr || !newUser?.user) {
      return throwCreateUserError(g, createErr);
    }

    const userId = newUser.user.id;
    await finalizeInvitedUser(g, admin, userId, data, organizationId, context.userId);

    // SEC-B5: sólo cuando el administrador NO definió contraseña se genera el
    // enlace de recuperación; con contraseña manual hay un único camino de acceso.
    const recoveryLink = password
      ? null
      : await generateInviteRecoveryLink(admin, email, redirectTo);

    return {
      success: true,
      user_id: userId,
      email,
      recovery_link: recoveryLink,
      password_set_manually: Boolean(password),
    };
  });

export const deleteUserFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator(zodValidator(deleteUserInputSchema))
  .handler(async ({ data, context }) => {
    const g = await import("@/lib/server/adminGuards.server");
    const { admin } = await g.requireAdmin(context.supabase, context.userId);
    const organizationId = await g.requireInternalOrganization(
      context.supabase,
      context.userId,
    );
    await g.enforceRateLimit(admin, "delete-user", context.userId);

    const userId = data.user_id;
    if (!g.isUUID(userId)) {
      throw new g.HttpError(400, "El identificador del usuario no es válido. Actualiza la lista.");
    }
    if (userId === context.userId) {
      throw new g.HttpError(400, "No puedes eliminar tu propia cuenta desde esta pantalla.");
    }
    // Tramo 5: autorizar el objetivo ANTES de cualquier lectura privilegiada.
    await g.assertTargetInOrganization(admin, userId, organizationId);

    // BL-37 / EC-M5: guarda anti-último-admin vía RPC con lock.
    const { error: assertErr } = await admin.rpc("assert_not_last_admin", {
      _target_user_id: userId,
    });
    if (assertErr) {
      const msg = assertErr.message ?? "";
      if (msg.includes("LAST_ADMIN_CANNOT_BE_DELETED")) {
        throw new g.HttpError(
          400,
          "LAST_ADMIN_CANNOT_BE_DELETED: No puedes eliminar al último administrador de esta empresa. Asigna otro administrador primero.",
        );
      }
      console.error("assert_not_last_admin failed:", assertErr);
      throw new g.HttpError(
        500,
        "No se pudo comprobar si hay otro administrador en esta empresa. Actualiza los datos antes de continuar.",
        { cause: assertErr },
      );
    }

    // Baja atómica con contexto de empresa: auditoría, cascadas y SET NULL
    // corren con app.organization_id fijado (necesario con 2+ empresas activas).
    const { error: deleteErr } = await admin.rpc("discard_internal_user", {
      p_caller_id: context.userId,
      p_user_id: userId,
      p_organization_id: organizationId,
    });
    if (deleteErr) {
      console.error("discard_internal_user failed:", deleteErr);
      const msg = deleteErr.message ?? "";
      if (msg.includes("No se puede eliminar a un operador de plataforma")) {
        throw new g.HttpError(400, "No se puede eliminar a un operador de plataforma desde esta empresa.");
      }
      if (msg.includes("El usuario pertenece también a otra empresa")) {
        throw new g.HttpError(400, "Este usuario pertenece también a otra empresa. Desactívalo en lugar de eliminarlo.");
      }
      if (msg.includes("Usuario fuera de la empresa")) {
        throw new g.HttpError(400, "Solo se pueden eliminar usuarios internos de esta empresa. Actualiza la lista.");
      }
      const { captureServerError } = await import("@/lib/observability/serverSentry.server");
      captureServerError(deleteErr, {
        source: "delete-user.discard_internal_user",
        status: 500,
      });
      throw new g.HttpError(
        500,
        "No se pudo eliminar el usuario. Actualiza la lista para comprobar su estado.",
        { cause: deleteErr },
      );
    }

    return { success: true };
  });

export interface ResetPasswordResult {
  success: boolean;
  email: string;
  recovery_link: string;
}

export const resetUserPasswordFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator(zodValidator(resetUserPasswordInputSchema))
  .handler(async ({ data, context }): Promise<ResetPasswordResult> => {
    const g = await import("@/lib/server/adminGuards.server");
    const { admin } = await g.requireAdmin(context.supabase, context.userId);
    const organizationId = await g.requireInternalOrganization(
      context.supabase,
      context.userId,
    );
    await g.enforceRateLimit(admin, "reset-user-password", context.userId);

    const userId = data.user_id;
    await assertResettableTarget(g, admin, userId, context.userId, organizationId);

    const { data: userData, error: getUserErr } = await admin.auth.admin
      .getUserById(userId);
    if (getUserErr || !userData?.user?.email) {
      throw new g.HttpError(404, "No se encontró el usuario. Actualiza la lista.");
    }

    const { getRecoveryRedirect } = await import("../server/recoveryRedirect.server");
    const { data: linkData, error: linkErr } = await admin.auth.admin.generateLink({
      type: "recovery",
      email: userData.user.email,
      options: { redirectTo: getRecoveryRedirect() },
    });
    if (linkErr || !linkData?.properties?.action_link) {
      console.error("[reset-user-password] generateLink failed", {
        code: (linkErr as { code?: string } | null)?.code ?? "unknown",
        status: (linkErr as { status?: number } | null)?.status ?? 0,
      });
      throw new g.HttpError(500, "No se pudo generar el enlace de recuperación", { cause: linkErr });
    }

    const { error: revokeErr } = await admin.rpc("revoke_user_sessions", {
      _user_id: userId,
    });
    if (revokeErr) {
      console.error("[reset-user-password] revoke sessions failed", {
        code: revokeErr.code ?? "unknown",
      });
      const { captureServerError } = await import("@/lib/observability/serverSentry.server");
      captureServerError(revokeErr, { source: "reset-user-password.revokeSessions" });
    }

    return {
      success: true,
      email: userData.user.email,
      recovery_link: linkData.properties.action_link,
    };
  });

export const toggleUserStatusFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator(zodValidator(toggleUserStatusInputSchema))
  .handler(async ({ data, context }) => {
    const g = await import("@/lib/server/adminGuards.server");
    const { admin } = await g.requireAdmin(context.supabase, context.userId);
    const organizationId = await g.requireInternalOrganization(
      context.supabase,
      context.userId,
    );
    await g.enforceRateLimit(admin, "toggle-user-status", context.userId);

    const { user_id: userId, is_active: isActive, expected_version: expectedVersion } = data;
    if (!g.isUUID(userId)) {
      throw new g.HttpError(400, "El identificador del usuario no es válido. Actualiza la lista.");
    }
    if (userId === context.userId) {
      throw new g.HttpError(400, "No puedes desactivar tu propia cuenta");
    }
    if (typeof isActive !== "boolean") {
      throw new g.HttpError(400, "is_active must be a boolean");
    }
    if (expectedVersion !== undefined && typeof expectedVersion !== "string") {
      throw new g.HttpError(400, "No se pudo verificar la versión del perfil.");
    }
    await g.assertTargetInOrganization(admin, userId, organizationId);

    // BL-46: al desactivar un admin, garantizar que quede ≥1 admin activo
    // dentro de SU empresa.
    if (isActive === false) {
      await assertNotLastActiveAdmin(g, admin, userId, organizationId);
    }


    const { setUserStatus } = await import("../server/userStatus.server");
    return setUserStatus(admin, userId, isActive, expectedVersion, organizationId);
  });
