import "@/lib/forms/zodConfig";
import { createRootRouteWithContext, HeadContent, Outlet, Scripts } from "@tanstack/react-router";
import { lazy, Suspense, type ReactNode } from "react";
import { PageFallback } from "@/app-routes/RouteSkeletons";
import { RootErrorComponent } from "@/components/layout/RootErrorComponent";
import { AppProviders } from "@/layouts/AppProviders";
import { ErrorBoundary } from "@/layouts/ErrorBoundary";
import { installIntlLocaleShim } from "@/lib/format/installIntlLocaleShim";
import { installStaleChunkRecovery } from "@/lib/observability/installStaleChunkRecovery";
import { SentryNavigationSync } from "@/lib/observability/SentryNavigationSync";
import appCss from "../styles.css?url";
import type { QueryClient } from "@tanstack/react-query";

// Efectos globales de arranque: deben correr antes de cargar cualquier chunk.
installIntlLocaleShim();
installStaleChunkRecovery();

const NotFoundLazy = lazy(() => import("@/features/system/pages/NotFound"));

const TITLE = "LiftGo — Gestión de Montacargas";
const DESCRIPTION = "Sistema integral de gestión de renta y mantenimiento de montacargas";
const FONTS_HREF =
  "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&family=Montserrat:wght@500;700;800&display=swap";

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1.0, viewport-fit=cover" },
      { name: "theme-color", content: "#f9f7f5", media: "(prefers-color-scheme: light)" },
      { name: "theme-color", content: "#0e131b", media: "(prefers-color-scheme: dark)" },
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { name: "author", content: "Lift Go" },
      // Evita que Chrome/Google Translate traduzca nombres propios de clientes,
      // equipos y folios.
      { name: "google", content: "notranslate" },
      { property: "og:type", content: "website" },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:image", content: "/og-image.png" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:site", content: "@LiftGo" },
      { name: "twitter:title", content: TITLE },
      { name: "twitter:description", content: DESCRIPTION },
      { name: "twitter:image", content: "/og-image.png" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "icon", href: "/brand/liftgo-mark.svg", type: "image/svg+xml" },
      { rel: "icon", href: "/favicon.png", type: "image/png", sizes: "64x64" },
      { rel: "apple-touch-icon", href: "/favicon.png" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      { rel: "stylesheet", href: FONTS_HREF },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: RootNotFound,
  errorComponent: RootErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="es-MX" suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  return (
    <ErrorBoundary>
      <AppProviders queryClient={queryClient}>
        <SentryNavigationSync />
        <Outlet />
      </AppProviders>
    </ErrorBoundary>
  );
}

function RootNotFound() {
  return (
    <Suspense fallback={<PageFallback />}>
      <NotFoundLazy />
    </Suspense>
  );
}
