// El canónico vive junto a las Edge Functions para garantizar paridad exacta
// del catálogo SAT c_RegimenFiscal entre cliente y servidor.
export {
  isValidRegimenFiscalCode,
  REGIMEN_FISCAL_CATALOG,
  regimenAplicaPersona,
  tipoPersonaFromRfc,
} from "../../../supabase/functions/_shared/regimenFiscal";
