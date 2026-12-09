import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import {
  TextField,
  NumberField,
  SelectField,
  SwitchField,
  type SelectOption,
} from "@/components/forms/fields";
import { FormDialog, FormDialogFooter } from "@/components/forms/FormDialog";
import { FormDialogCancelButton } from "@/components/forms/FormDialogCancelButton";
import { FormSection } from "@/components/forms/FormSection";
import { Button } from "@/components/ui/button";
import { Form } from "@/components/ui/form";
import { typedZodResolver } from "@/lib/forms/zodResolver";
import { useUpsertBankAccount, type BankAccount } from "../hooks/useBankAccounts";
import { useBankAccountHasLines } from "../hooks/useBankStatementLines";

interface Props {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  initial?: BankAccount | null;
}

const schema = z.object({
  name: z.string().trim().min(1, "El nombre es requerido"),
  bank: z.string().trim().min(1, "El banco es requerido"),
  last4: z
    .string()
    .default("")
    .refine((v) => !v || /^\d{1,4}$/.test(v), { message: "Solo dígitos, máx 4" }),
  currency: z.enum(["MXN", "USD"]).default("MXN"),
  initialBalance: z.number({ error: "Monto inválido" }).default(0),
  isActive: z.boolean().default(true),
  notes: z.string().default(""),
});
type FormValues = z.input<typeof schema>;

const emptyValues: FormValues = {
  name: "", bank: "", last4: "", currency: "MXN",
  initialBalance: 0, isActive: true, notes: "",
};

function valuesFor(initial?: BankAccount | null): FormValues {
  if (!initial) return { ...emptyValues };
  return {
    name: initial.name,
    bank: initial.bank,
    last4: initial.last4 ?? "",
    currency: initial.currency === "USD" ? "USD" : "MXN",
    initialBalance: Number(initial.initial_balance) || 0,
    isActive: initial.is_active,
    notes: initial.notes ?? "",
  };
}

const CURRENCY_OPTIONS: SelectOption[] = [
  { value: "MXN", label: "MXN" },
  { value: "USD", label: "USD" },
];

function currencyDescription(editing: boolean, isError: boolean, unverified: boolean, locked: boolean) {
  if (editing && isError) return "No se pudo verificar el historial. La moneda permanece bloqueada.";
  if (unverified) return "Verificando movimientos importados…";
  if (locked) return "La moneda no se puede cambiar porque la cuenta tiene movimientos importados. Crea una cuenta nueva si necesitas otra moneda.";
  return undefined;
}

type SessionDialogState = { isPending: boolean; isDirty: boolean };

export function BankAccountFormDialog({ open, onOpenChange, initial }: Props) {
  const [dialogState, setDialogState] = useState<SessionDialogState>({ isPending: false, isDirty: false });

  return (
    <FormDialog
      isPending={open && dialogState.isPending}
      isDirty={open && dialogState.isDirty}
      open={open}
      onOpenChange={onOpenChange}
      title={initial ? "Editar cuenta bancaria" : "Nueva cuenta bancaria"}
    >
      {open ? (
        <BankAccountFormSession
          key={initial?.id ?? "new"}
          onOpenChange={onOpenChange}
          initial={initial}
          onDialogStateChange={setDialogState}
        />
      ) : null}
    </FormDialog>
  );
}

function BankAccountFormSession({
  onOpenChange,
  initial,
  onDialogStateChange,
}: Omit<Props, "open"> & { onDialogStateChange: (state: SessionDialogState) => void }) {
  const upsert = useUpsertBankAccount();
  const form = useForm<FormValues, unknown, z.output<typeof schema>>({
    resolver: typedZodResolver(schema),
    defaultValues: valuesFor(initial),
    mode: "onChange",
  });

  useEffect(() => {
    onDialogStateChange({ isPending: upsert.isPending, isDirty: form.formState.isDirty });
  }, [onDialogStateChange, upsert.isPending, form.formState.isDirty]);

  useEffect(() => () => onDialogStateChange({ isPending: false, isDirty: false }), [onDialogStateChange]);

  // F8: cambiar la moneda de una cuenta con movimientos importados rompe el
  // scoring FX del matching. Bloqueamos el campo en edición cuando hay líneas.
  const history = useBankAccountHasLines(initial?.id ?? null, true);
  const currencyUnverified = !!initial && (!history.isSuccess || history.isFetching);
  const currencyLocked = !!initial && (currencyUnverified || history.data === true);

  const onSubmit = form.handleSubmit((values) => {
    if (initial && values.currency !== initial.currency && currencyLocked) {
      form.setError("currency", { message: "La moneda no puede cambiar hasta verificar que no hay movimientos importados." });
      return;
    }
    upsert.mutate(
      {
        id: initial?.id,
        name: values.name.trim(),
        bank: values.bank.trim(),
        last4: (values.last4 ?? "").trim() || null,
        currency: (values.currency ?? "MXN") as "MXN" | "USD",
        initial_balance: Number(values.initialBalance ?? 0) || 0,
        is_active: values.isActive ?? true,
        notes: (values.notes ?? "").trim() || null,
      },
      { onSuccess: () => onOpenChange(false) },
    );
  });

  return (
    <Form {...form}>
      <form onSubmit={onSubmit} className="space-y-4">
          <FormSection title="Identidad" first>
            <TextField
              control={form.control}
              name="name"
              label="Nombre interno"
              required
              placeholder="BBVA Operaciones"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <TextField control={form.control} name="bank" label="Banco" required placeholder="BBVA" />
              <TextField control={form.control} name="last4" label="Últimos 4" inputMode="numeric" maxLength={4} />
            </div>
          </FormSection>
          <FormSection title="Condiciones">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <SelectField
                control={form.control}
                name="currency"
                label="Moneda"
                options={CURRENCY_OPTIONS}
                disabled={currencyLocked}
                description={currencyDescription(!!initial, history.isError, currencyUnverified, currencyLocked)}
              />
              <NumberField
                control={form.control}
                name="initialBalance"
                label="Saldo inicial"
                step={0.01}
                nullOnEmpty={false}
              />
            </div>
            {initial && history.isError && (
              <div role="alert" className="text-sm">
                <Button type="button" variant="outline" size="sm" onClick={() => { void history.refetch(); }} disabled={history.isFetching}>
                  Reintentar verificación de moneda
                </Button>
              </div>
            )}
            <SwitchField control={form.control} name="isActive" label="Activa" />
          </FormSection>
          <FormSection title="Interno">
            <TextField control={form.control} name="notes" label="Notas" />
          </FormSection>
          <FormDialogFooter>
            <FormDialogCancelButton onCancel={() => onOpenChange(false)} disabled={upsert.isPending} />
            <Button type="submit" disabled={upsert.isPending}>
              {initial ? "Guardar" : "Agregar cuenta"}
            </Button>
          </FormDialogFooter>
        </form>
      </Form>
  );
}
