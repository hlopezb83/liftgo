# Migración 0160: recibo de desactivación de la función temporal Facturapi 6

El árbol Drizzle revisado pasa de `cb441b4fc64b673dbbccc775e5b5fb5a8b38a76c`
a `b2eadad12ed71fa339be97f51e12b6121e092de4`. El árbol Supabase conserva
`3e3575f5ff6d509ecdd624ae7fc1772508b5dce6`.

El delta añade sólo el recibo 0160, su entrada de journal y el snapshot vacío
generados por la herramienta oficial. Los SQL, journal y snapshots anteriores
conservan sus bytes; la migración 0159 de `aeaa6fbe5` no se duplica ni modifica.

| Migración | `when` | SHA256 canónico UTF-8/LF |
| --- | --- | --- |
| `0159_disable_qa_fx6_preview_fn.sql` | `1796350000000` | `3617da13201e84b518238300a2479a06683e11b73a190ec119381b9cb680aaf2` |
| `0160_disable_qa_fx6_preview_fn_receipt.sql` | `1796350000001` | `e5f3fac5d43b3da36473f4bbe345569df2efdcd44fd8f666c9d9f354ea17baf4` |

La entrada nueva usa `idx: 160`, `version: 7` y `breakpoints: true`. El snapshot
enlaza al último snapshot existente (0158). El recibo usa `DO $receipt$` y
sólo consulta catálogos, evalúa la función desactivada y lanza excepciones ante
incumplimiento. No contiene DDL, DML, cambios de ACL, escrituras al ledger ni
vínculo al ledger de producción; se ejecuta también durante el replay aislado
de CI.

Comprueba que `public.qa_fx6_elogistix_test_key_is_exclusive()` existe, que
devuelve `false` y que ninguno de `anon`, `authenticated` o `service_role`
tiene `EXECUTE` sobre ella.

La consulta de sólo lectura posterior a la activación confirmó el cuerpo
`SELECT false`, la ACL limitada al propietario, la ausencia de `EXECUTE` para
los tres roles y la continuidad del ledger 0158 → 0159 → 0160, con hashes
coincidentes. El rol de sólo lectura no puede ejecutar la función (error
`42501`), lo que es consistente con la revocación; el valor `false` lo
verificó el propio recibo al aplicarse con el rol de migración.

No se desplegaron Edge Functions ni se publicó. La herramienta no alteró
`src/integrations/supabase/types.ts`, que queda byte-exacto a `main`
(`aeaa6fbe5`), con SHA256
`7ba6e184d79182ed21b3bc4223e667753ecc1bffb23f475abcf9c1986145ad40`.

El guard y sus pruebas fijan esta identidad; la validación completa del replay
corresponde a GitHub Actions, no a pruebas con escritura en producción.
