import { Link } from "@tanstack/react-router";
import { EmptyState } from "@/components/feedback/EmptyState";
import { QueryErrorState } from "@/components/feedback/QueryErrorState";
import { FormActions } from "@/components/forms/FormActions";
import { WarnIcon } from "@/components/icons";
import { FormPageHeader } from "@/components/layout/FormPageHeader";
import { PageContainer } from "@/components/layout/PageContainer";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Textarea } from "@/components/ui/textarea";
import { EquipmentDetailsSection } from "../components/forklift-form/EquipmentDetailsSection";
import { InsuranceSection } from "../components/forklift-form/InsuranceSection";
import { RatesSection } from "../components/forklift-form/RatesSection";
import { useForkliftFormLogic } from "../hooks/useForkliftFormLogic";

export default function ForkliftForm() {
  const {
    isEdit, navigate, form,
    hasModels, manufacturers, filteredModels,
    handleManufacturerChange, handleModelChange, onSubmit, isPending,
    reload, isReloading, hasServerChanges, awaitingRecord,
    ...readState
  } = useForkliftFormLogic();

  const title = isEdit ? "Editar montacargas" : "Agregar montacargas";
  const unavailable = renderForkliftReadState(readState, () => navigate("/fleet"));
  if (unavailable) {
    return (
      <PageContainer maxWidth="form">
        <FormPageHeader title={title} />
        {unavailable}
      </PageContainer>
    );
  }

  if (!isEdit && !hasModels) {
    return (
      <PageContainer maxWidth="form">
        <FormPageHeader title="Agregar montacargas" />
        <Alert className="mt-6">
          <WarnIcon className="h-5 w-5" />
          <AlertTitle>Configura modelos de equipo primero</AlertTitle>
          <AlertDescription className="mt-2">
            Para agregar un montacargas, primero debes registrar al menos un modelo de equipo en Configuración de Operaciones.
          </AlertDescription>
        </Alert>
        <div className="flex gap-3 mt-4">
          <Button asChild>
            <Link to="/settings/operations">Ir a Configuración</Link>
          </Button>
          <Button variant="outline" onClick={() => navigate(-1)}>Volver</Button>
        </div>
      </PageContainer>
    );
  }

  return (
    <PageContainer maxWidth="form">
      <FormPageHeader title={title} />
      {isEdit && <div className="space-y-2">
        <Button variant="outline" disabled={isPending || isReloading} onClick={() => { void reload(); }}>
          {isReloading ? "Recargando…" : "Recargar datos"}
        </Button>
        {hasServerChanges && <p role="status" className="text-sm text-muted-foreground">El equipo cambió en el servidor. Tu captura se conserva; recarga para revisar la versión actual.</p>}
      </div>}

      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6 [&_input]:scroll-mt-20 [&_textarea]:scroll-mt-20 [&_input]:scroll-mb-28 [&_textarea]:scroll-mb-28" onFocusCapture={(event) => {
          const field = event.target;
          if (!field.matches('input, textarea, [role="combobox"]')) return;
          requestAnimationFrame(() => {
            if (document.activeElement === field) field.scrollIntoView?.({ block: "nearest", inline: "nearest" });
          });
        }}>
          <fieldset disabled={isReloading || awaitingRecord} className="min-w-0 space-y-6">
          <EquipmentDetailsSection
            isEdit={isEdit}
            manufacturers={manufacturers}
            filteredModels={filteredModels}
            onManufacturerChange={handleManufacturerChange}
            onModelChange={handleModelChange}
          />

          <RatesSection />

          <InsuranceSection />

          <Card>
            <CardHeader><CardTitle className="text-base">Notas</CardTitle></CardHeader>
            <CardContent>
              <FormField control={form.control} name="notes" render={({ field }) => (
                <FormItem>
                  <FormLabel className="sr-only">Notas</FormLabel>
                  <FormControl>
                    <Textarea placeholder="Notas internas sobre este montacargas…" rows={3} {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )} />
            </CardContent>
          </Card>

          <div className="sticky bottom-0 z-10 border-t bg-background py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]" role="region" aria-label="Acciones del equipo">
            <FormActions
              submitLabel={isEdit ? "Guardar cambios" : "Agregar montacargas"}
              isPending={isPending || isReloading}
              submitDisabled={awaitingRecord}
              onCancel={() => navigate(-1)}
            />
          </div>
          </fieldset>
        </form>
      </Form>
    </PageContainer>
  );
}

type ForkliftReadState = Pick<ReturnType<typeof useForkliftFormLogic>,
  "recordLoading" | "recordMissing" | "recordError" | "recordErrorValue" | "recordRetrying" | "retryRecord" |
  "modelsLoading" | "modelsError" | "modelsErrorValue" | "modelsRetrying" | "retryModels">;

function renderForkliftReadState(state: ForkliftReadState, onBack: () => void) {
  if (state.recordLoading || state.modelsLoading) {
    return (
      <p role="status" className="mt-4 text-sm text-muted-foreground">
        {state.recordLoading ? "Cargando datos del equipo…" : "Cargando modelos de equipo…"}
      </p>
    );
  }
  if (state.recordError || state.modelsError) {
    return <>
      <QueryErrorState
        entity={state.recordError ? "el equipo" : "los modelos de equipo"}
        error={state.recordError ? state.recordErrorValue : state.modelsErrorValue}
        isRetrying={state.recordError ? state.recordRetrying : state.modelsRetrying}
        onRetry={() => { void (state.recordError ? state.retryRecord() : state.retryModels()); }}
      />
      <Button type="button" variant="outline" className="mt-4" onClick={onBack}>Volver a equipos</Button>
    </>;
  }
  if (state.recordMissing) {
    return <EmptyState title="Equipo no encontrado" actionLabel="Volver a equipos" onAction={onBack} />;
  }
  return null;
}
