# Migración 0161: FKs ON DELETE SET NULL y cascada en `discard_internal_user`

El árbol Drizzle revisado pasa de
`b2eadad12ed71fa339be97f51e12b6121e092de4` a
`0cbec83894a69bf6e5479613069655b1365b0d31`. El árbol Supabase conserva
`3e3575f5ff6d509ecdd624ae7fc1772508b5dce6`.

El delta de esta revisión agrega sólo la migración `0161` y su entrada de
journal (`idx` igual a `161`, `version` igual a `7`, `breakpoints` igual a
`true`). Conserva intactos los bytes de los SQL y las entradas previas.

| Migración | `when` | SHA256 canónico (LF) |
| --- | --- | --- |
| `0161_user_delete_set_null_fks.sql` | `1796360000000` | `4a72591df62887e4dd8dfb0acf9a52f5bb37fa719df8fd122cb6a7eb08a7dbbc` |

La `0161` convierte a `ON DELETE SET NULL` las 10 llaves foráneas hacia
`auth.users(id)` que tenían `ON DELETE NO ACTION` (incluyendo quitar `NOT NULL`
a `part_stock_adjustments.adjusted_by`), fija `app.discard_internal_user` en
`public.discard_internal_user` y permite exclusivamente dicha cascada `SET NULL`
en `public.guard_archived_damage_immutable()` y
`public.guard_closed_maintenance_header()`. No contiene DML de negocio,
llamadas HTTP ni tareas cron en instalación.
