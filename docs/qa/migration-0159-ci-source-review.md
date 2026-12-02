# Migración 0159: desactivación de función temporal Facturapi 6 (Fase 5)

El árbol Drizzle revisado pasa de
`4e22245b67bac6f2fda9db943aba3d0cc845c5a2` a
`cb441b4fc64b673dbbccc775e5b5fb5a8b38a76c`. El árbol Supabase conserva
`3e3575f5ff6d509ecdd624ae7fc1772508b5dce6`.

El delta de esta revisión agrega sólo la migración `0159` y su entrada de
journal (`idx` igual a `159`, `version` igual a `7`, `breakpoints` igual a
`true`). Conserva intactos los bytes de los SQL y las entradas previas.

| Migración | `when` | SHA256 canónico (LF) |
| --- | --- | --- |
| `0159_disable_qa_fx6_preview_fn.sql` | `1796350000000` | `3617da13201e84b518238300a2479a06683e11b73a190ec119381b9cb680aaf2` |

La `0159` reemplaza `public.qa_fx6_elogistix_test_key_is_exclusive()` por
`SELECT false` (sin `DROP`, conservando la compatibilidad histórica) y revoca
`EXECUTE` de `PUBLIC`, `anon`, `authenticated` y `service_role`. No contiene
DML de negocio, llamadas HTTP ni tareas cron en instalación.
