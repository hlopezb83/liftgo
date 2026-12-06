import { type FieldPath, type FieldValues, type Control } from "react-hook-form";
import { RequiredMark } from "@/components/forms/RequiredMark";
import { FormField, FormItem, FormLabel, FormControl, FormMessage, FormDescription } from "@/components/ui/form";
import { Input } from "@/components/ui/input";

interface TextFieldProps<TFieldValues extends FieldValues, TContext = unknown, TTransformedValues = TFieldValues> {
  control: Control<TFieldValues, TContext, TTransformedValues>;
  name: FieldPath<TFieldValues>;
  label: string;
  description?: string;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  type?: "text" | "email" | "url" | "tel" | "password" | "time" | "date" | "number";
  autoComplete?: string;
  inputMode?: React.ComponentProps<"input">["inputMode"];
  maxLength?: number;
  spellCheck?: boolean;
  className?: string;
}

/**
 * Text input estándar. Envuelve FormField + FormItem + FormLabel + FormControl + FormMessage.
 * Estado de error, focus y label vienen incluidos por defecto.
 */
export function TextField<TFieldValues extends FieldValues, TContext = unknown, TTransformedValues = TFieldValues>({
  control,
  name,
  label,
  description,
  placeholder,
  required,
  disabled,
  type = "text",
  autoComplete,
  inputMode,
  maxLength,
  spellCheck,
  className,
}: TextFieldProps<TFieldValues, TContext, TTransformedValues>) {
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem className={className}>
          <FormLabel>
            {label}
            {required && <RequiredMark />}
          </FormLabel>
          <FormControl>
            <Input
              {...field}
              value={field.value ?? ""}
              type={type}
              placeholder={placeholder}
              disabled={disabled}
              autoComplete={autoComplete}
              inputMode={inputMode}
              maxLength={maxLength}
              spellCheck={spellCheck}
            />
          </FormControl>
          {description && <FormDescription>{description}</FormDescription>}
          <FormMessage />
        </FormItem>
      )}
    />
  );
}
