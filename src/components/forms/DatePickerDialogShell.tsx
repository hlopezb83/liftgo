import { Button } from "@/components/ui/button";
import {
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { ReactNode } from "react";

interface DatePickerDialogShellProps {
  title: string;
  liveLabel: string;
  canClear: boolean;
  canApply: boolean;
  onClear: () => void;
  onCancel: () => void;
  onApply: () => void;
  contentClassName?: string;
  headerClassName?: string;
  descriptionClassName?: string;
  bodyClassName?: string;
  footerClassName?: string;
  children: ReactNode;
}

export function DatePickerDialogShell({
  title,
  liveLabel,
  canClear,
  canApply,
  onClear,
  onCancel,
  onApply,
  contentClassName = "max-w-fit p-0 gap-0",
  headerClassName = "px-5 pt-5 pb-3 border-b",
  descriptionClassName = "text-sm text-muted-foreground font-mono mt-1",
  bodyClassName = "p-3",
  footerClassName = "px-5 py-3 border-t flex-row justify-between sm:justify-between gap-2 max-md:[&_button]:min-h-11",
  children,
}: DatePickerDialogShellProps) {
  return (
    <DialogContent className={contentClassName}>
      <DialogHeader className={headerClassName}>
        <DialogTitle className="text-base">{title.replace(/\s*\*\s*$/, "")}</DialogTitle>
        <DialogDescription aria-live="polite" className={descriptionClassName}>
          {liveLabel}
        </DialogDescription>
      </DialogHeader>
      <div className={bodyClassName}>{children}</div>
      <DialogFooter className={footerClassName}>
        <Button type="button" variant="ghost" size="sm" onClick={onClear} disabled={!canClear}>
          Limpiar
        </Button>
        <div className="flex gap-2">
          <Button type="button" variant="outline" size="sm" onClick={onCancel}>
            Cancelar
          </Button>
          <Button type="button" size="sm" onClick={onApply} disabled={!canApply}>
            Aplicar
          </Button>
        </div>
      </DialogFooter>
    </DialogContent>
  );
}
