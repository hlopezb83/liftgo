export function resolvePortalRedirect(raw: string | null): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) return "/";
  const path = raw.split(/[?#]/)[0];
  const isPortalPath = path === "/portal" || path.startsWith("/portal/");
  const isPortalLogin = path === "/portal/login" || path.startsWith("/portal/login/");
  return isPortalPath && !isPortalLogin ? raw : "/";
}
