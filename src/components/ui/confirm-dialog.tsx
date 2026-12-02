import type { ComponentProps, ReactNode, MouseEvent as ReactMouseEvent } from "react";
import { SpinnerIcon } from "@/components/icons";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { cn } from "@/lib/utils";

interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  descriptionNode?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  loading?: boolean;
  hideConfirm?: boolean;
  onConfirm?: () => void;
  /** Opt-in: destino de foco al cerrar (p. ej. cuando se abrió desde un menú desmontable). */
  onCloseAutoFocus?: ComponentProps<typeof AlertDialogContent>["onCloseAutoFocus"];
}

/**
 * Primitiva unificada para confirmaciones (default / destructive).
 * Reemplaza el uso directo de AlertDialog en flujos de confirmación.
 */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  descriptionNode,
  confirmLabel,
  cancelLabel = "Cancelar",
  destructive = false,
  loading = false,
  hideConfirm = false,
  onConfirm,
  onCloseAutoFocus,
}: ConfirmDialogProps) {
  const resolvedConfirmLabel = confirmLabel ?? (destructive ? "Eliminar" : "Confirmar");

  const handleConfirm = (event: ReactMouseEvent<HTMLButtonElement>) => {
    if (loading || !onConfirm) {
      event.preventDefault();
      return;
    }
    onConfirm();
  };

  return (
    <AlertDialog open={open} onOpenChange={(next) => { if (!loading || next) onOpenChange(next); }}>
      <AlertDialogContent
        aria-busy={loading || undefined}
        onEscapeKeyDown={(e) => { if (loading) e.preventDefault(); }}
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          {descriptionNode ? (
            <AlertDialogDescription asChild>
              <div>{descriptionNode}</div>
            </AlertDialogDescription>
          ) : description ? (
            <AlertDialogDescription>{description}</AlertDialogDescription>
          ) : null}
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={loading}>{cancelLabel}</AlertDialogCancel>
          {!hideConfirm && (
            <AlertDialogAction
              onClick={handleConfirm}
              disabled={loading}
              className={cn(
                destructive && "bg-destructive text-destructive-foreground hover:bg-destructive/90",
              )}
            >
              {loading && <SpinnerIcon aria-hidden="true" className="mr-2 h-4 w-4 animate-spin" />}
              {resolvedConfirmLabel}
            </AlertDialogAction>
          )}
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
