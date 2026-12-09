import { createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
import { PageFallback } from "@/app-routes/RouteSkeletons";
import { PlatformGuard } from "@/features/platform";

// El shell de Plataforma se descarga sólo al entrar a /platform (chunk propio).
const PlatformLayout = lazy(() => import("@/features/platform/pages/PlatformLayoutPage"));

function PlatformRoute() {
  return (
    <PlatformGuard>
      <Suspense fallback={<PageFallback />}>
        <PlatformLayout />
      </Suspense>
    </PlatformGuard>
  );
}

/** Layout protegido de /platform; `/platform/login` vive fuera, en `platform_/login.tsx`. */
export const Route = createFileRoute("/platform")({
  component: PlatformRoute,
});
