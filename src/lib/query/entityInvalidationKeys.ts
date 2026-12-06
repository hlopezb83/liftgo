import { createEntityKeys } from "./createEntityKeys";

/**
 * Shared entity invalidation key prefixes for cross-feature cache invalidation.
 * Avoids importing another feature's barrel solely to invalidate its query keys.
 */
export const entityInvalidationKeys = {
  bookings: createEntityKeys("bookings"),
  deliveries: createEntityKeys("deliveries"),
} as const;
