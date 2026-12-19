import { useId, useRef, type Ref } from "react";
import { QueryErrorState } from "@/components/feedback/QueryErrorState";
import { FormDialog, FormDialogFooter } from "@/components/forms/FormDialog";
import { FormDialogCancelButton } from "@/components/forms/FormDialogCancelButton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useVerifiedIdentityScope } from "@/lib/query/useVerifiedIdentityScope";
import {
  ACTIVATION_NUMBER_FIELDS,
  activationNumberError,
  useActivatePartDialog,
  type useCatalogSelection,
} from "../hooks/useActivatePartDialog";
import { ACTIVATION_CATALOG_PAGE_SIZE, type ActivationCatalogPart } from "../hooks/useActivationCatalogPage";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function ActivatePartDialog(props: Props) {
  const identity = useVerifiedIdentityScope();
  return <ActivationForm key={identity} {...props} />;
}

function ActivationForm({ open, onOpenChange }: Props) {
  const {
    catalog,
    numbers,
    setNumberField,
    showNumberErrors,
    registerNumberInput,
    location,
    setLocation,
    isDirty,
    isPending,
    selectedActive,
    submit,
  } = useActivatePartDialog(open, onOpenChange);

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Habilitar refacción"
      description="Selecciona un SKU global y captura únicamente la configuración de esta empresa."
      isPending={isPending}
      isDirty={isDirty}
    >
      <div className="grid gap-4 py-2">
        <CatalogSearchPicker catalog={catalog} pending={isPending} />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          {ACTIVATION_NUMBER_FIELDS.map(({ key, label }) => (
            <Field
              key={key}
              label={label}
              value={numbers[key]}
              onChange={(value) => setNumberField(key, value)}
              type="number"
              error={showNumberErrors ? activationNumberError(key, Number(numbers[key])) : undefined}
              inputRef={registerNumberInput(key)}
            />
          ))}
        </div>
        <Field label="Ubicación" value={location} onChange={setLocation} placeholder="Ej. Pasillo A · Estante 3" />
      </div>
      <FormDialogFooter>
        <FormDialogCancelButton onCancel={() => onOpenChange(false)} disabled={isPending} />
        <Button onClick={submit} disabled={isPending || !selectedActive}>Habilitar</Button>
      </FormDialogFooter>
    </FormDialog>
  );
}

function CatalogSearchPicker({ catalog, pending }: { catalog: ReturnType<typeof useCatalogSelection>; pending: boolean }) {
  const { catalogPartId, setCatalogPartId, search, setSearch, page, setPage,
    catalogQuery, catalogReady, data, availableCatalog, options, selectedUnavailable } = catalog;
  const catalogId = useId();
  const searchId = useId();
  const searchRef = useRef<HTMLInputElement>(null);
  const totalPages = Math.max(1, Math.ceil((data?.totalCount ?? 0) / ACTIVATION_CATALOG_PAGE_SIZE));
  return <>
    <div className="space-y-1.5">
      <Label htmlFor={searchId}>Buscar SKU o nombre</Label>
      <Input ref={searchRef} id={searchId} value={search} disabled={pending}
        onChange={(event) => { setSearch(event.target.value); setPage(0); }} placeholder="Buscar en todo el catálogo…" />
    </div>
    <CatalogPicker id={catalogId} catalog={options} value={catalogPartId}
      // Radix may emit an empty value when options unmount during verification.
      onChange={(value) => { if (value) setCatalogPartId(value); }}
      loading={!catalogReady} error={catalogQuery.isError} errorValue={catalogQuery.error} retrying={catalogQuery.isFetching} pending={pending}
      onRetry={() => { void catalogQuery.refetch(); }} />
    {selectedUnavailable && (
      <div className="flex flex-wrap items-center gap-2">
        <p role="status" className="text-sm text-muted-foreground">El SKU seleccionado ya no está disponible para habilitar.</p>
        <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => {
          setCatalogPartId("");
          setSearch("");
          setPage(0);
          searchRef.current?.focus();
        }}>Elegir otro SKU</Button>
      </div>
    )}
    {catalogReady && availableCatalog.length === 0 && <p className="text-sm text-muted-foreground">
      {data?.totalCount === 0 ? "No hay SKUs activos que coincidan con la búsqueda." : "Los SKUs de esta página ya están habilitados. Busca otro SKU o cambia de página."}
    </p>}
    <div className="flex items-center justify-between gap-2" aria-label="Paginación del catálogo">
      <Button variant="outline" size="sm" onClick={() => setPage(page - 1)} disabled={!catalogReady || pending || page === 0}>Anterior</Button>
      <span className="text-sm text-muted-foreground" aria-live="polite">{catalogReady ? `Página ${page + 1} de ${totalPages}` : catalogQuery.isError ? "Catálogo no disponible" : "Cargando catálogo…"}</span>
      <Button variant="outline" size="sm" onClick={() => setPage(page + 1)} disabled={!catalogReady || pending || page + 1 >= totalPages}>Siguiente</Button>
    </div>
  </>;
}

function CatalogPicker({ id, catalog, value, onChange, loading, error, errorValue, retrying, pending, onRetry }: {
  id: string; catalog: ActivationCatalogPart[]; value: string; onChange: (value: string) => void;
  loading: boolean; error: boolean; errorValue?: unknown; retrying: boolean; pending: boolean; onRetry: () => void;
}) {
  if (error) return <QueryErrorState entity="el catálogo LiftGo" error={errorValue} bare isRetrying={retrying} onRetry={onRetry} />;
  return <div className="space-y-1.5">
    <Label htmlFor={id}>SKU LiftGo *</Label>
    <Select value={value} onValueChange={onChange} disabled={loading || catalog.length === 0 || pending}>
      <SelectTrigger id={id}><SelectValue placeholder={loading ? "Cargando…" : catalog.length === 0 ? "Sin SKUs disponibles" : "Seleccionar SKU"} /></SelectTrigger>
      <SelectContent>
        {catalog.map((part) => <SelectItem key={part.id} value={part.id}>{part.sku} · {part.name}</SelectItem>)}
      </SelectContent>
    </Select>
  </div>;
}

function Field({ label, value, onChange, type = "text", placeholder, error, inputRef }: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  placeholder?: string;
  error?: string;
  inputRef?: Ref<HTMLInputElement>;
}) {
  const id = useId();
  const errorId = `${id}-error`;
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input
        ref={inputRef}
        id={id}
        type={type}
        min={type === "number" ? 0 : undefined}
        value={value}
        placeholder={placeholder}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        onChange={(event) => onChange(event.target.value)}
      />
      {error && <p id={errorId} role="alert" className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
