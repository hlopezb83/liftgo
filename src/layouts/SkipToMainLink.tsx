import { Link, useLocation } from "@tanstack/react-router";
import type { RefObject } from "react";

export function SkipToMainLink({ mainRef }: { mainRef: RefObject<HTMLElement | null> }) {
  const location = useLocation();
  return (
    <Link
      to={location.pathname}
      search={location.search}
      hash="main-content"
      state={location.state}
      onClick={(event) => {
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        // Native hash navigation discards TanStack history state, including
        // the exact list origin used by nested detail return actions.
        mainRef.current?.focus({ preventScroll: true });
        mainRef.current?.scrollTo({ top: 0 });
      }}
      className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:top-2 focus:left-2 focus:px-4 focus:py-2 focus:rounded-md focus:bg-primary focus:text-primary-foreground focus:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      Saltar al contenido
    </Link>
  );
}
