# Migraciones 0152 a 0154: fecha de pago y tipos de cambio Banxico

El árbol Drizzle revisado pasa de
`caf8f8a83c43b859279870727b8ced8a2b49b73b` a
`d3a3142232e532a1f276d2a485b118c06a69569d`. El árbol Supabase conserva
`3e3575f5ff6d509ecdd624ae7fc1772508b5dce6`.

El delta de esta revisión agrega sólo el recibo 0154, su entrada de journal
(`version` igual a `7`, `breakpoints` igual a `true`) y su snapshot generado.
Conserva los bytes de los SQL, las entradas y los snapshots previos, incluidas
la 0152 y la 0153.

| Migración | `when` | SHA256 canónico (LF) |
| --- | --- | --- |
| `0152_allow_payment_before_invoice.sql` | `1796081285937` | `d607e2af419b96fd5fc72c8af73bd2ff8203546c27a8cf12f51f6b03d7ecb7c4` |
| `0153_exchange_rates_banxico.sql` | `1796166000000` | `003dd7bfb00a5dbfbaba18a20510e136cfab99fb0309f7ad1d1d679eb1a8c9de` |
| `0154_exchange_rates_banxico_receipt.sql` | `1796172364573` | `c3942257a5b74ef64e42aca2e94031c4e3c2e0f72f9287d01d7e437eee59b2ee` |

La 0153 crea `public.exchange_rates` (lectura para `authenticated` con RLS,
escritura sólo `service_role`) y la RPC `SECURITY INVOKER`
`get_effective_exchange_rate(text, date, text)`.

La 0154 es un recibo de sólo aserciones dentro de un bloque `DO`: comprueba
que la tabla existe, que RLS está habilitada, que la RPC existe y que
`authenticated` y `service_role` pueden ejecutarla. No contiene DDL, DML,
cambios de ACL ni escrituras al ledger. Es portable: no se liga al ledger de
producción, por lo que también se ejecuta en el replay aislado de CI.

Activación del 2 de diciembre de 2026 (UTC): la herramienta oficial aplicó la
0153 intacta y enseguida la 0154; el ledger quedó con ambas filas después de
la 0152. La programación de la sincronización no vive en migraciones: son dos
horarios HTTP administrados que llaman a `/api/public/cron/sync-banxico-fx`.

El guard de CI verifica la identidad exacta del nuevo árbol y sus pruebas
fijan los SQL 0149–0154 y el journal. La comprobación se limita al código
versionado y al replay aislado de CI.
