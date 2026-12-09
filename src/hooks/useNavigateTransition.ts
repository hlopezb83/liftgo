import { useNavigate, useRouter, type HistoryState } from "@tanstack/react-router";
import { useCallback } from "react";
import { hrefTarget } from "@/lib/navigation/hrefTarget";

type NavigateTransitionOptions = { replace?: boolean; state?: HistoryState };

type PartialPath = { pathname?: string; search?: string; hash?: string };

export type NavigateTransitionFn = {
  (to: string | PartialPath, options?: NavigateTransitionOptions): void;
  (delta: number): void;
};

function toHref(to: string | PartialPath): string {
  if (typeof to === "string") return to;
  const search = to.search ? (to.search.startsWith("?") ? to.search : `?${to.search}`) : "";
  const hash = to.hash ? (to.hash.startsWith("#") ? to.hash : `#${to.hash}`) : "";
  return `${to.pathname ?? "."}${search}${hash}`;
}

/**
 * Navegación imperativa de la app sobre TanStack Router. TanStack ya envuelve
 * cada navegación en `startTransition`; este hook conserva el contrato de
 * hrefs internos (`"/invoices?status=overdue"`, `{ pathname, search }`) y el
 * historial relativo (`navigate(-1)`) que usan los callsites.
 *
 *   const navigate = useNavigateTransition();
 *   navigate("/reports");
 *   navigate(-1);
 */
export function useNavigateTransition(): NavigateTransitionFn {
  const navigate = useNavigate();
  const router = useRouter();
  return useCallback((to: string | PartialPath | number, options?: NavigateTransitionOptions) => {
    if (typeof to === "number") {
      router.history.go(to);
      return;
    }
    const target = hrefTarget(toHref(to));
    void navigate({
      to: target.to,
      search: target.search,
      hash: target.hash,
      state: options?.state,
      replace: options?.replace,
    });
  }, [navigate, router]) as NavigateTransitionFn;
}
