import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { ERROR_CODES } from "@/lib/domain/errorCatalog";
import { useEntityMutation } from "@/lib/hooks/useEntityMutation";
import { invokeEdgeFunction } from "@/lib/supabase/invokeEdgeFunction";
import { notifyError } from "@/lib/ui/appFeedback";

export type WebhookMode = "test" | "live";

export interface WebhookSettings {
  receiver_url: string;
  test_only: boolean;
  webhook_ids: Partial<Record<WebhookMode, string>>;
}

interface WebhookConnectInput {
  mode: WebhookMode;
  webhook_id: string;
  signing_secret?: string;
}

interface UseFacturapiWebhookSettingsOptions {
  scope: string;
  hasTestKey?: boolean;
  hasLiveKey?: boolean;
}

const ENDPOINT = "configure-facturapi-webhook";
const WEBHOOK_ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;
const CONNECT_ERROR_TITLE = "No se pudo vincular el webhook";

export function useFacturapiWebhookSettings({
  scope,
  hasTestKey,
  hasLiveKey,
}: UseFacturapiWebhookSettingsOptions) {
  const [mode, setMode] = useState<WebhookMode>("test");
  const [webhookId, setWebhookId] = useState("");
  const [secretNeededFor, setSecretNeededFor] = useState<string | null>(null);
  const [signingError, setSigningError] = useState<string | null>(null);

  const queryKey = ["facturapi-webhook-settings", scope] as const;

  const settings = useQuery({
    queryKey,
    queryFn: () =>
      invokeEdgeFunction<WebhookSettings>(ENDPOINT, {
        body: { action: "status" },
      }),
    retry: false,
  });

  const connect = useEntityMutation({
    retry: false,
    mutationFn: (input: WebhookConnectInput) =>
      invokeEdgeFunction<{ ok: true }>(ENDPOINT, {
        body: { action: "connect", ...input },
      }),
    invalidateKeys: [queryKey],
    successMsg: "Webhook vinculado",
    errorTitle: CONNECT_ERROR_TITLE,
    onError: (error, selection) => {
      const { code, status } = error as Error & {
        code?: string;
        status?: number;
      };
      if (status !== 422 || !code?.startsWith("FACTURAPI_WEBHOOK_")) return;
      if (
        code === "FACTURAPI_WEBHOOK_SECRET_UNAVAILABLE" ||
        code === "FACTURAPI_WEBHOOK_SECRET_INVALID"
      ) {
        setSecretNeededFor(`${selection.mode}:${selection.webhook_id}`);
        setSigningError(
          code === "FACTURAPI_WEBHOOK_SECRET_INVALID" ? error.message : null,
        );
        return true;
      }
      notifyError({
        error,
        errorCode: ERROR_CODES.CFDI_FACTURAPI_ERROR,
        title: CONNECT_ERROR_TITLE,
        description: error.message,
        phase: "facturapi_webhook_connect",
      });
      return true;
    },
  });

  const activeMode: WebhookMode = settings.data?.test_only ? "test" : mode;
  const hasKey = activeMode === "test" ? hasTestKey : hasLiveKey;
  const trimmedId = webhookId.trim();
  const canConnect =
    Boolean(hasKey) &&
    WEBHOOK_ID_PATTERN.test(trimmedId) &&
    !connect.isPending;
  const needsSigningSecret =
    secretNeededFor === `${activeMode}:${trimmedId}`;

  const selectMode = (nextMode: WebhookMode) => {
    setMode(nextMode);
    setWebhookId("");
    setSecretNeededFor(null);
  };

  const changeWebhookId = (value: string) => {
    setWebhookId(value);
    setSecretNeededFor(null);
  };

  const clearSigningError = () => {
    setSigningError(null);
  };

  const connectWebhook = (signingSecret?: string) => {
    if (!canConnect || !settings.data) return;
    setSigningError(null);
    connect.mutate(
      {
        mode: activeMode,
        webhook_id: trimmedId,
        signing_secret: signingSecret,
      },
      {
        onSuccess: () => {
          setWebhookId("");
          setSecretNeededFor(null);
        },
      },
    );
  };

  return {
    settings,
    activeMode,
    webhookId,
    hasKey,
    canConnect,
    needsSigningSecret,
    signingError,
    isConnecting: connect.isPending,
    selectMode,
    changeWebhookId,
    clearSigningError,
    connectWebhook,
  };
}
