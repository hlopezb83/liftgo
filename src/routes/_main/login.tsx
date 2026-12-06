import { createFileRoute, Navigate, useLocation } from "@tanstack/react-router";

/**
 * GUI-FE-09 (G-UX-08) + G-C3: destino tras el login — honra `?redirect=` sólo
 * si es una ruta interna (empieza con "/" y no con "//", evita open redirects).
 * Sin sesión, AuthGuard muestra la pantalla de login inline; con sesión,
 * "/" resuelve el módulo correcto por rol vía HomeRedirect.
 */
export function resolveLoginRedirect(redirect: string | null): string {
  if (!redirect || !redirect.startsWith("/") || redirect.startsWith("//")) return "/";
  const path = redirect.split(/[?#]/)[0];
  if (path === "/login" || path.startsWith("/login/")) return "/";
  return redirect;
}

function LoginRedirect() {
  const searchStr = useLocation({ select: (l) => l.searchStr });
  const safe = resolveLoginRedirect(new URLSearchParams(searchStr ?? "").get("redirect"));
  const parsed = new URL(safe, "http://localhost");
  const search = parsed.search ? Object.fromEntries(parsed.searchParams) : undefined;
  const hash = parsed.hash ? parsed.hash.slice(1) : undefined;
  return <Navigate to={parsed.pathname as never} search={search as never} hash={hash} replace />;
}

export const Route = createFileRoute("/_main/login")({
  component: LoginRedirect,
});
