import type { ComponentPropsWithoutRef, ElementRef, HTMLAttributes, Ref } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { CloseIcon } from "@/components/icons";
import { preserveToastInteraction } from "@/components/ui/notification-interaction";

import { cn } from "@/lib/utils";

const Dialog = DialogPrimitive.Root;

const DialogTrigger = DialogPrimitive.Trigger;

const DialogPortal = DialogPrimitive.Portal;

const DialogClose = DialogPrimitive.Close;

const DialogOverlay = ({
  className,
  instant,
  ref,
  ...props
}: ComponentPropsWithoutRef<typeof DialogPrimitive.Overlay> & {
  instant?: boolean;
  ref?: Ref<ElementRef<typeof DialogPrimitive.Overlay>>;
}) => {
  return (
    <DialogPrimitive.Overlay
    ref={ref}
    className={cn(
      "fixed inset-0 z-50 bg-foreground/30 dark:bg-black/60 backdrop-blur-[2px]",
      instant
        ? "data-[state=open]:animate-none data-[state=closed]:animate-none data-[state=open]:duration-0 data-[state=closed]:duration-0"
        : "data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=open]:duration-200 data-[state=closed]:duration-150 data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0",
      className,
    )}
    {...props}
  />
  );
};
DialogOverlay.displayName = DialogPrimitive.Overlay.displayName;

const DialogContent = ({
  className,
  children,
  instant,
  ref,
  onInteractOutside,
  ...props
}: ComponentPropsWithoutRef<typeof DialogPrimitive.Content> & {
  instant?: boolean;
  ref?: Ref<ElementRef<typeof DialogPrimitive.Content>>;
}) => {
  return (
    <DialogPortal>
    <DialogOverlay instant={instant} />
    <DialogPrimitive.Content
      ref={ref}
      className={cn(
        "fixed left-[50%] top-[50%] z-50 grid w-[calc(100%-1rem)] max-w-lg max-h-[90dvh] translate-x-[-50%] translate-y-[-50%] gap-4 overflow-y-auto overscroll-contain border bg-background p-6 shadow-lg sm:rounded-lg",
        instant
          ? "data-[state=open]:animate-none data-[state=closed]:animate-none data-[state=open]:duration-0 data-[state=closed]:duration-0"
          : "ease-[var(--ease-out-ui)] data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=open]:duration-200 data-[state=closed]:duration-150 data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95",
        className,
      )}
      {...props}
      data-toast-viewport="dialog"
      onInteractOutside={(event) => preserveToastInteraction(event, onInteractOutside)}
    >
      {children}
      {/* R6-FE-09: touch:p-3 daba 40px; min 44×44 en táctil. */}
      <DialogPrimitive.Close className="absolute right-3 top-3 z-20 inline-flex h-8 w-8 items-center justify-center rounded-sm opacity-70 ring-offset-background transition-opacity data-[state=open]:bg-accent data-[state=open]:text-muted-foreground hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none touch:h-11 touch:w-11 touch:-m-1.5">
        <CloseIcon className="h-4 w-4" />
        <span className="sr-only">Cerrar</span>
      </DialogPrimitive.Close>
    </DialogPrimitive.Content>
  </DialogPortal>
  );
};
DialogContent.displayName = DialogPrimitive.Content.displayName;

const DialogHeader = ({ className, ...props }: HTMLAttributes<HTMLDivElement>) => (
  <div className={cn("flex flex-col space-y-1.5 pr-8 text-center sm:text-left", className)} {...props} />
);
DialogHeader.displayName = "DialogHeader";

// R6-B5.2: footer unificado — acciones a la derecha con `gap-2`; el padding
// horizontal (24px) lo aporta el DialogContent (`p-6`).
const DialogFooter = ({ className, ...props }: HTMLAttributes<HTMLDivElement>) => (
  <div className={cn("flex flex-col-reverse gap-2 sm:flex-row sm:justify-end sm:gap-2 sm:space-x-0", className)} {...props} />
);
DialogFooter.displayName = "DialogFooter";

const DialogTitle = ({ className, ref, ...props }: ComponentPropsWithoutRef<typeof DialogPrimitive.Title> & { ref?: Ref<ElementRef<typeof DialogPrimitive.Title>> }) => {
  return (
    <DialogPrimitive.Title
    ref={ref}
    className={cn("text-lg font-semibold leading-none tracking-tight", className)}
    {...props}
  />
  );
};
DialogTitle.displayName = DialogPrimitive.Title.displayName;

const DialogDescription = ({ className, ref, ...props }: ComponentPropsWithoutRef<typeof DialogPrimitive.Description> & { ref?: Ref<ElementRef<typeof DialogPrimitive.Description>> }) => {
  return (
    <DialogPrimitive.Description ref={ref} className={cn("text-sm text-muted-foreground", className)} {...props} />
  );
};
DialogDescription.displayName = DialogPrimitive.Description.displayName;

export {
  Dialog,
  DialogPortal,
  DialogOverlay,
  DialogClose,
  DialogTrigger,
  DialogContent,
  DialogHeader,
  DialogFooter,
  DialogTitle,
  DialogDescription,
};
