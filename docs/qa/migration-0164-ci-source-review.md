# Migración 0164: recibo del bloqueo transaccional del último administrador activo

El árbol Drizzle revisado pasa de `671b6ed5f5806483ea164f795f69ea3a0bdae984`
a `955f814b077a4817588982b165a7cdedd98979d4`. El árbol Supabase conserva
`3e3575f5ff6d509ecdd624ae7fc1772508b5dce6`.

El delta añade sólo el recibo 0164, su entrada de journal y el snapshot vacío
generados por la herramienta oficial. Los SQL, journal y snapshots anteriores
conservan sus bytes; la migración 0163 de `bca362eeb` no se duplica ni modifica.

| Migración | `when` | SHA256 canónico UTF-8/LF |
| --- | --- | --- |
| `0163_atomic_user_status_last_admin_lock.sql` | `1796370000000` | `65263f170a85c44d1cb4f87b48fdefea22a998a56f942cafaf589857d89da893` |
| `0164_atomic_user_status_last_admin_lock_receipt.sql` | `1796840146107` | `2cb96a9ec0156f9c775e8436c4eaa0c6cf01da344d3d3168fbb671d09c33069f` |

La entrada nueva usa `idx: 164`, `version: 7` y `breakpoints: true`. El snapshot
enlaza al último snapshot existente (0162). El recibo usa `DO $receipt$` y
sólo consulta catálogos y lanza excepciones ante incumplimiento. No contiene
DDL, DML, cambios de ACL, escrituras al ledger ni vínculo al ledger de
producción; se ejecuta también durante el replay aislado de CI.

Comprueba que `public.assert_not_last_active_admin(uuid,uuid)`,
`public.assert_and_toggle_user_status(uuid,uuid,boolean,timestamptz)` y
`public.guard_profiles_last_active_admin()` existen; que `anon` y
`authenticated` no tienen `EXECUTE` sobre ninguna de las tres; y que
`service_role` conserva `EXECUTE` sobre las dos RPC. No usa `PUBLIC` como
nombre de rol, que `has_function_privilege` no acepta.

La consulta de sólo lectura posterior a la activación confirmó en `pg_proc`
las tres funciones como `SECURITY DEFINER`, sin `EXECUTE` para `anon` ni
`authenticated` y con `EXECUTE` para `service_role`, y la continuidad del
ledger 0162 → 0163 → 0164, con hashes coincidentes. No se invocó ninguna de
las funciones ni se escribieron datos.

No se desplegaron Edge Functions ni se publicó. La herramienta regeneró
`src/integrations/supabase/types.ts` y tocó `public/version.json`; ambos se
restauraron a `HEAD`, por lo que los tipos quedan byte-exactos a `main`
(`bca362eeb`), con SHA256
`9a80aac3a43b8ccaea54180f2186c2dfab851861a03aafaab26936bb054eef2b`.

El guard y sus pruebas fijan esta identidad; la validación completa del replay
corresponde a GitHub Actions, no a pruebas con escritura en producción.
