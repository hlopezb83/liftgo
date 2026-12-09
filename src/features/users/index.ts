// Barrel público de la feature "users".
// Re-exporta la API consumida por otras features.
export { AuthSnapshotSync } from "./components/AuthSnapshotSync";
// Re-export acotado para consumidores con frontera de PR (CRMPage, QuoteDetailActions).
export { useHasModuleAccess, useUserRole } from "@/hooks/rbac";
