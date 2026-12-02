# Migración 0157: hardening de cobertura RLS multiempresa

El árbol Drizzle revisado pasa de
`3683d4f8df7087eb53020f6d89b2620ce2eeb36c` a
`9acc99999089ad8329f9ab1f78f3aae6b4c89d7c`. El árbol Supabase conserva
`3e3575f5ff6d509ecdd624ae7fc1772508b5dce6`.

El delta de esta revisión agrega sólo la migración `0157` y su entrada de
journal (`idx` igual a `157`, `version` igual a `7`, `breakpoints` igual a
`true`). Conserva intactos los bytes de los SQL y las entradas previas.

| Migración | `when` | SHA256 canónico (LF) |
| --- | --- | --- |
| `0157_multi_org_coverage_hardening.sql` | `1796300000000` | `f5c036c031bef2a2ce8c3b35a28fc63d7508c074636813dd4ac6cd23d2c25579` |

La `0157` añade únicamente controles de aislamiento multiempresa sobre tablas
existentes (`0148` y `0151`):

- `public.facturapi_webhook_settings`: habilita `FORCE ROW LEVEL SECURITY` y
  crea la policy `RESTRICTIVE` deny-all para `anon, authenticated` (`USING (false)
  WITH CHECK (false)`), sin abrir grants.
- `public.extension_rebill_authorizations`: crea la policy `RESTRICTIVE`
  `org_scope_isolation` y el trigger `trg_organization_write_context` hacia
  `public.enforce_organization_write_context()`.

No contiene DML de negocio, llamadas HTTP ni tareas cron en instalación.
