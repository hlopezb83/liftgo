import { lazy, Suspense, useEffect, useState } from "react";
import { SearchIcon } from "@/components/icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

const LazyGlobalSearch = lazy(() =>
  import("@/features/system").then((m) => ({ default: m.GlobalSearch })),
);

export function GlobalSearchTrigger() {
  const [activated, setActivated] = useState(false);

  useEffect(() => {
    if (activated) return;
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        const tag = (document.activeElement?.tagName || "").toLowerCase();
        const isInput =
          tag === "input" ||
          tag === "textarea" ||
          (document.activeElement as HTMLElement)?.isContentEditable;
        if (isInput) return;
        e.preventDefault();
        setActivated(true);
      }
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [activated]);

  const triggerButton = (
    <Button
      variant="outline"
      size="sm"
      onClick={() => setActivated(true)}
      className="h-8 gap-2 text-muted-foreground hover:text-foreground px-2.5 max-md:h-11 max-md:min-w-11 touch:h-11 touch:min-w-11"
      aria-label="Navegación rápida"
    >
      <SearchIcon className="h-3.5 w-3.5" />
      <span className="hidden md:inline text-xs">Ir a…</span>
      <Badge variant="secondary" className="hidden md:inline-flex text-3xs px-1.5 py-0 font-mono opacity-70">
        Ctrl+K
      </Badge>
    </Button>
  );

  if (!activated) return triggerButton;

  return (
    <Suspense fallback={triggerButton}>
      <LazyGlobalSearch defaultOpen />
    </Suspense>
  );
}
