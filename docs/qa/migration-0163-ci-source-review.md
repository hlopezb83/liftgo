# Migración 0163: bloqueo transaccional del último administrador activo

El árbol Drizzle revisado pasa de
`97b78d9c35afa9f984423059c17fd421a028926d` a
`671b6ed5f5806483ea164f795f69ea3a0bdae984`. El árbol Supabase conserva
`3e3575f5ff6d509ecdd624ae7fc1772508b5dce6`.

El delta de esta revisión agrega sólo la migración `0163` y su entrada de
journal (`idx` igual a `163`, `version` igual a `7`, `breakpoints` igual a
`true`). Conserva intactos los bytes de los SQL y las entradas previas.

| Migración | `when` | SHA256 canónico (LF) |
| --- | --- | --- |
| `0163_atomic_user_status_last_admin_lock.sql` | `1796370000000` | `65263f170a85c44d1cb4f87b48fdefea22a998a56f942cafaf589857d89da893` |

La `0163` define `public.assert_not_last_active_admin(uuid, uuid)` y
`public.assert_and_toggle_user_status(uuid, uuid, boolean, timestamptz)` con
`SECURITY DEFINER`, `SET search_path = public` y `EXECUTE` exclusivo para
`service_role` (revocado de `PUBLIC`, `anon` y `authenticated`). Ambas toman
locks `FOR UPDATE` ordenados por `user_id` sobre las filas `user_roles`,
`organization_memberships` y `profiles` de los administradores de la empresa
antes de contar administradores activos restantes o escribir `profiles.is_active`
con verificación CAS de `updated_at` y contexto `app.organization_id` en la misma
transacción. También acota `public.guard_profiles_last_active_admin()` por
empresa con el mismo orden determinista de bloqueo. No contiene DML de negocio,
llamadas HTTP ni tareas cron en instalación.
