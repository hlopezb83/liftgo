import { useState, useEffect, useRef, useSyncExternalStore, type FormEvent as ReactFormEvent } from "react";
import { AuthBrandPanel } from "@/components/branding/AuthBrandPanel";
import { BrandLockup, GLOBAL_BRAND_NAME } from "@/components/BrandMark";
import { PasswordVisibilityToggle } from "@/components/forms/PasswordVisibilityToggle";
import { CompanyIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/contexts/AuthContext";
import { useNavigateTransition } from "@/hooks/useNavigateTransition";
import { getAuthErrorMessage } from "@/lib/auth/authErrorMessages";
import { notifyError, notifySuccess } from "@/lib/ui/appFeedback";

// Keep SSR controls inert until this component has hydrated.
const subscribeHydration = () => () => {};
const hydratedSnapshot = () => true;
const serverSnapshot = () => false;

type Mode = "sign-in" | "forgot";

function getPortalSubmitLabel(loading: boolean, mode: Mode): string {
  if (loading) return "Cargando…";
  if (mode === "forgot") return "Enviar Enlace";
  return "Iniciar Sesión";
}

export function resolvePortalRedirect(raw: string | null): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) return "/";
  const path = raw.split(/[?#]/)[0];
  const isPortalPath = path === "/portal" || path.startsWith("/portal/");
  const isPortalLogin = path === "/portal/login" || path.startsWith("/portal/login/");
  return isPortalPath && !isPortalLogin ? raw : "/";
}

export default function PortalLogin() {
  const hydrated = useSyncExternalStore(subscribeHydration, hydratedSnapshot, serverSnapshot);
  const { user, signIn, resetPassword } = useAuth();
  const navigate = useNavigateTransition();
  const [mode, setMode] = useState<Mode>("sign-in");
  const [email, setEmail] = useState("");
  const emailRef = useRef<HTMLInputElement>(null);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  const redirectTarget = hydrated
    ? resolvePortalRedirect(new URLSearchParams(window.location.search).get("redirect"))
    : "/";

  useEffect(() => {
    if (user) navigate(redirectTarget, { replace: true });
  }, [user, navigate, redirectTarget]);

  const changeMode = (nextMode: Mode) => {
    setMode(nextMode);
    setShowPassword(false);
    emailRef.current?.focus();
  };

  const handleSubmit = async (e: ReactFormEvent) => {
    e.preventDefault();
    if (!hydrated || loading) return;
    setLoading(true);

    try {
      if (mode === "forgot") {
        const { error } = await resetPassword(email);
        if (error) notifyError({ error, title: getAuthErrorMessage(error) });
        else notifySuccess("Revisa tu correo para el enlace de restablecimiento");
      } else {
        const { error } = await signIn(email, password);
        if (error) notifyError({ error, title: getAuthErrorMessage(error) });
      }
    } catch (error) {
      notifyError({ error, title: getAuthErrorMessage(error) });
    } finally {
      setLoading(false);
    }
  };

  return (
    // Oleada 3 (C-2): facelift con gradiente radial suave + footer "Powered by".
    <div className="min-h-[100dvh] flex">
      <AuthBrandPanel tagline="Tus rentas, facturas y contratos, siempre a la mano." />
      <div className="flex-1 flex flex-col items-center justify-center p-4 bg-[radial-gradient(ellipse_at_top,hsl(var(--accent)/0.12),transparent_60%),radial-gradient(ellipse_at_bottom,hsl(var(--primary)/0.08),transparent_55%)]">
        <Card className="w-full max-w-md shadow-lg border-border/60">
          <CardHeader className="text-center">
            <div className="flex justify-center mb-4 items-center gap-3">
              <BrandLockup size="lg" />
              <span className="sr-only">{GLOBAL_BRAND_NAME}</span>
            </div>
            <CardTitle as="h1">
              {mode === "forgot"
                ? "Restablecer contraseña"
                : "Portal de clientes"}
            </CardTitle>
            <CardDescription>
              {mode === "forgot"
                ? "Ingresa tu correo para recibir un enlace de restablecimiento."
                : "Inicia sesión para consultar tus rentas, facturas y contratos."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <fieldset disabled={!hydrated} aria-busy={!hydrated} aria-label="Controles de acceso" className="m-0 min-w-0 border-0 p-0">
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="auth-email">Correo electrónico</Label>
                  <Input
                    ref={emailRef}
                    id="auth-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    autoComplete={mode === "forgot" ? "email" : "username"}
                    placeholder="tu@empresa.com"
                    required
                    className="touch:h-11"
                  />
                </div>
                {mode === "sign-in" && (
                  <div className="space-y-1.5">
                    <Label htmlFor="auth-password">Contraseña</Label>
                    <div className="relative">
                      <Input
                        id="auth-password"
                        type={showPassword ? "text" : "password"}
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••"
                        required
                        minLength={8}
                        className="pr-10 touch:h-11"
                      />
                      <PasswordVisibilityToggle visible={showPassword} onToggle={() => setShowPassword((value) => !value)} />
                    </div>
                  </div>
                )}
                <Button
                  type="submit"
                  className="w-full touch:h-11"
                  disabled={loading}
                  data-testid="auth-submit"
                >
                  {getPortalSubmitLabel(loading, mode)}
                </Button>
              </form>
              <div className="mt-4 text-center space-y-1">
                {mode === "sign-in" ? (
                  <Button
                    variant="link"
                    className="touch:min-h-11"
                    onClick={() => changeMode("forgot")}
                  >
                    ¿Olvidaste tu contraseña?
                  </Button>
                ) : (
                  <Button
                    variant="link"
                    className="touch:min-h-11"
                    onClick={() => changeMode("sign-in")}
                  >
                    Volver a iniciar sesión
                  </Button>
                )}
              </div>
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
                onClick={() => navigate("/")}
              >
                <CompanyIcon className="mr-2 h-4 w-4" /> Acceso empleados
              </Button>
            </fieldset>
          </CardContent>
        </Card>
        <p className="mt-6 text-xs text-muted-foreground">
          Powered by{" "}
          <span className="font-semibold text-foreground">LiftGo</span>
        </p>
      </div>
    </div>
  );
}
