import { useRef, useState } from "react";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { usePrefillEffect } from "@/hooks/usePrefillEffect";
import { useUnsavedChangesGuard } from "@/hooks/useUnsavedChangesGuard";
import { notifyValidation } from "@/lib/ui/appFeedback";
import { useActivationCatalogPage } from "./useActivationCatalogPage";
import { useActivateCatalogPart } from "./usePartInventoryMutations";

export const ACTIVATION_NUMBER_FIELDS = [
  { key: "stock", label: "Stock inicial" },
  { key: "minimum", label: "Stock mínimo" },
  { key: "cost", label: "Costo unitario" },
] as const;

export type ActivationNumberField = (typeof ACTIVATION_NUMBER_FIELDS)[number]["key"];

export function activationNumberError(key: ActivationNumberField, value: number) {
  if (!Number.isFinite(value) || value < 0) return "Ingresa un número mayor o igual a 0.";
  if (key !== "cost" && !Number.isInteger(value)) return "Ingresa un número entero.";
  return undefined;
}

export function useCatalogSelection(open: boolean) {
  const [catalogPartId, setCatalogPartId] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const debouncedSearch = useDebouncedValue(search.trim());
  const catalogQuery = useActivationCatalogPage({ open, search: debouncedSearch, page, selectedId: catalogPartId });
  const catalogReady = catalogQuery.isReady && search.trim() === debouncedSearch;
  const data = catalogReady ? catalogQuery.data : undefined;
  const availableCatalog = data?.items ?? [];
  const selected = data?.selected;
  const options = selected && !availableCatalog.some((part) => part.id === selected.id)
    ? [selected, ...availableCatalog] : availableCatalog;
  const selectedActive = catalogReady && selected?.id === catalogPartId;
  usePrefillEffect(() => {
    if (data && data.pageIndex !== page) setPage(data.pageIndex);
  }, [data?.pageIndex]);
  usePrefillEffect(() => {
    if (!open) return;
    setCatalogPartId("");
    setSearch("");
    setPage(0);
  }, [open]);
  const selectedUnavailable = catalogReady && !!catalogPartId && !selectedActive;
  return {
    catalogPartId,
    setCatalogPartId,
    search,
    setSearch,
    page,
    setPage,
    catalogQuery,
    catalogReady,
    data,
    availableCatalog,
    options,
    selectedActive,
    selectedUnavailable,
  };
}

/**
 * Encapsula selección de catálogo, validación y mutación para `ActivatePartDialog`.
 */
export function useActivatePartDialog(open: boolean, onOpenChange: (open: boolean) => void) {
  const activate = useActivateCatalogPart();
  const catalog = useCatalogSelection(open);
  const { catalogPartId, catalogReady, selectedActive } = catalog;
  const [numbers, setNumbers] = useState({ stock: "0", minimum: "0", cost: "0" });
  const [showNumberErrors, setShowNumberErrors] = useState(false);
  const numberInputs = useRef<Partial<Record<ActivationNumberField, HTMLInputElement | null>>>({});
  const [location, setLocation] = useState("");
  const isDirty = !!catalogPartId || Object.values(numbers).some((value) => value !== "0") || !!location;

  useUnsavedChangesGuard(open && isDirty && !activate.isPending);
  usePrefillEffect(() => {
    if (!open) return;
    setNumbers({ stock: "0", minimum: "0", cost: "0" });
    setShowNumberErrors(false);
    setLocation("");
  }, [open]);

  const setNumberField = (key: ActivationNumberField, value: string) =>
    setNumbers((previous) => ({ ...previous, [key]: value }));

  const registerNumberInput = (key: ActivationNumberField) => (input: HTMLInputElement | null) => {
    numberInputs.current[key] = input;
  };

  const submit = () => {
    if (!catalogReady || activate.isPending) return;
    if (!selectedActive) {
      notifyValidation({ message: "Selecciona un SKU del catálogo LiftGo" });
      return;
    }
    const invalid = ACTIVATION_NUMBER_FIELDS.find(({ key }) => activationNumberError(key, Number(numbers[key])));
    if (invalid) {
      setShowNumberErrors(true);
      numberInputs.current[invalid.key]?.focus();
      return;
    }
    activate.mutate({
      catalogPartId,
      stockQuantity: Number(numbers.stock),
      minStockLevel: Number(numbers.minimum),
      unitCost: Number(numbers.cost),
      location: location || null,
    }, { onSuccess: () => onOpenChange(false) });
  };

  return {
    catalog,
    numbers,
    setNumberField,
    showNumberErrors,
    registerNumberInput,
    location,
    setLocation,
    isDirty,
    isPending: activate.isPending,
    selectedActive,
    submit,
  };
}
