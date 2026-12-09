import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useLocation } from "@tanstack/react-router";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "@/contexts/AuthContext";
import {
  resetRecoveryCaptureForTests,
  startRecoveryCapture,
} from "../lib/recoveryCapture";
import {
  detectRecoveryFromHref,
  getRecoveryStatus,
  initRecoveryFromLocation,
  resetRecoveryForTests,
  RECOVERY_PENDING_TIMEOUT_MS,
} from "../lib/recoverySession";
import { AuthGuard } from "@/layouts/AuthGuard";
import { TestRouter } from "@/test/router";
import AuthPage from "../pages/AuthPage";

/**
 * AUTH-REC-01 — composición REAL de producción: `/auth` es pública y queda
 * FUERA de `AuthGuard`; el resto del ERP va dentro del guard. SDK simulado,
 * sin red (la barrera de `src/test/setup.ts` bloquearía cualquier fetch real).
 */
const h = vi.hoisted(() => {
  const callbacks: Array<(event: string, session: unknown) => void> = [];
  let session: unknown = null;
  return {
    callbacks,
    get session() { return session; },
    set session(v: unknown) { session = v; },
    signInWithPassword: vi.fn(async () => ({ error: null })),
    signOut: vi.fn(async () => ({ error: null })),
    updateUser: vi.fn(async () => ({ error: null })),
    resetPasswordForEmail: vi.fn(async () => ({ error: null })),
  };
});

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      onAuthStateChange: (cb: (e: string, s: unknown) => void) => {
        h.callbacks.push(cb);
        return { data: { subscription: { unsubscribe: () => undefined } } };
      },
      getSession: async () => ({ data: { session: h.session } }),
      signInWithPassword: h.signInWithPassword,
      signOut: h.signOut,
      updateUser: h.updateUser,
      resetPasswordForEmail: h.resetPasswordForEmail,
    },
  },
}));

// Multi-organización: esta suite valida el flujo de recuperación, no la
// verificación de empresa; se simula un contexto ya verificado para que el
// guard renderice el ERP igual que en producción con membresía válida.
vi.mock("@/contexts/OrganizationContext", () => ({
  OrganizationGate: ({ children }: { children: React.ReactNode }) => children,
  useOrganizationContext: () => ({
    status: "ready",
    organizationId: "0a000000-0000-4000-8000-00000000000a",
    memberType: "internal",
    customerId: null,
  }),
  useVerifiedOrganizationId: () => "0a000000-0000-4000-8000-00000000000a",
  useVerifiedPortalCustomerId: () => undefined,
}));

vi.mock("@/hooks/rbac", () => ({
  useUserRole: () => ({ data: "admin", isLoading: false }),
  useRolePermissions: () => ({ data: {}, isLoading: false, isError: false }),
}));
vi.mock("@/features/platform", () => ({
  usePlatformOperatorStatus: () => ({ data: false, isPending: false, isError: false }),
  platformEntryDestination: () => null,
}));
vi.mock("@/features/company-settings", () => ({
  usePublicBranding: () => ({ data: null }),
}));
vi.mock("@/features/changelog", () => ({
  useCurrentVersion: () => "0.0.0-test",
}));

const SESSION = { user: { id: "u-1", email: "empleado@liftgo.mx" }, access_token: "x" };
/** Sesión previa de OTRA persona que el SDK conserva si el enlace falla. */
const FOREIGN_SESSION = { user: { id: "u-9", email: "otro@liftgo.mx" }, access_token: "y" };

function emit(event: string, session: unknown) {
  h.session = session;
  act(() => {
    for (const cb of [...h.callbacks]) cb(event, session);
  });
}

/** Réplica de la composición de rutas de producción. */
function Composition() {
  const pathname = useLocation({ select: (location) => location.pathname });
  if (pathname === "/auth") return <AuthPage />;
  return (
    <AuthGuard>
      <div>Contenido ERP</div>
    </AuthGuard>
  );
}

function renderApp(initial = "/auth") {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <TestRouter initialEntries={[initial]}>
        <AuthProvider>
          <Composition />
        </AuthProvider>
      </TestRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  resetRecoveryForTests();
  h.callbacks.length = 0;
  h.session = null;
  vi.clearAllMocks();
  // La captura temprana se registra al importar el módulo; se vuelve a
  // registrar aquí porque cada test limpia los callbacks del SDK simulado.
  resetRecoveryCaptureForTests();
  startRecoveryCapture();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("AUTH-REC-01 — recuperación de contraseña", () => {
  it("arranque en frío: evento válido ANTES de montar React mantiene el formulario", async () => {
    initRecoveryFromLocation("http://localhost/auth#type=recovery");
    emit("PASSWORD_RECOVERY", SESSION);
    expect(getRecoveryStatus()).toBe("active");

    renderApp();
    expect(await screen.findByLabelText("Nueva contraseña", {}, { timeout: 5000 })).toBeTruthy();
  });

  it("evento con la página ya montada confirma la recuperación", async () => {
    initRecoveryFromLocation("http://localhost/auth#type=recovery");
    renderApp();
    expect(await screen.findByRole("status")).toHaveTextContent("Validando tu enlace de recuperación…");

    emit("PASSWORD_RECOVERY", SESSION);
    const field = await screen.findByLabelText("Nueva contraseña");
    expect(field).toHaveAccessibleDescription("Usa al menos 6 caracteres.");
    expect(field).toHaveAttribute("minlength", "6");
    expect(screen.getByRole("heading", { name: "Nueva contraseña", level: 1 })).toBeVisible();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(getRecoveryStatus()).toBe("active");
  });

  it("enlace legacy a la raíz: el guard muestra el formulario, no el ERP", async () => {
    initRecoveryFromLocation("http://localhost/?type=recovery");
    emit("PASSWORD_RECOVERY", { user: { id: "c-1", email: "cliente@empresa.mx" } });

    renderApp("/");
    expect(await screen.findByLabelText("Nueva contraseña", {}, { timeout: 5000 })).toBeTruthy();
    expect(screen.queryByText("Contenido ERP")).toBeNull();
  });

  it("P1: una sesión ajena NUNCA confirma la recuperación ni cambia su contraseña", async () => {
    initRecoveryFromLocation("http://localhost/auth#type=recovery");
    h.session = FOREIGN_SESSION;
    renderApp();

    // El SDK entrega la sesión previa sin emitir PASSWORD_RECOVERY.
    emit("INITIAL_SESSION", FOREIGN_SESSION);
    emit("SIGNED_IN", FOREIGN_SESSION);

    expect(await screen.findByText("Validando tu enlace de recuperación…")).toBeTruthy();
    expect(getRecoveryStatus()).toBe("pending");
    expect(screen.queryByLabelText("Nueva contraseña")).toBeNull();
    expect(screen.queryByTestId("auth-submit")).toBeNull();
    expect(h.updateUser).not.toHaveBeenCalled();
    // Tampoco se cierra silenciosamente la sesión ajena.
    expect(h.signOut).not.toHaveBeenCalled();
  });

  it("pending que nunca concluye termina en error, no en espera infinita", async () => {
    vi.useFakeTimers();
    initRecoveryFromLocation("http://localhost/auth#type=recovery");
    expect(getRecoveryStatus()).toBe("pending");

    act(() => { vi.advanceTimersByTime(RECOVERY_PENDING_TIMEOUT_MS + 1); });
    expect(getRecoveryStatus()).toBe("error");
  });

  it("P2: enlace expirado estándar SIN type se reconoce como error", () => {
    expect(
      detectRecoveryFromHref(
        "http://localhost/auth#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired",
      ),
    ).toBe("error");
  });

  it("P3: tras cambiar la contraseña sale de /auth hacia la app", async () => {
    initRecoveryFromLocation("http://localhost/auth#type=recovery");
    emit("PASSWORD_RECOVERY", SESSION);
    renderApp();

    const input = await screen.findByLabelText("Nueva contraseña", {}, { timeout: 5000 });
    fireEvent.change(input, { target: { value: "nuevaClave123" } });
    fireEvent.click(screen.getByTestId("auth-submit"));

    await waitFor(() => expect(h.updateUser).toHaveBeenCalledWith({ password: "nuevaClave123" }));
    await waitFor(() => expect(getRecoveryStatus()).toBe("idle"));
    expect(await screen.findByText("Contenido ERP", {}, { timeout: 5000 })).toBeTruthy();
  });

  it("P3: el login ordinario en /auth también entra a la app", async () => {
    renderApp();
    emit("INITIAL_SESSION", null);

    const email = await screen.findByLabelText("Correo Electrónico");
    fireEvent.change(email, { target: { value: "empleado@liftgo.mx" } });
    fireEvent.change(screen.getByLabelText("Contraseña"), { target: { value: "secreta123" } });
    fireEvent.click(screen.getByTestId("auth-submit"));

    await waitFor(() =>
      expect(h.signInWithPassword).toHaveBeenCalledWith({
        email: "empleado@liftgo.mx",
        password: "secreta123",
      }),
    );
    emit("SIGNED_IN", SESSION);
    expect(await screen.findByText("Contenido ERP", {}, { timeout: 5000 })).toBeTruthy();
    expect(getRecoveryStatus()).toBe("idle");
  });

  it("un updateUser tardío de A no completa la nueva recuperación de B", async () => {
    let resolveUpdate: ((result: { error: null }) => void) | undefined;
    h.updateUser.mockImplementationOnce(() => new Promise((resolve) => { resolveUpdate = resolve; }));
    emit("PASSWORD_RECOVERY", SESSION);
    renderApp();
    const input = await screen.findByLabelText("Nueva contraseña");
    fireEvent.change(input, { target: { value: "nuevaClave123" } });
    fireEvent.click(screen.getByTestId("auth-submit"));
    await waitFor(() => expect(h.updateUser).toHaveBeenCalled());
    emit("PASSWORD_RECOVERY", FOREIGN_SESSION);
    await act(async () => { resolveUpdate?.({ error: null }); });
    expect(getRecoveryStatus()).toBe("active");
    expect(screen.queryByText("Contenido ERP")).toBeNull();
    expect(screen.getByLabelText("Nueva contraseña")).toHaveValue("");
  });

  it("cancelar cierra la sesión de recuperación y vuelve al login", async () => {
    initRecoveryFromLocation("http://localhost/auth#type=recovery");
    emit("PASSWORD_RECOVERY", SESSION);
    renderApp();
    await screen.findByLabelText("Nueva contraseña", {}, { timeout: 5000 });

    fireEvent.click(screen.getByText("Cancelar y volver a Iniciar Sesión"));
    await waitFor(() => expect(h.signOut).toHaveBeenCalled());
    await waitFor(() => expect(getRecoveryStatus()).toBe("idle"));
    expect(await screen.findByLabelText("Contraseña")).toBeTruthy();
    expect(h.updateUser).not.toHaveBeenCalled();
  });

  it("P4: «Solicitar un enlace nuevo» lleva al formulario de correo, no al login", async () => {
    initRecoveryFromLocation(
      "http://localhost/auth#error=access_denied&error_code=otp_expired",
    );
    h.session = FOREIGN_SESSION;
    renderApp();

    expect(await screen.findByRole("alert")).toBeTruthy();
    fireEvent.click(screen.getByText("Solicitar un enlace nuevo"));

    expect(await screen.findByText("Restablecer Contraseña")).toBeTruthy();
    expect(screen.queryByLabelText("Contraseña")).toBeNull();
    expect(screen.getByLabelText("Correo Electrónico")).toBeTruthy();
    // Nunca se toca la sesión ajena por un enlace inválido.
    expect(h.updateUser).not.toHaveBeenCalled();
    expect(h.signOut).not.toHaveBeenCalled();
  });

  it("P1b: recovery de A y luego SIGNED_IN de B invalida el flujo (ni updateUser ni signOut de B)", async () => {
    initRecoveryFromLocation("http://localhost/auth#type=recovery");
    emit("PASSWORD_RECOVERY", SESSION);
    renderApp();
    await screen.findByLabelText("Nueva contraseña", {}, { timeout: 5000 });

    // Otra pestaña cambia de cuenta: el SDK sincroniza la sesión de B.
    emit("SIGNED_IN", FOREIGN_SESSION);

    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(getRecoveryStatus()).toBe("error");
    expect(screen.queryByLabelText("Nueva contraseña")).toBeNull();

    fireEvent.click(screen.getByText("Solicitar un enlace nuevo"));
    await screen.findByText("Restablecer Contraseña");
    expect(h.updateUser).not.toHaveBeenCalled();
    expect(h.signOut).not.toHaveBeenCalled();
  });

  it("P1b: recovery de A y luego SIGNED_OUT deja el formulario inutilizable", async () => {
    initRecoveryFromLocation("http://localhost/auth#type=recovery");
    emit("PASSWORD_RECOVERY", SESSION);
    renderApp();
    await screen.findByLabelText("Nueva contraseña", {}, { timeout: 5000 });

    emit("SIGNED_OUT", null);

    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(getRecoveryStatus()).toBe("error");
    expect(screen.queryByTestId("auth-submit")).toBeNull();
    expect(h.updateUser).not.toHaveBeenCalled();
  });

  it("P1b: TOKEN_REFRESHED del MISMO usuario mantiene el formulario de recuperación", async () => {
    initRecoveryFromLocation("http://localhost/auth#type=recovery");
    emit("PASSWORD_RECOVERY", SESSION);
    renderApp();
    await screen.findByLabelText("Nueva contraseña", {}, { timeout: 5000 });

    emit("TOKEN_REFRESHED", { ...SESSION, access_token: "z" });

    expect(getRecoveryStatus()).toBe("active");
    const input = await screen.findByLabelText("Nueva contraseña");
    fireEvent.change(input, { target: { value: "otraClave456" } });
    fireEvent.click(screen.getByTestId("auth-submit"));
    await waitFor(() => expect(h.updateUser).toHaveBeenCalledWith({ password: "otraClave456" }));
  });

  it("P1b: evento de otro usuario ANTES de montar React ya invalida el flujo", async () => {
    initRecoveryFromLocation("http://localhost/auth#type=recovery");
    emit("PASSWORD_RECOVERY", SESSION);
    emit("SIGNED_IN", FOREIGN_SESSION);

    renderApp();
    expect(await screen.findByRole("alert", {}, { timeout: 5000 })).toBeTruthy();
    expect(screen.queryByLabelText("Nueva contraseña")).toBeNull();
    expect(h.updateUser).not.toHaveBeenCalled();
    expect(h.signOut).not.toHaveBeenCalled();
  });
});
