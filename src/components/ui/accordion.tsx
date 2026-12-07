import type { ComponentPropsWithoutRef, ElementRef, Ref } from "react";
import * as AccordionPrimitive from "@radix-ui/react-accordion";
import { ChevronDownIcon } from "@/components/icons";

import { cn } from "@/lib/utils";

const Accordion = AccordionPrimitive.Root;

const AccordionItem = ({ className, ref, ...props }: ComponentPropsWithoutRef<typeof AccordionPrimitive.Item> & { ref?: Ref<ElementRef<typeof AccordionPrimitive.Item>> }) => {
  return (
    <AccordionPrimitive.Item ref={ref} className={cn("border-b", className)} {...props} />
  );
};
AccordionItem.displayName = "AccordionItem";

const AccordionTrigger = ({ className, children, ref, ...props }: ComponentPropsWithoutRef<typeof AccordionPrimitive.Trigger> & { ref?: Ref<ElementRef<typeof AccordionPrimitive.Trigger>> }) => {
  return (
    <AccordionPrimitive.Header className="flex">
    <AccordionPrimitive.Trigger
      ref={ref}
      className={cn(
        "flex flex-1 select-none items-center justify-between rounded-sm py-4 font-medium transition-colors hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&[data-state=open]>svg]:rotate-180",
        className,
      )}
      {...props}
    >
      {children}
      <ChevronDownIcon className="h-4 w-4 shrink-0 transition-transform duration-200" />
    </AccordionPrimitive.Trigger>
  </AccordionPrimitive.Header>
  );
};
AccordionTrigger.displayName = AccordionPrimitive.Trigger.displayName;

const AccordionContent = ({ className, children, ref, ...props }: ComponentPropsWithoutRef<typeof AccordionPrimitive.Content> & { ref?: Ref<ElementRef<typeof AccordionPrimitive.Content>> }) => {
  return (
    <AccordionPrimitive.Content
    ref={ref}
    className="overflow-hidden text-sm transition-[height] data-[state=closed]:animate-accordion-up data-[state=open]:animate-accordion-down"
    {...props}
  >
    <div className={cn("pb-4 pt-0", className)}>{children}</div>
  </AccordionPrimitive.Content>
  );
};

AccordionContent.displayName = AccordionPrimitive.Content.displayName;

export { Accordion, AccordionItem, AccordionTrigger, AccordionContent };
