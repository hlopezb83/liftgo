import type { HTMLAttributes, Ref } from "react";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const alertVariants = cva(
  "relative w-full rounded-lg border p-4 [&>svg~*]:pl-7 [&>svg+div]:translate-y-[-3px] [&>svg]:absolute [&>svg]:left-4 [&>svg]:top-4 [&>svg]:text-foreground",
  {
    variants: {
      variant: {
        default: "bg-background text-foreground",
        destructive: "border-destructive/50 text-destructive-text dark:border-destructive [&>svg]:text-destructive-text",
        warning: "border-warning/50 text-warning-text dark:border-warning [&>svg]:text-warning-text",
        success: "border-success/50 text-success dark:border-success [&>svg]:text-success",
        info: "border-info/50 text-info-text dark:border-info [&>svg]:text-info-text",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

const Alert = ({ className, variant, ref, ...props }: HTMLAttributes<HTMLDivElement> & VariantProps<typeof alertVariants> & { ref?: Ref<HTMLDivElement> }) => {
  return (
    <div ref={ref} role="alert" className={cn(alertVariants({ variant }), className)} {...props} />
  );
};
Alert.displayName = "Alert";

const AlertTitle = ({ className, children, ref, ...props }: HTMLAttributes<HTMLParagraphElement> & { ref?: Ref<HTMLParagraphElement> }) => {
  return (
    <p ref={ref} className={cn("mb-1 font-medium leading-none tracking-tight", className)} {...props}>
      {children}
    </p>
  );
};
AlertTitle.displayName = "AlertTitle";

const AlertDescription = ({ className, ref, ...props }: HTMLAttributes<HTMLParagraphElement> & { ref?: Ref<HTMLParagraphElement> }) => {
  return (
    <div ref={ref} className={cn("text-sm [&_p]:leading-relaxed", className)} {...props} />
  );
};
AlertDescription.displayName = "AlertDescription";

export { Alert, AlertTitle, AlertDescription };
