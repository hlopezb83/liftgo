import { StartClient } from "@tanstack/react-start/client";
import { StrictMode, startTransition } from "react";
import { hydrateRoot } from "react-dom/client";
import { Sentry } from "@/lib/observability/sentry";

export function hydrateApp(): void {
  startTransition(() => {
    hydrateRoot(
      document,
      <StrictMode><StartClient /></StrictMode>,
      {
        onUncaughtError: Sentry.reactErrorHandler(),
        onCaughtError: Sentry.reactErrorHandler(),
        onRecoverableError: Sentry.reactErrorHandler(),
      },
    );
  });
}
