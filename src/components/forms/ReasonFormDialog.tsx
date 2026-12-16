import { useEffect, useMemo, type ReactNode } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { TextareaField } from "@/components/forms/fields";
import { FormDialog, FormDialogFooter } from "@/components/forms/FormDialog";
import { FormDialogCancelButton } from "@/components/forms/FormDialogCancelButton";
import { Button } from "@/components/ui/button";
import { Form } from "@/components/ui/form";
import { typedZodResolver } from "@/lib/forms/zodResolver";

interface ReasonFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: ReactNode;
  width?: "sm" | "md" | "lg";
  testId?: string;
  isPending?: boolean;
  label: string;
  placeholder?: string;
  rows?: number;
  required?: boolean;
  minLength?: number;
  minLengthMessage?: string;
  validateOnChange?: boolean;
  submitLabel: string;
  submitPendingLabel?: string;
  submitVariant?: "default" | "destructive";
  submitIcon?: ReactNode;
  cancelLabel?: string;
  beforeField?: ReactNode;
  afterField?: ReactNode;
  onSubmit: (trimmedReason: string) => void;
}

export function ReasonFormDialog({
  open,
  onOpenChange,
  title,
  description,
  width,
  testId,
  isPending = false,
  label,
  placeholder,
  rows = 3,
  required = false,
  minLength = 0,
  minLengthMessage,
  validateOnChange = false,
  submitLabel,
  submitPendingLabel,
  submitVariant = "default",
  submitIcon,
  cancelLabel,
  beforeField,
  afterField,
  onSubmit,
}: ReasonFormDialogProps) {
  const schema = useMemo(
    () =>
      z.object({
        reason:
          minLength > 0
            ? z
                .string()
                .transform((v) => v.trim())
                .pipe(z.string().min(minLength, minLengthMessage ?? `Mínimo ${minLength} caracteres`))
            : z.string(),
      }),
    [minLength, minLengthMessage],
  );

  const form = useForm<{ reason: string }, unknown, { reason: string }>({
    resolver: typedZodResolver(schema),
    defaultValues: { reason: "" },
    mode: validateOnChange ? "onChange" : "onSubmit",
  });

  useEffect(() => {
    if (open) form.reset({ reason: "" });
  }, [open, form]);

  const handleSubmit = form.handleSubmit((values) => onSubmit(values.reason.trim()));
  const disableSubmit = isPending || (validateOnChange && !form.formState.isValid);

  return (
    <FormDialog
      isPending={isPending}
      open={open}
      onOpenChange={onOpenChange}
      width={width}
      testId={testId}
      title={title}
      description={description}
    >
      <Form {...form}>
        <form onSubmit={handleSubmit} className="space-y-4">
          {beforeField}
          <TextareaField
            control={form.control}
            name="reason"
            label={label}
            required={required}
            rows={rows}
            placeholder={placeholder}
          />
          {afterField}
          <FormDialogFooter>
            <FormDialogCancelButton
              onCancel={() => onOpenChange(false)}
              disabled={isPending}
              label={cancelLabel}
            />
            <Button type="submit" variant={submitVariant} disabled={disableSubmit}>
              {submitIcon}
              {isPending && submitPendingLabel ? submitPendingLabel : submitLabel}
            </Button>
          </FormDialogFooter>
        </form>
      </Form>
    </FormDialog>
  );
}
