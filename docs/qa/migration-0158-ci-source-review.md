# Migración 0158: recibo de aislamiento multiempresa

El árbol Drizzle revisado pasa de `9acc99999089ad8329f9ab1f78f3aae6b4c89d7c`
a `4e22245b67bac6f2fda9db943aba3d0cc845c5a2`. El árbol Supabase conserva
`3e3575f5ff6d509ecdd624ae7fc1772508b5dce6`.

El delta añade sólo el recibo 0158, su entrada de journal y el snapshot vacío
generados por la herramienta oficial. Los SQL, journal y snapshots anteriores
conservan sus bytes; la migración 0157 de `9689c5fa0` no se duplica ni modifica.

| Migración | `when` | SHA256 canónico UTF-8/LF |
| --- | --- | --- |
| `0157_multi_org_coverage_hardening.sql` | `1796300000000` | `f5c036c031bef2a2ce8c3b35a28fc63d7508c074636813dd4ac6cd23d2c25579` |
| `0158_multi_org_coverage_hardening_receipt.sql` | `1796300000001` | `ad376ac25c3ef754c5708edb97e48244ef9044c2ab96b094a3a949fe89cecd1c` |

La entrada nueva usa `idx: 158`, `version: 7` y `breakpoints: true`. El snapshot
enlaza al último snapshot existente (0156). El recibo usa `DO $receipt$` y
sólo consulta catálogos y lanza excepciones ante incumplimiento. No contiene
DDL, DML, cambios de ACL, escrituras al ledger ni vínculo al ledger de producción;
se ejecuta también durante el replay aislado de CI.

Comprueba FORCE RLS y la política RESTRICTIVE
`facturapi webhook settings deny clients` en `facturapi_webhook_settings`,
además de la política RESTRICTIVE `org_scope_isolation` y el trigger no interno
`trg_organization_write_context` en `extension_rebill_authorizations`.

La consulta de sólo lectura posterior a la activación confirmó las cuatro
condiciones y la continuidad del ledger 0156 → 0157 → 0158, con hashes coincidentes.
No se invocaron funciones de negocio, desplegaron Edge Functions ni publicó.
Se descartaron las regeneraciones automáticas de tipos, incluida la del commit
automático `42c6e2bce` previo a esta solicitud, que ya causaba errores de tipos.
`src/integrations/supabase/types.ts` queda byte-exacto al `main` solicitado
(`9689c5fa0`), sin ediciones manuales ni nuevos tipos generados, con SHA256
`9bebf95c65d6546251e9f1ed05393059cd01d40c88f34eec8da63d89cc74b095`.
El chequeo estático y la vista previa posterior a la restauración pasan.

El guard y sus pruebas fijan esta identidad; la validación completa del replay
y de RLS corresponde a GitHub Actions, no a pruebas con escritura en producción.