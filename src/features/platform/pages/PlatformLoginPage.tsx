import { Navigate, useLocation } from "@tanstack/react-router";
import { Suspense, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { AuthPage, useRecoveryStatus } from "@/features/auth";
import { platformReturnDestination } from "../lib/platformNavigation";

function toPlatformNavigateProps(destination: string) {
  const [beforeHash, hash] = destination.split("#");
  const [pathname, searchStr] = beforeHash.split("?");
  return {
    to: pathname as never,
    search: searchStr ? (Object.fromEntries(new URLSearchParams(searchStr)) as never) : undefined,
    hash: hash || undefined,
  };
}

export default function PlatformLoginPage() {
  const { user, isLoading } = useAuth();
  const recovery = useRecoveryStatus();
  const { searchStr } = useLocation();
  const destination = platformReturnDestination(searchStr);
  if (recovery !== "idle") {
    return (
      <Suspense fallback={<PlatformLoginLoading />}>
        <AuthPage platform destination={destination} />
      </Suspense>
    );
  }
  if (isLoading) return <PlatformLoginLoading />;
  if (user) return <Navigate {...toPlatformNavigateProps(destination)} replace />;
  return (
    <Suspense fallback={<PlatformLoginLoading />}>
      <AuthPage platform destination={destination} />
    </Suspense>
  );
}

function PlatformLoginLoading() {
  const [timedOut, setTimedOut] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setTimedOut(true), 8_000);
    return () => clearTimeout(timer);
  }, []);
  return <main className="min-h-[100dvh] flex items-center justify-center p-6" role="status">
    {timedOut ? <div className="max-w-md space-y-4 text-center">
      <h1 className="text-xl font-semibold">No se pudo verificar la sesión</h1>
      <p className="text-sm text-muted-foreground">Revisa tu conexión e inténtalo de nuevo.</p>
      <Button onClick={() => window.location.reload()}>Reintentar</Button>
    </div> : <p>Verificando sesión…</p>}
  </main>;
}
