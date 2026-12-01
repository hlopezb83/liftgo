import { createFileRoute } from "@tanstack/react-router";
import { useSearchParams } from "@/lib/router-compat";
import { Navigate } from "@/lib/router-compat-ui";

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
  const [params] = useSearchParams();
  const safe = resolveLoginRedirect(params.get("redirect"));
  return <Navigate to={safe} replace />;
}

export const Route = createFileRoute("/_main/login")({
  component: LoginRedirect,
});
