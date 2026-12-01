# Migraciones 0149 a 0151: pagos y refacturación de extensiones

El árbol Drizzle revisado pasa de
`056d59f738ae00e8f53277047688e1f79f869f25` a
`b2ae68d9c8bcbba0f7c0f41b9777f34712a809bb`. El árbol Supabase conserva
`3e3575f5ff6d509ecdd624ae7fc1772508b5dce6`.

El delta agrega tres SQL, sus entradas de journal (`version` igual a `7`,
`breakpoints` igual a `true`) y tres snapshots vacíos encadenados. Conserva
los bytes de los SQL, las entradas y los snapshots previos.

| Migración | `when` | SHA256 canónico (LF) |
| --- | --- | --- |
| `0149_payments_updated_at.sql` | `1796073788458` | `ad867e227cf440d4911a22233d57558f1e7c5f8f238586ba362b6a4091753756` |
| `0150_extension_billing_release.sql` | `1796075775746` | `eb1ddef0be83580db3c14b9a758d5d93c0f4ccda62416957d030f0ec58496ef7` |
| `0151_extension_rebill_authorizations.sql` | `1796077029723` | `74bef1a7f541240d83354f8cb43e5ac75f64d3631ed4f9fde1c28229d649c434` |

La 0149 agrega `payments.updated_at` con `NOT NULL DEFAULT now()` y el trigger
estándar de actualización. El valor por omisión llena las filas existentes;
ninguna otra columna cambia.

La 0150 define el predicado de cancelación definitiva, la guarda de bloqueo
de facturación de extensiones y la RPC de liberación auditada, con EXECUTE
revocado a PUBLIC y anon. La 0151 crea la tabla de autorizaciones de
refacturación con RLS habilitada y forzada, lectura para authenticated según
política de organización y rol, y escritura solo mediante RPC. Su trigger sobre
facturas aplica o descarta autorizaciones pendientes y captura sus propios
errores para no detener la escritura del estado fiscal.

Las escrituras de negocio de estas funciones ocurren solo al invocarlas. La
instalación comprende DDL, ACL y definiciones; carece de escrituras de
negocio, HTTP y operaciones de cron.

El guard de CI verifica la identidad exacta del nuevo árbol. Sus pruebas fijan
los tres SQL y el journal, y rechazan tanto el árbol anterior como una
alteración de cualquiera de los tres archivos antes del parcheo. La
comprobación se limita al código versionado y al replay aislado de CI.
