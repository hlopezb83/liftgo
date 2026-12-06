/**
 * Legacy global React Query persistence keys purged on sign-out and cache migration.
 * Identity-scoped persistence uses `PERSIST_KEY_PREFIX` (`liftgo:rq-cache:v4`).
 */
export const LEGACY_RQ_CACHE_KEYS = [
  "liftgo:rq-cache:v1",
  "liftgo:rq-cache:v2",
  "liftgo:rq-cache:v3",
] as const;
