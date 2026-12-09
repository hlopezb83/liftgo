import { useBlocker, useRouter } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import type { ConfirmOptions } from "@/components/feedback/confirmContext";
import { useConfirm } from "@/components/feedback/useConfirm";

/**
 * UX-A4 + R16 F-03: bloquea la navegación cuando el formulario tiene cambios sin guardar.
 *
 * Acepta `boolean` (legacy) o `() => boolean` (recomendado). El getter se evalúa
 * DENTRO del callback del blocker → lee refs/formState al momento de bloquear,
 * lo que resuelve la carrera `justSavedRef=true → reset() → navigate()` en el mismo tick.
 */
export function useUnsavedChangesGuard(isDirty: boolean | (() => boolean), options?: ConfirmOptions, blockSearchChanges: boolean | ((search: string) => string | null) = false) {
  const confirm = useConfirm();
  const optionsRef = useRef(options);
  useEffect(() => { optionsRef.current = options; }, [options]);

  const getter = typeof isDirty === "function" ? isDirty : () => isDirty;
  const getterRef = useRef(getter);
  useEffect(() => {
    getterRef.current = getter;
  });

  // Aviso nativo del navegador al recargar o cerrar. Solo se suscribe cuando
  // el flag booleano indica cambios sin guardar; si se pasa un getter dinámico,
  // se suscribe siempre y consulta el getter en el momento del evento.
  const shouldSubscribe = typeof isDirty === "function" ? true : isDirty;
  useEffect(() => {
    if (!shouldSubscribe) return;
    const handler = (e: BeforeUnloadEvent) => {
      if (!getterRef.current()) return;
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [shouldSubscribe]);

  // Navegación interna: bloquea y pide confirmación async.
  const router = useRouter();
  const blocker = useBlocker({
    shouldBlockFn: ({ current, next }) => {
      if (!getterRef.current()) return false;
      if (current.pathname !== next.pathname) return true;
      const currentSearch = router.options.stringifySearch(current.search);
      const nextSearch = router.options.stringifySearch(next.search);
      return typeof blockSearchChanges === "function"
        ? blockSearchChanges(currentSearch) !== blockSearchChanges(nextSearch)
        : blockSearchChanges && currentSearch !== nextSearch;
    },
    withResolver: true,
    enableBeforeUnload: false,
  });
  // Capturar los métodos del intento actual: un aviso viejo no debe resolver
  // un intento más nuevo que reemplazó su resolver.
  const { status, proceed, reset } = blocker;

  useEffect(() => {
    if (status !== "blocked") return;
    void (async () => {
      const ok = await confirm({
        title: "¿Descartar cambios?",
        description: "Tienes cambios sin guardar. Si continúas, se perderán.",
        confirmLabel: "Descartar",
        cancelLabel: "Seguir editando",
        destructive: true,
        ...optionsRef.current,
      });
      if (ok) proceed?.();
      else reset?.();
    })();
  }, [status, proceed, reset, confirm]);
}
