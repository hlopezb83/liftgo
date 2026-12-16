import type { ComponentProps, Ref } from "react";
import { Slot } from "@radix-ui/react-slot";
import { cn } from "@/lib/utils";

export const SidebarGroup = ({ className, ref, ...props }: ComponentProps<"div"> & { ref?: Ref<HTMLDivElement> }) => {
  return (
    <div
      ref={ref}
      data-sidebar="group"
      className={cn("relative flex w-full min-w-0 flex-col p-2", className)}
      {...props}
    />
  );
};
SidebarGroup.displayName = "SidebarGroup";

export const SidebarGroupLabel = ({ className, asChild = false, ref, ...props }: ComponentProps<"div"> & { asChild?: boolean } & { ref?: Ref<HTMLDivElement> }) => {
  const Comp = asChild ? Slot : "div";
  return (
    <Comp
      ref={ref}
      data-sidebar="group-label"
      className={cn(
        "flex h-8 shrink-0 items-center rounded-md px-2 text-xs font-medium text-sidebar-foreground/70 outline-none ring-sidebar-ring transition-[margin,opacity] duration-200 ease-linear focus-visible:ring-2 [&>svg]:size-4 [&>svg]:shrink-0",
        "group-data-[collapsible=icon]:-mt-8 group-data-[collapsible=icon]:opacity-0",
        className,
      )}
      {...props}
    />
  );
};
SidebarGroupLabel.displayName = "SidebarGroupLabel";

export const SidebarGroupContent = ({ className, ref, ...props }: ComponentProps<"div"> & { ref?: Ref<HTMLDivElement> }) => {
  return (
    <div ref={ref} data-sidebar="group-content" className={cn("w-full text-sm", className)} {...props} />
  );
};
SidebarGroupContent.displayName = "SidebarGroupContent";
