import { FilterIcon } from "@/components/icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import type { ReactNode } from "react";

interface Props {
  filters: ReactNode;
  inSheet: boolean;
  hasActive?: boolean;
  activeCount?: number;
  onClear?: () => void;
  open: boolean;
  onOpenChange: (v: boolean) => void;
}

export function FiltersSlot({ filters, inSheet, hasActive = false, activeCount = 0, onClear, open, onOpenChange }: Props) {
  if (!filters) return null;
  if (!inSheet) return <>{filters}</>;
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetTrigger asChild>
        <Button type="button" data-list-filters-trigger variant="outline" size="sm" className="touch:h-11 w-auto justify-start gap-2">
          <FilterIcon className="h-4 w-4" />
          <span>{hasActive ? "Filtros activos" : "Filtros"}</span>
          {activeCount > 0 && (
            <Badge variant="secondary" className="h-5 min-w-5 px-1.5 text-3xs tabular-nums">
              {activeCount}
            </Badge>
          )}
        </Button>
      </SheetTrigger>
      <SheetContent side="bottom" className="max-h-[85dvh] overflow-y-auto pb-[max(1rem,env(safe-area-inset-bottom))]">
        <SheetHeader className="text-left">
          <SheetTitle>Filtros</SheetTitle>
          <SheetDescription className="sr-only">Filtra los resultados de la lista actual.</SheetDescription>
        </SheetHeader>
        <div className="mt-4 space-y-3">{filters}</div>
        <SheetFooter className="mt-6 flex-row gap-2 sm:justify-end">
          {hasActive && onClear && (
            <Button type="button" variant="outline" className="flex-1 touch:min-h-11 sm:flex-none" onClick={onClear}>
              Limpiar
            </Button>
          )}
          <SheetClose asChild>
            <Button type="button" className="flex-1 touch:min-h-11 sm:flex-none">
              Listo
            </Button>
          </SheetClose>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
