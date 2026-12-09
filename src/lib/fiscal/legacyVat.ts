// El canónico vive junto a las Edge Functions para garantizar paridad exacta
// entre validaciones de cliente y Edge Functions (Deno) sin duplicar listas ni mensajes.
export {
  hasLegacyVat,
  isNotObsoleteVat,
  LEGACY_VAT_MESSAGE,
  legacyVatNeedsCorrection,
  sameFiscalLines,
} from "../../../supabase/functions/_shared/legacyVat";
