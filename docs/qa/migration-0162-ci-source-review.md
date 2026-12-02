# Recibo oficial 0162: activación de `0161_user_delete_set_null_fks`

El árbol Drizzle revisado pasa de
`0cbec83894a69bf6e5479613069655b1365b0d31` a
`97b78d9c35afa9f984423059c17fd421a028926d`. El árbol Supabase conserva
`3e3575f5ff6d509ecdd624ae7fc1772508b5dce6`.

La activación oficial en Lovable Cloud aplicó `0161` y agregó únicamente el
recibo de aserción portable `0162`, su entrada de journal (`idx = 162`,
`when = 1796360000001`) y el snapshot vacío `meta/0162_snapshot.json` enlazado
a `0160`.

| Migración | `when` | SHA256 canónico (LF) |
| --- | --- | --- |
| `0162_user_delete_set_null_fks_receipt.sql` | `1796360000001` | `3f47866d3418d512fcb01bbe53b52f435274de74e1fd0ed4f7befee9b39f1fc6` |

El recibo `0162` es un bloque `DO $receipt$ ... END $receipt$;` de solo lectura
que verifica las 10 FKs `ON DELETE SET NULL` hacia `auth.users(id)`, la
nulabilidad de `part_stock_adjustments.adjusted_by` y los privilegios
`service_role`-only de `public.discard_internal_user(uuid, uuid, uuid)`, sin DDL,
DML, cambios de ACL ni acoplamiento al ledger.
