import { useId, useRef, useState, type FormEvent as ReactFormEvent } from "react";
import { FormDialog, FormDialogFooter } from "@/components/forms/FormDialog";
import { FormDialogCancelButton } from "@/components/forms/FormDialogCancelButton";
import { PasswordVisibilityToggle } from "@/components/forms/PasswordVisibilityToggle";
import { SpinnerIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/contexts/AuthContext";
import { notifyAuthError, notifySuccess } from "@/lib/ui/appFeedback";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ChangePasswordDialog({ open, onOpenChange }: Props) {
  const { updatePassword } = useAuth();
  const baseId = useId();
  const newPasswordId = `${baseId}-new-password`;
  const newPasswordHintId = `${baseId}-new-password-hint`;
  const newPasswordErrorId = `${baseId}-new-password-error`;
  const confirmPasswordId = `${baseId}-confirm-password`;
  const confirmPasswordErrorId = `${baseId}-confirm-password-error`;
  const newPasswordRef = useRef<HTMLInputElement>(null);
  const confirmPasswordRef = useRef<HTMLInputElement>(null);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  // Al cerrar sin guardar se limpian los campos (antes solo se limpiaban en éxito).
  const handleOpenChange = (next: boolean) => {
    if (!next) {
      setPassword("");
      setConfirm("");
      setPasswordError(null);
      setConfirmError(null);
      setShowPassword(false);
    }
    onOpenChange(next);
  };

  const handleSubmit = async (e: ReactFormEvent) => {
    e.preventDefault();
    setPasswordError(null);
    setConfirmError(null);
    if (password.length < 8) {
      setPasswordError("La contraseña debe tener al menos 8 caracteres");
      newPasswordRef.current?.focus();
      return;
    }
    if (password !== confirm) {
      setConfirmError("Las contraseñas no coinciden");
      confirmPasswordRef.current?.focus();
      return;
    }
    setLoading(true);
    try {
      const { error } = await updatePassword(password);
      if (error) {
        notifyAuthError({ title: "No pudimos cambiar tu contraseña", error });
      } else {
        notifySuccess("Contraseña actualizada");
        setPassword("");
        setConfirm("");
        setPasswordError(null);
        setConfirmError(null);
        setShowPassword(false);
        onOpenChange(false);
      }
    } catch (error) {
      notifyAuthError({ title: "No pudimos cambiar tu contraseña", error });
    } finally {
      setLoading(false);
    }
  };

  return (
    <FormDialog
      isPending={loading}
      open={open}
      onOpenChange={handleOpenChange}
      title="Cambiar contraseña"
      width="sm"
      description="Ingresa tu nueva contraseña."
    >
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor={newPasswordId}>Nueva contraseña</Label>
            <div className="relative">
              <Input
                ref={newPasswordRef}
                id={newPasswordId}
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (passwordError) setPasswordError(null);
                }}
                required
                minLength={8}
                autoComplete="new-password"
                aria-invalid={!!passwordError}
                aria-describedby={passwordError ? `${newPasswordHintId} ${newPasswordErrorId}` : newPasswordHintId}
                className="pr-10"
              />
              <PasswordVisibilityToggle visible={showPassword} onToggle={() => setShowPassword((v) => !v)} />
            </div>
            <p id={newPasswordHintId} className="text-xs text-muted-foreground">
              Mínimo 8 caracteres.
            </p>
            {passwordError && (
              <p id={newPasswordErrorId} role="alert" className="text-xs text-destructive">
                {passwordError}
              </p>
            )}
          </div>
          <div className="space-y-2">
            <Label htmlFor={confirmPasswordId}>Confirmar contraseña</Label>
            <Input
              ref={confirmPasswordRef}
              id={confirmPasswordId}
              type={showPassword ? "text" : "password"}
              value={confirm}
              onChange={(e) => {
                setConfirm(e.target.value);
                if (confirmError) setConfirmError(null);
              }}
              required
              minLength={8}
              autoComplete="new-password"
              aria-invalid={!!confirmError}
              aria-describedby={confirmError ? confirmPasswordErrorId : undefined}
            />
            {confirmError && (
              <p id={confirmPasswordErrorId} role="alert" className="text-xs text-destructive">
                {confirmError}
              </p>
            )}
          </div>
          <FormDialogFooter>
            <FormDialogCancelButton onCancel={() => handleOpenChange(false)} disabled={loading} />
            <Button type="submit" disabled={loading}>
              {loading ? (
                <>
                  <SpinnerIcon className="h-4 w-4 mr-1.5 animate-spin" />
                  Guardando…
                </>
              ) : "Guardar"}
            </Button>
          </FormDialogFooter>
        </form>
    </FormDialog>
  );
}
