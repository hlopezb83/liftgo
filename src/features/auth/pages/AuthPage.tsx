import { useLocation } from "@tanstack/react-router";
import { useRef, useState, type FormEvent as ReactFormEvent } from "react";
import { AuthBrandPanel } from "@/components/branding/AuthBrandPanel";
import { UsersIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useAuth } from "@/contexts/AuthContext";
import { useCurrentVersion } from "@/features/changelog";
import { useNavigateTransition } from "@/hooks/useNavigateTransition";
import {
  dismissAuthError,
  notifyAuthError,
  notifySuccess,
} from "@/lib/ui/appFeedback";
import { AuthForm, type AuthMode } from "../components/AuthForm";
import { AuthCardHeader, AuthModeLinks, RecoveryNotice } from "../components/AuthPageParts";
import { useRecoveryStatus } from "../hooks/useRecoveryStatus";
import { completeRecovery, endRecovery, getRecoveryIdentityKey, getRecoveryUserId, type RecoveryStatus } from "../lib/recoverySession";

function recoveryNoticeStatus(recovery: RecoveryStatus, sessionMatches: boolean): "pending" | "error" | null {
  if (recovery === "error") return "error";
  if (recovery === "pending" || (recovery === "active" && !sessionMatches)) return "pending";
  return null;
}

function AuthFooterAccess({
  platform,
  currentVersion,
  onNavigate,
}: {
  platform: boolean;
  currentVersion: string | null | undefined;
  onNavigate: (to: string) => void;
}) {
  return (
    <>
      <div className="relative my-4">
        <div className="absolute inset-0 flex items-center">
          <span className="w-full border-t" />
        </div>
        <div className="relative flex justify-center text-xs uppercase">
          <span className="bg-card px-2 text-muted-foreground">o</span>
        </div>
      </div>
      <Button
        variant="outline"
        className="w-full touch:min-h-11"
        onClick={() => onNavigate(platform ? "/" : "/portal/login")}
      >
        <UsersIcon className="mr-2 h-4 w-4" /> {platform ? "Acceso al ERP" : "Portal de Clientes"}
      </Button>
      {currentVersion && (
        <p className="mt-4 text-center text-3xs text-muted-foreground font-mono">
          v{currentVersion}
        </p>
      )}
    </>
  );
}

export default function AuthPage({ platform = false, destination = "/platform" }: { platform?: boolean; destination?: string }) {
  const { user, signIn, signOut, resetPassword, updatePassword } = useAuth();
  const pathname = useLocation({ select: (location) => location.pathname });
  const navigate = useNavigateTransition();
  const recovery = useRecoveryStatus();
  // El guard conserva la ruta protegida cuando se necesita iniciar sesión.
  const showSessionNotice =
    recovery === "idle" &&
    !["/", "/login", "/auth", "/platform/login"].includes(pathname);
  const [mode, setMode] = useState<AuthMode>(
    recovery === "idle" ? "sign-in" : "reset",
  );
  const [email, setEmail] = useState("");
  const emailRef = useRef<HTMLInputElement>(null);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const currentVersion = useCurrentVersion();

  /**
   * P3: `/auth` es una ruta pública que NO pasa por `AuthGuard`, así que con
   * sesión válida hay que salir de ella. El destino por rol lo sigue
   * decidiendo el guard de `/` (los clientes acaban en `/portal`).
   */
  function leaveAuthRoute() {
    if (platform) navigate(destination);
    else if (pathname === "/auth") navigate("/");
  }

  // AUTH-REC-01: el modo sigue al estado del flujo (estado derivado en render,
  // no un efecto tardío que dejaría un frame con el formulario equivocado).
  const [prevRecovery, setPrevRecovery] = useState(recovery);
  if (prevRecovery !== recovery) {
    setPrevRecovery(recovery);
    setMode(recovery === "idle" ? "sign-in" : "reset");
  }

  /**
   * P4: al terminar el flujo de forma explícita (cancelar, pedir enlace nuevo,
   * éxito) hay que sincronizar `prevRecovery`; si no, la transición a `idle`
   * volvía a forzar `sign-in` y pisaba el modo elegido (p. ej. `forgot`).
   */
  const finishRecovery = (nextMode: AuthMode) => {
    endRecovery();
    setPrevRecovery("idle");
    setMode(nextMode);
  };

  // Sólo con la sesión de recuperación CONFIRMADA se permite cambiar la
  // contraseña; así un enlace inválido no aprovecha otra sesión ya abierta.
  // P1b: además de `active`, la sesión ACTUAL debe seguir siendo la del
  // usuario cuya recuperación se confirmó (otra pestaña puede cambiar de
  // cuenta y el SDK sincroniza la sesión entre pestañas).
  const recoverySessionMatches =
    recovery === "active" && !!user && user.id === getRecoveryUserId();
  const canSubmitReset = recoverySessionMatches;
  const noticeStatus = recoveryNoticeStatus(recovery, recoverySessionMatches);

  const cancelRecovery = async () => {
    // The capture listener can run before AuthProvider publishes that session.
    // Never dismiss a confirmed flow in that short identity-sync window.
    if (recovery === "active" && !recoverySessionMatches) return;
    setPassword("");
    // Sólo se cierra la sesión cuando ES la de recuperación (`active`).
    // Con `pending`/`error` puede haber una sesión ajena previa: no se toca.
    if (recoverySessionMatches) await signOut();
    finishRecovery("sign-in");
  };

  const runSubmit = async () => {
    // Hallazgo 3: un intento nuevo descarta el error del intento anterior
    // (el toast crítico es persistente y sobrevivía al login exitoso).
    dismissAuthError();
    if (mode === "forgot") {
      const { error } = await resetPassword(email, platform ? "platform" : undefined);
      if (error) notifyAuthError({ error, title: "No pudimos enviar el enlace" });
      else notifySuccess("Revisa tu correo para restablecer tu contraseña");
      return;
    }
    if (mode === "reset") {
      if (!canSubmitReset) return;
      const submittedIdentity = getRecoveryIdentityKey();
      const { error } = await updatePassword(password);
      if (error) {
        notifyAuthError({ error, title: "No pudimos guardar la contraseña" });
        return;
      }
      if (!completeRecovery(submittedIdentity)) {
        setPassword("");
        notifyAuthError({ error: new Error("La sesión cambió durante la actualización. Revisa la cuenta actual antes de continuar."), title: "La sesión cambió" });
        return;
      }
      notifySuccess("Contraseña actualizada");
      setPassword("");
      finishRecovery("sign-in");
      // P3: /auth es pública y queda fuera del guard; sin navegar el usuario
      // se quedaba viendo el login pese a tener sesión válida.
      leaveAuthRoute();
      return;
    }
    const { error } = await signIn(email, password);
    if (error) notifyAuthError({ error });
    else {
      dismissAuthError();
      leaveAuthRoute();
    }
  };

  const handleSubmit = async (e: ReactFormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      await runSubmit();
    } catch (error) {
      notifyAuthError({ error });
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="auth-brandscape min-h-[100dvh] flex bg-background">
      <AuthBrandPanel
        tagline={platform ? "Un ecosistema. Una plataforma." : "Levanta el futuro de tu operación."}
        description={platform ? "Administra las empresas, los catálogos y los documentos compartidos de LiftGo." : undefined}
      />
      <div className="flex-1 flex items-center justify-center bg-background p-4">
        <Card className="w-full max-w-md animate-fade-in shadow-lg">
          <AuthCardHeader
            mode={mode}
            showSessionNotice={showSessionNotice}
            platform={platform}
          />
          <CardContent>
            {noticeStatus ? (
              <RecoveryNotice
                status={noticeStatus}
                onRequestNew={() => finishRecovery("forgot")}
              />
            ) : (
              <AuthForm
                mode={mode}
                email={email}
                emailRef={emailRef}
                password={password}
                showPassword={showPassword}
                loading={loading}
                onEmailChange={setEmail}
                onPasswordChange={setPassword}
                onToggleShowPassword={() => setShowPassword((v) => !v)}
                onSubmit={handleSubmit}
              />
            )}
            <AuthModeLinks
              mode={mode}
              recovery={recovery}
              onMode={(nextMode) => {
                setMode(nextMode);
                emailRef.current?.focus();
              }}
              onCancelRecovery={() => void cancelRecovery()}
            />

            <AuthFooterAccess
              platform={platform}
              currentVersion={currentVersion}
              onNavigate={navigate}
            />
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
