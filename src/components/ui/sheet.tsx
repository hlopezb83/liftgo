import * as SheetPrimitive from "@radix-ui/react-dialog";
import { cva, type VariantProps } from "class-variance-authority";
import { X } from "@/components/icons";
import type { ComponentPropsWithoutRef, ElementRef, HTMLAttributes, Ref } from "react";
import { preserveToastInteraction } from "@/components/ui/notification-interaction";
import { cn } from "@/lib/utils";

const Sheet = SheetPrimitive.Root;

const SheetTrigger = SheetPrimitive.Trigger;

const SheetClose = SheetPrimitive.Close;

const SheetPortal = SheetPrimitive.Portal;

const SheetOverlay = ({ className, ref, ...props }: ComponentPropsWithoutRef<typeof SheetPrimitive.Overlay> & { ref?: Ref<ElementRef<typeof SheetPrimitive.Overlay>> }) => {
  return (
    <SheetPrimitive.Overlay
    className={cn(
      "fixed inset-0 z-50 bg-foreground/30 dark:bg-black/60 backdrop-blur-[2px] data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=open]:duration-250 data-[state=closed]:duration-200 data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0",
      className,
    )}
    {...props}
    ref={ref}
  />
  );
};
SheetOverlay.displayName = SheetPrimitive.Overlay.displayName;

const sheetVariants = cva(
  "fixed z-50 gap-4 overscroll-contain bg-background p-6 shadow-lg ease-[var(--ease-drawer)] data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:duration-200 data-[state=open]:duration-250",
  {
    variants: {
      side: {
        top: "inset-x-0 top-0 border-b data-[state=closed]:slide-out-to-top data-[state=open]:slide-in-from-top",
        bottom:
          "inset-x-0 bottom-0 border-t data-[state=closed]:slide-out-to-bottom data-[state=open]:slide-in-from-bottom",
        left: "inset-y-0 left-0 h-full w-full border-r data-[state=closed]:slide-out-to-left data-[state=open]:slide-in-from-left sm:max-w-sm",
        right:
          "inset-y-0 right-0 h-full w-full border-l data-[state=closed]:slide-out-to-right data-[state=open]:slide-in-from-right sm:max-w-sm",
      },
    },
    defaultVariants: {
      side: "right",
    },
  },
);

interface SheetContentProps
  extends ComponentPropsWithoutRef<typeof SheetPrimitive.Content>,
    VariantProps<typeof sheetVariants> {}

const SheetContent = ({ side = "right", className, children, ref, onInteractOutside, ...props }: SheetContentProps & { ref?: Ref<ElementRef<typeof SheetPrimitive.Content>> }) => {
  return (
    <SheetPortal>
      <SheetOverlay />
      <SheetPrimitive.Content ref={ref} className={cn(sheetVariants({ side }), className)} {...props}
        onInteractOutside={(event) => preserveToastInteraction(event, onInteractOutside)}>
        {children}
        {/* GUI-FE-10: área táctil ≥44px sin mover el ícono (padding + margen negativo). */}
        {/* R6-FE-09: touch:p-3 daba 40px; min 44×44 en táctil. */}
        <SheetPrimitive.Close className="absolute right-3 top-3 z-20 inline-flex h-8 w-8 items-center justify-center rounded-sm opacity-70 ring-offset-background transition-opacity data-[state=open]:bg-secondary hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none touch:h-11 touch:w-11 touch:-m-1.5">
          <X className="h-4 w-4" />
          <span className="sr-only">Cerrar</span>
        </SheetPrimitive.Close>
      </SheetPrimitive.Content>
    </SheetPortal>
  );
};
SheetContent.displayName = SheetPrimitive.Content.displayName;

const SheetHeader = ({ className, ...props }: HTMLAttributes<HTMLDivElement>) => (
  <div className={cn("flex flex-col space-y-2 pr-8 text-center sm:text-left", className)} {...props} />
);
SheetHeader.displayName = "SheetHeader";

const SheetFooter = ({ className, ...props }: HTMLAttributes<HTMLDivElement>) => (
  <div className={cn("flex flex-col-reverse gap-2 sm:flex-row sm:justify-end sm:gap-2 sm:space-x-0", className)} {...props} />
);
SheetFooter.displayName = "SheetFooter";

const SheetTitle = ({ className, ref, ...props }: ComponentPropsWithoutRef<typeof SheetPrimitive.Title> & { ref?: Ref<ElementRef<typeof SheetPrimitive.Title>> }) => {
  return (
    <SheetPrimitive.Title ref={ref} className={cn("text-lg font-semibold text-foreground", className)} {...props} />
  );
};
SheetTitle.displayName = SheetPrimitive.Title.displayName;

const SheetDescription = ({ className, ref, ...props }: ComponentPropsWithoutRef<typeof SheetPrimitive.Description> & { ref?: Ref<ElementRef<typeof SheetPrimitive.Description>> }) => {
  return (
    <SheetPrimitive.Description ref={ref} className={cn("text-sm text-muted-foreground", className)} {...props} />
  );
};
SheetDescription.displayName = SheetPrimitive.Description.displayName;

export {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetOverlay,
  SheetPortal,
  SheetTitle,
  SheetTrigger,
};
