// Barrel público de la feature "suppliers".
// Re-exporta la API consumida por otras features.
// Generado automáticamente; ampliar manualmente si hace falta.
export { CLABE_REGEX, isValidClabe, maskClabe } from "./hooks/useSupplierBankAccounts";
export { useSuppliers } from "./hooks/useSuppliers";

export { SupplierField } from "./components/SupplierField";
export type { BillDetailSheetProps } from "./components/SupplierLinkedExpenses";
