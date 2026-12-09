import { supabase } from "@/integrations/supabase/client";
import type { AuthChangeEvent, Session } from "@supabase/supabase-js";

export function subscribeToAuthState(
  callback: (event: AuthChangeEvent, session: Session | null) => void,
) {
  return supabase.auth.onAuthStateChange(callback);
}

export function fetchCurrentSession() {
  return supabase.auth.getSession();
}

export function signInWithPassword(email: string, password: string) {
  return supabase.auth.signInWithPassword({ email, password });
}

export function signOutSession(options?: { scope?: "local" | "global" | "others" }) {
  return options ? supabase.auth.signOut(options) : supabase.auth.signOut();
}

export function requestPasswordReset(email: string, redirectTo: string) {
  return supabase.auth.resetPasswordForEmail(email, { redirectTo });
}

export function updateAccountPassword(password: string) {
  return supabase.auth.updateUser({ password });
}
