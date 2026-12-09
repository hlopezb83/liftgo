/* eslint-disable react-refresh/only-export-components */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { startRecoveryCapture } from "@/features/auth";
import {
  fetchCurrentSession,
  requestPasswordReset,
  signInWithPassword,
  signOutSession,
  subscribeToAuthState,
  updateAccountPassword,
} from "@/lib/auth/authSessionService";
import { setDatabaseReadSessionState } from "@/lib/observability/databaseReadContext";
import { LEGACY_RQ_CACHE_KEYS } from "@/lib/query/cacheStorageKeys";
import { syncFormDraftIdentity } from "@/lib/storage/formDraftStorage";
import { dismissAuthError } from "@/lib/ui/appFeedback";
import type { User, Session } from "@supabase/supabase-js";

interface AuthContextValue {
  user: User | null;
  session: Session | null;
  isLoading: boolean;
  signIn: (email: string, password: string) => Promise<{ error: Error | null }>;
  signOut: () => Promise<void>;
  resetPassword: (email: string, workspace?: "platform") => Promise<{ error: Error | null }>;
  updatePassword: (newPassword: string) => Promise<{ error: Error | null }>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    startRecoveryCapture();
    let active = true;
    let receivedAuthEvent = false;
    setDatabaseReadSessionState("checking");
    // Subscribe first so we don't miss any auth events fired during bootstrap.
    const { data: { subscription } } = subscribeToAuthState((_event, nextSession) => {
      if (!active) return;
      receivedAuthEvent = true;
      setDatabaseReadSessionState(nextSession ? "session_present" : "no_session");
      if (_event === "SIGNED_OUT" || (_event === "INITIAL_SESSION" && !nextSession)) syncFormDraftIdentity(null);
      setSession(nextSession);
      setUser(nextSession?.user ?? null);
      setIsLoading(false);
      // AUTH-REC-01 / P1b: el estado del flujo de recuperación lo lleva un
      // ÚNICO listener (`recoveryCapture`), con identidad de usuario. Aquí no
      // se reactiva ninguna bandera para no perder esa identidad.
      // Hallazgo 3: con sesión válida establecida, el error de un intento
      // fallido previo ya no aplica — se descarta obligatoriamente aquí.
      if (nextSession) dismissAuthError();
    });

    // Bootstrap is a fallback only. An older response must not overwrite a
    // sign-in, sign-out or token refresh received while it was pending.
    fetchCurrentSession()
      .then(({ data: { session: initialSession }, error }) => {
        if (!active || receivedAuthEvent) return;
        setDatabaseReadSessionState(error ? "check_failed" : initialSession ? "session_present" : "no_session");
        if (!initialSession) syncFormDraftIdentity(null);
        setSession(initialSession);
        setUser(initialSession?.user ?? null);
        setIsLoading(false);
      })

      .catch(() => {
        if (!active || receivedAuthEvent) return;
        setDatabaseReadSessionState("check_failed");
        setIsLoading(false);
      });

    return () => {
      active = false;
      subscription.unsubscribe();
      setDatabaseReadSessionState("checking");
    };
  }, []);



  const signIn = useCallback(async (email: string, password: string) => {
    const { error } = await signInWithPassword(email, password);
    return { error };
  }, []);

  const signOut = useCallback(async () => {
    syncFormDraftIdentity(null);
    // B-4: si supabase.auth.signOut() rechaza (red caída, etc.) la purga de
    // localStorage NO se saltaba y quedaba un unhandled rejection. try/finally
    // garantiza la purga; el catch hace fallback a signOut local (silencioso).
    try {
      await signOutSession();
    } catch {
      // Fallback silencioso: revocar solo la sesión local sin llamar al server.
      try {
        await signOutSession({ scope: "local" });
      } catch { /* nada más que hacer; el finally igual purga la cache */ }
    } finally {
      // MP-M5: logout determinista — limpiar la cache persistida de TanStack Query.
      // Evita que datos residuales de un usuario aparezcan al iniciar sesión otro.
      try {
        if (typeof window !== "undefined") {
          for (const key of LEGACY_RQ_CACHE_KEYS) {
            window.localStorage.removeItem(key);
          }
        }
      } catch { /* storage puede estar bloqueado; no romper logout */ }
    }
  }, []);

  const resetPassword = useCallback(async (email: string, workspace?: "platform") => {
    const { error } = await requestPasswordReset(
      email,
      `${window.location.origin}${workspace === "platform" ? "/platform/login" : "/auth"}?type=recovery`,
    );
    return { error };
  }, []);

  const updatePassword = useCallback(async (newPassword: string) => {
    const { error } = await updateAccountPassword(newPassword);
    return { error };
  }, []);

  // Memoizar el value evita re-renders en cascada de TODA la app cuando
  // cualquier hijo se actualiza por motivos no relacionados con auth.
  const value = useMemo(
    () => ({ user, session, isLoading, signIn, signOut, resetPassword, updatePassword }),
    [user, session, isLoading, signIn, signOut, resetPassword, updatePassword],
  );

  // React 19: `<Context>` como Provider directo, sin `.Provider`.
  return <AuthContext value={value}>{children}</AuthContext>;
}


export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
