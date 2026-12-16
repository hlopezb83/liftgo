// Barrel público de la feature "bank-reconciliation".
// Re-exporta la API consumida por otras features.
// Generado automáticamente; ampliar manualmente si hace falta.
export { ReconciliationBadge } from "./components/ReconciliationBadge";
export {
  useReconciliationStatus,
  useReconciliationStatusMap,
  type ReconciliationStatus,
} from "./hooks/useReconciliationStatus";

// v7.218.0 · ARQ2-A5
export { bankLineKeys } from "./lib/queryKeys";
export { reconciliationStatusKey } from "./hooks/useReconciliationStatus";
