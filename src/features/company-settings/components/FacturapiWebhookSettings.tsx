import { useEffect, useId, useRef, type FormEvent } from "react";
import { QueryErrorState } from "@/components/feedback/QueryErrorState";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useVerifiedIdentityScope } from "@/lib/query/useVerifiedIdentityScope";
import { notifySuccess, notifyWarning } from "@/lib/ui/appFeedback";
import {
  useFacturapiWebhookSettings,
  type WebhookMode,
} from "../hooks/useFacturapiWebhookSettings";

interface KeyStatus {
  hasTestKey?: boolean;
  hasLiveKey?: boolean;
}

function ReceiverUrl({ url, fieldId }: { url: string; fieldId: string }) {
  const copyUrl = async () => {
    try {
      await navigator.clipboard.writeText(url);
      notifySuccess("URL del webhook copiada");
    } catch {
      notifyWarning("Selecciona la URL para copiarla.");
    }
  };
  return (
    <div className="space-y-1.5">
      <Label htmlFor={fieldId}>URL receptora</Label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Input id={fieldId} value={url} readOnly />
        <Button type="button" variant="outline" onClick={() => { void copyUrl(); }}>Copiar URL</Button>
      </div>
    </div>
  );
}

export function FacturapiWebhookSettings(props: KeyStatus) {
  const scope = useVerifiedIdentityScope();
  return scope ? <WebhookConnection key={scope} scope={scope} {...props} /> : null;
}

function WebhookEventInstructions() {
  return (
    <div className="space-y-1 text-sm text-muted-foreground">
      <p>
        En Facturapi, abre <strong>Detalles del Webhook</strong>. Al crearlo, pega la URL receptora en <strong>URL</strong>.
        Si ya existe, verifica que la URL coincida y que <strong>Estado general</strong> diga <strong>Activado</strong>.
      </p>
      <p>
        En <strong>Recibir notificaciones de los siguientes eventos</strong>, activa estas dos opciones.
      </p>
      <ul className="list-disc space-y-1 pl-5">
        <li>
          Estatus de factura actualizado{" "}
          <code className="break-all text-xs">invoice.status_updated</code>
        </li>
        <li>
          Estatus de cancelación de factura actualizado{" "}
          <code className="break-all text-xs">invoice.cancellation_status_updated</code>
        </li>
      </ul>
    </div>
  );
}

function WebhookConnection({ scope, hasTestKey, hasLiveKey }: KeyStatus & { scope: string }) {
  const id = useId();
  const secretField = useRef<HTMLInputElement>(null);
  const {
    settings,
    activeMode,
    webhookId,
    hasKey,
    canConnect,
    needsSigningSecret,
    signingError,
    isConnecting,
    selectMode,
    changeWebhookId,
    clearSigningError,
    connectWebhook,
  } = useFacturapiWebhookSettings({ scope, hasTestKey, hasLiveKey });

  useEffect(() => {
    if (needsSigningSecret && !isConnecting) secretField.current?.focus();
  }, [needsSigningSecret, isConnecting]);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const field = secretField.current;
    const signingSecret = field?.value.trim();
    if (field) field.value = "";
    connectWebhook(signingSecret);
  };

  return (
    <section aria-labelledby="webhooks-facturapi" className="space-y-3 border-t pt-4">
      <h3 id="webhooks-facturapi" tabIndex={-1} className="text-sm font-semibold scroll-mt-24">Webhooks de Facturapi</h3>
      {settings.isPending && <p role="status" className="text-sm text-muted-foreground">Cargando webhooks…</p>}
      {settings.isError && (
        <QueryErrorState bare entity="la configuración de webhooks" error={settings.error}
          onRetry={() => { void settings.refetch(); }} isRetrying={settings.isFetching} />
      )}
      {settings.data && (
        <form className="space-y-3" onSubmit={submit}>
          <ReceiverUrl url={settings.data.receiver_url} fieldId={id + "-url"} />
          <WebhookEventInstructions />
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor={id + "-mode"}>Ambiente del webhook</Label>
              <Select value={activeMode} onValueChange={(value: WebhookMode) => selectMode(value)}
                disabled={isConnecting}>
                <SelectTrigger id={id + "-mode"}><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="test">Pruebas (Test)</SelectItem>
                  <SelectItem value="live" disabled={settings.data.test_only}>Producción (Live)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={id + "-webhook"}>ID del webhook</Label>
              <Input id={id + "-webhook"} value={webhookId} onChange={(e) => changeWebhookId(e.target.value)}
                maxLength={128} autoComplete="off" disabled={isConnecting}
                aria-describedby={id + "-status"} />
            </div>
          </div>
          {needsSigningSecret ? (
            <div className="space-y-1.5">
              <Label htmlFor={id + "-signing-secret"}>Firma del webhook</Label>
              <Input id={id + "-signing-secret"} ref={secretField} type="password" required
                maxLength={1024} autoComplete="off" disabled={isConnecting}
                aria-invalid={!!signingError} onChange={clearSigningError}
                aria-describedby={id + "-signing-help"} />
              <div id={id + "-signing-help"} className="space-y-1 text-sm text-muted-foreground">
                <p>
                  Abre el mismo webhook en{" "}
                  <a href="https://dashboard.facturapi.io/integration/webhooks" target="_blank" rel="noreferrer"
                    className="underline">Facturapi</a>. En <strong>Detalles → Firma</strong>, elige{" "}
                  <strong>Copiar firma</strong> y pega el valor aquí.
                </p>
                {signingError && <p role="alert" className="text-destructive">{signingError}</p>}
              </div>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              Si hiciste cambios en Facturapi, pulsa <strong>Guardar</strong>. En LiftGo, selecciona el mismo ambiente,
              pega el ID y pulsa <strong>Vincular webhook</strong>. Si LiftGo te pide la firma, abre{" "}
              <strong>Detalles → Firma → Copiar firma</strong> en Facturapi.
            </p>
          )}
          <p id={id + "-status"} role="status" className="text-sm text-muted-foreground">
            {settings.data.webhook_ids[activeMode]
              ? "Vinculado en LiftGo: " + settings.data.webhook_ids[activeMode]
              : "Sin vincular en LiftGo"}
          </p>
          {!hasKey && (
            <p className="text-sm text-muted-foreground">
              Guarda la llave de Facturapi de {activeMode === "live" ? "Producción" : "Pruebas"} para vincular este webhook.
            </p>
          )}
          <Button type="submit" variant="outline" disabled={!canConnect}>
            {isConnecting ? "Vinculando…" : "Vincular webhook"}
          </Button>
        </form>
      )}
    </section>
  );
}
