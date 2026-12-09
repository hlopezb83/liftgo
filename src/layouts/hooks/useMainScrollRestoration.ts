import { useLocation, useRouter, type ParsedLocation } from "@tanstack/react-router";
import { useEffect, useLayoutEffect, useState, type RefObject } from "react";

type NavigationType = "POP" | "PUSH" | "REPLACE";

/** TS-04: cada entrada del historial conserva su identidad nativa. */
function historyEntryKey(location: ParsedLocation): string {
  const hash = location.hash ? `#${location.hash}` : "";
  return location.state.__TSR_key ?? location.state.key ?? `${location.pathname}${location.searchStr}${hash}`;
}

/** Tipo de la última navegación del historial; back/forward/go cuentan como POP. */
function useNavigationType(): NavigationType {
  const router = useRouter();
  const [navType, setNavType] = useState<NavigationType>("POP");
  useEffect(() => router.history.subscribe(({ action }) => {
    setNavType(action.type === "PUSH" || action.type === "REPLACE" ? action.type : "POP");
  }), [router]);
  return navType;
}

/**
 * Restaura el scroll del elemento `<main>` al navegar:
 *  - PUSH/REPLACE → resetea a 0 (nueva ruta = arriba).
 *  - POP (back/forward) → restaura el scroll guardado para esa `locationKey`.
 *
 * Guarda el scroll actual antes de que la ruta cambie usando `beforeunload`
 * es innecesario aquí porque persiste sólo mientras el SPA vive.
 */
const scrollByKey = new Map<string, number>();

// B-6: el Map vive a nivel módulo y crecía sin tope con cada locationKey
// visitada. Se acota a las 50 entradas más recientes (los Map iteran en orden
// de inserción: la primera llave es la más vieja).
const MAX_SCROLL_ENTRIES = 50;

function rememberScroll(key: string, top: number) {
  // Re-insertar para refrescar el orden de inserción (LRU simple).
  scrollByKey.delete(key);
  scrollByKey.set(key, top);
  if (scrollByKey.size > MAX_SCROLL_ENTRIES) {
    const first = scrollByKey.keys().next().value;
    if (first !== undefined) scrollByKey.delete(first);
  }
}

export function useMainScrollRestoration(ref: RefObject<HTMLElement | null>) {
  const locationKey = useLocation({ select: historyEntryKey });
  const navType = useNavigationType();

  // Guardar scroll antes de que el layout se re-pinte con la nueva ruta.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const key = locationKey;
    const onScroll = () => {
      rememberScroll(key, el.scrollTop);
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      el.removeEventListener("scroll", onScroll);
    };
  }, [ref, locationKey]);

  // Aplicar scroll (restore o reset) sincronizado con el paint.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    // React Compiler advierte por mutar `ref.current`, pero acá el ref apunta al
    // DOM (<main>) y la mutación es sobre el nodo, no sobre el objeto ref.
    // eslint-disable-next-line react-compiler/react-compiler
    el.scrollTop = navType === "POP" ? (scrollByKey.get(locationKey) ?? 0) : 0;
  }, [ref, locationKey, navType]);
}
