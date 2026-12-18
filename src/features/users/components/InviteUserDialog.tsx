import { useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { FormDialog, FormDialogFooter } from "@/components/forms/FormDialog";
import { FormDialogCancelButton } from "@/components/forms/FormDialogCancelButton";
import { UserPlus } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { STAFF_ROLES, ROLE_LABELS, ROLE_COLORS } from "@/lib/constants";
import { typedZodResolver } from "@/lib/forms/zodResolver";
import type { AppRole } from "@/lib/rbac";
import { useInviteUser } from "../hooks/useUserManagement";

// SEC-B5: contraseña inicial opcional; misma regla que valida el servidor.
const PASSWORD_HINT =
  "La contraseña debe tener 12-72 caracteres e incluir mayúsculas, minúsculas, números y símbolos.";
const invitePasswordSchema = z
  .string()
  .min(12)
  .max(72)
  .regex(/[a-z]/)
  .regex(/[A-Z]/)
  .regex(/[0-9]/)
  .regex(/[^A-Za-z0-9]/);

// v7.226.0 · E2E-N7: validar email antes de invocar la edge function.
const inviteUserSchema = z.object({
  fullName: z.string().trim().min(1, "El nombre es requerido"),
  email: z.string().trim().pipe(z.email("Ingresa un correo válido")),
  password: z
    .string()
    .refine(
      (value) => !value.trim() || invitePasswordSchema.safeParse(value.trim()).success,
      PASSWORD_HINT,
    ),
  role: z.string().min(1),
});

type InviteUserFormValues = z.infer<typeof inviteUserSchema>;

const DEFAULT_INVITE_VALUES: InviteUserFormValues = {
  fullName: "",
  email: "",
  password: "",
  role: "dispatcher",
};

interface InviteUserDialogProps {
  onCreated: () => void;
  /**
   * Control externo opcional del estado abierto (p. ej. el CTA del EmptyState
   * de la página). Sin estas props el diálogo se auto-gestiona, como antes.
   */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

function RoleBadge({ role }: { role: AppRole }) {
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${ROLE_COLORS[role] ?? ""}`}>
      {ROLE_LABELS[role] || role}
    </span>
  );
}

function InviteUserFields({
  fullName,
  email,
  password,
  role,
  showPassword,
  emailError,
  passwordError,
  onFullNameChange,
  onEmailChange,
  onPasswordChange,
  onRoleChange,
  onTogglePassword,
}: {
  fullName: string;
  email: string;
  password: string;
  role: string;
  showPassword: boolean;
  emailError?: string;
  passwordError?: string;
  onFullNameChange: (value: string) => void;
  onEmailChange: (value: string) => void;
  onPasswordChange: (value: string) => void;
  onRoleChange: (value: string) => void;
  onTogglePassword: () => void;
}) {
  return (
    <div className="space-y-4 py-2">
      <div className="space-y-2">
        <Label htmlFor="inv-name">Nombre Completo</Label>
        <Input
          id="inv-name"
          value={fullName}
          onChange={(e) => onFullNameChange(e.target.value)}
          placeholder="Juan Pérez"
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="inv-email">Correo Electrónico</Label>
        <Input
          id="inv-email"
          type="email"
          value={email}
          onChange={(e) => onEmailChange(e.target.value)}
          placeholder="juan@empresa.com"
          aria-invalid={emailError ? true : undefined}
        />
        {emailError ? <p className="text-sm text-destructive">{emailError}</p> : null}
      </div>
      <div className="space-y-2">
        <Label htmlFor="inv-password">Contraseña inicial (opcional)</Label>
        <Input
          id="inv-password"
          type={showPassword ? "text" : "password"}
          autoComplete="new-password"
          maxLength={72}
          value={password}
          onChange={(e) => onPasswordChange(e.target.value)}
          aria-invalid={passwordError ? true : undefined}
        />
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs text-muted-foreground">
            Si la dejas vacía, se genera un enlace de acceso de un solo uso.
          </p>
          <Button type="button" variant="ghost" size="sm" onClick={onTogglePassword}>
            {showPassword ? "Ocultar" : "Mostrar"}
          </Button>
        </div>
        {passwordError ? <p className="text-sm text-destructive">{passwordError}</p> : null}
      </div>
      <div className="space-y-2">
        <Label htmlFor="inv-role">Rol</Label>
        <Select value={role} onValueChange={onRoleChange}>
          <SelectTrigger id="inv-role"><SelectValue /></SelectTrigger>
          <SelectContent>
            {STAFF_ROLES.map((r) => (
              <SelectItem key={r} value={r}>
                <RoleBadge role={r} />
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}

export function InviteUserDialog({ onCreated, open: openProp, onOpenChange }: InviteUserDialogProps) {
  const [internalOpen, setInternalOpen] = useState(false);
  const open = openProp ?? internalOpen;
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [showPassword, setShowPassword] = useState(false);
  const inviteUser = useInviteUser();

  const form = useForm<InviteUserFormValues>({
    resolver: typedZodResolver(inviteUserSchema),
    defaultValues: DEFAULT_INVITE_VALUES,
  });
  const setOpen = (v: boolean) => {
    setInternalOpen(v);
    onOpenChange?.(v);
    if (!v) {
      form.reset(DEFAULT_INVITE_VALUES);
      setShowPassword(false);
    }
  };
  const [fullName = "", email = "", password = "", role = "dispatcher"] = useWatch({
    control: form.control,
    name: ["fullName", "email", "password", "role"],
  });
  const { errors } = form.formState;

  // R10-FE-04: guard capa 3 — cierra la ventana entre el clic y el primer
  // render con isPending=true (mismo patrón que FormActions).
  const inFlightRef = useRef(false);
  const handleFormSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    void form.handleSubmit(async (values) => {
      if (inFlightRef.current) return;
      inFlightRef.current = true;
      const manualPassword = values.password.trim();
      // R15 AUTH-2: el toast de error lo maneja useEntityMutation; capturamos
      // aquí para evitar unhandled rejection en la consola / Sentry.
      try {
        await inviteUser.mutateAsync({
          email: values.email,
          full_name: values.fullName,
          role: values.role,
          ...(manualPassword ? { password: manualPassword } : {}),
        });
      } catch {
        return;
      } finally {
        inFlightRef.current = false;
      }
      setOpen(false);
      form.reset(DEFAULT_INVITE_VALUES);
      setShowPassword(false);
      onCreated();
    })(e);
  };

  return (
    <>
      <Button ref={triggerRef} type="button" onClick={() => setOpen(true)}>
        <UserPlus className="mr-2 h-4 w-4" />Crear usuario
      </Button>
      <FormDialog
        isPending={inviteUser.isPending}
        isDirty={fullName.trim() !== "" || email.trim() !== "" || password !== ""}
        open={open}
        onOpenChange={setOpen}
        onCloseAutoFocus={(event) => {
          if (triggerRef.current?.isConnected) {
            event.preventDefault();
            triggerRef.current.focus();
          }
        }}
        title="Crear nuevo usuario"
        description="Crea una nueva cuenta de personal. El usuario recibirá instrucciones de acceso por correo electrónico."
      >
        <form noValidate onSubmit={handleFormSubmit}>
          <InviteUserFields
            fullName={fullName}
            email={email}
            password={password}
            role={role}
            showPassword={showPassword}
            emailError={errors.email?.message}
            passwordError={errors.password?.message}
            onFullNameChange={(value) => form.setValue("fullName", value, { shouldDirty: true })}
            onEmailChange={(value) => {
              form.setValue("email", value, { shouldDirty: true });
              if (errors.email) form.clearErrors("email");
            }}
            onPasswordChange={(value) => {
              form.setValue("password", value, { shouldDirty: true });
              if (errors.password) form.clearErrors("password");
            }}
            onRoleChange={(value) => form.setValue("role", value, { shouldDirty: true })}
            onTogglePassword={() => setShowPassword((v) => !v)}
          />
          <FormDialogFooter>
            <FormDialogCancelButton onCancel={() => setOpen(false)} disabled={inviteUser.isPending} />
            <Button type="submit" disabled={inviteUser.isPending || !fullName.trim() || !email.trim()}>
              {inviteUser.isPending ? "Creando…" : "Crear usuario"}
            </Button>
          </FormDialogFooter>
        </form>
      </FormDialog>
    </>
  );
}
