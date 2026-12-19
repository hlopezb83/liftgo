import { captureServerError } from "@/lib/observability/serverSentry.server";
import { HttpError, type AdminClient } from "@/lib/server/guards/httpError";
import { callAssertAndToggleUserStatusRpc } from "../lib/userStatusRpc";

type ProfileStatus = { is_active: boolean; updated_at: string };

export type UserStatusResult =
  | { status: "synchronized"; is_active: boolean }
  | { status: "auth_sync_pending"; profile: ProfileStatus; desired_is_active: boolean }
  | { status: "session_revocation_pending"; profile: ProfileStatus }
  | { status: "superseded" | "profile_state_unconfirmed" };

function sameProfileStatus(left: ProfileStatus, right: ProfileStatus) {
  return left.updated_at === right.updated_at && left.is_active === right.is_active;
}

export async function setUserStatus(
  admin: AdminClient,
  userId: string,
  isActive: boolean,
  expectedVersion: string | undefined,
  organizationId: string,
): Promise<UserStatusResult> {
  const readProfile = () => admin.from("profiles")
    .select("is_active, updated_at").eq("user_id", userId).maybeSingle();
  const toggleProfile = (active: boolean, expectedUpdatedAt?: string) =>
    callAssertAndToggleUserStatusRpc(admin, {
      _target_user_id: userId,
      _organization_id: organizationId,
      _is_active: active,
      _expected_updated_at: expectedUpdatedAt ?? null,
    });

  const { data: initial, error: toggleError } = await toggleProfile(isActive, expectedVersion);
  if (toggleError) {
    const message = toggleError.message ?? "";
    if (message.includes("LAST_ADMIN_CANNOT_BE_DEACTIVATED")) {
      throw new HttpError(
        400,
        "LAST_ADMIN_CANNOT_BE_DEACTIVATED: no puedes desactivar al último administrador activo.",
      );
    }
    if (message.includes("TARGET_NOT_IN_ORGANIZATION")) {
      throw new HttpError(404, "Usuario no encontrado en tu empresa");
    }
    if (message.includes("PROFILE_NOT_FOUND")) {
      captureServerError(toggleError, { source: "toggle-user-status.rpc", status: 503 });
      throw new HttpError(503, "No se pudo verificar el estado del usuario.", { cause: toggleError });
    }
    captureServerError(toggleError, { source: "toggle-user-status.rpc", status: 409 });
    throw new HttpError(409, "No se pudo actualizar el estado del usuario.", { cause: toggleError });
  }
  if (!initial) throw new HttpError(503, "No se pudo verificar el estado del usuario.");
  if (initial.status === "superseded") return { status: "superseded" };

  const previousIsActive = initial.previous_is_active;
  const changed: ProfileStatus = { is_active: initial.is_active, updated_at: initial.updated_at };

  const readVerifiedProfile = async (): Promise<ProfileStatus | null> => {
    try {
      const { data, error } = await readProfile();
      if (error) {
        captureServerError(error, { source: "toggle-user-status.readProfile" });
        return null;
      }
      return data;
    } catch (error) {
      captureServerError(error);
      return null;
    }
  };

  const syncAuth = async (active: boolean): Promise<boolean> => {
    try {
      const { error } = await admin.auth.admin.updateUserById(userId, {
        ban_duration: active ? "none" : "876600h",
      });
      if (error) throw error;
      return true;
    } catch (error) {
      captureServerError(error);
      console.error("[toggle-user-status] Auth synchronization failed:", error);
      return false;
    }
  };

  // A late Auth write can undo a newer request. Repair from the latest observed
  // profile, then verify its version before reporting the repair as complete.
  const reconcileAuth = async (
    profile: ProfileStatus,
    confirmedAuthState?: boolean,
  ): Promise<UserStatusResult> => {
    if (profile.is_active === confirmedAuthState) return { status: "superseded" };
    for (let attempt = 0; attempt < 2; attempt++) {
      const synced = await syncAuth(profile.is_active);
      const latest = await readVerifiedProfile();
      if (!latest) return { status: "profile_state_unconfirmed" };
      if (synced && latest.is_active === profile.is_active) return { status: "superseded" };
      if (sameProfileStatus(latest, profile)) break;
      profile = latest;
    }
    return { status: "auth_sync_pending", profile, desired_is_active: profile.is_active };
  };

  const finish = async (pending?: "auth_sync_pending" | "session_revocation_pending"): Promise<UserStatusResult> => {
    const latest = await readVerifiedProfile();
    if (!latest) return { status: "profile_state_unconfirmed" };
    if (!sameProfileStatus(latest, changed)) {
      return reconcileAuth(latest, pending === "auth_sync_pending" ? undefined : isActive);
    }
    if (pending === "auth_sync_pending") {
      return { status: pending, profile: latest, desired_is_active: isActive };
    }
    if (pending === "session_revocation_pending") return { status: pending, profile: latest };
    return { status: "synchronized", is_active: isActive };
  };

  const restoreInactiveProfile = async (): Promise<UserStatusResult> => {
    try {
      const { data: restoredResult, error } = await toggleProfile(false, changed.updated_at);
      if (error) {
        captureServerError(error, { source: "toggle-user-status.restoreInactiveProfile" });
        return { status: "profile_state_unconfirmed" };
      }
      if (!restoredResult) return { status: "profile_state_unconfirmed" };
      if (restoredResult.status === "superseded") return finish("auth_sync_pending");
      const restored: ProfileStatus = {
        is_active: restoredResult.is_active,
        updated_at: restoredResult.updated_at,
      };
      // Another request may have already unbanned Auth against the profile
      // version we just rolled back.
      const synced = await syncAuth(false);
      const latest = await readVerifiedProfile();
      if (!latest) return { status: "profile_state_unconfirmed" };
      if (!sameProfileStatus(latest, restored)) return reconcileAuth(latest, synced ? false : undefined);
      return { status: "auth_sync_pending", profile: latest, desired_is_active: true };
    } catch (error) {
      captureServerError(error);
      return { status: "profile_state_unconfirmed" };
    }
  };

  const revokeSessions = async (): Promise<UserStatusResult> => {
    const latest = await readVerifiedProfile();
    if (!latest) return { status: "profile_state_unconfirmed" };
    if (!sameProfileStatus(latest, changed)) return reconcileAuth(latest, false);
    try {
      const { error } = await admin.rpc("revoke_user_sessions", { _user_id: userId });
      if (error) throw error;
    } catch (error) {
      captureServerError(error);
      console.error("[toggle-user-status] Session revocation failed:", error);
      return finish("session_revocation_pending");
    }
    return finish();
  };

  if (!await syncAuth(isActive)) {
    // Keep the profile inactive while a disable is pending. On failed activation,
    // restore the prior restriction only if this request still owns the version.
    return isActive && !previousIsActive ? restoreInactiveProfile() : finish("auth_sync_pending");
  }

  return isActive ? finish() : revokeSessions();
}
