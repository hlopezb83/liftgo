# Migración 0156: recibo de la creación atómica de cliente con prospecto

El árbol Drizzle revisado pasa de
`8fe30b613fd01dae664aff0925dc863671cf0561` a
`3683d4f8df7087eb53020f6d89b2620ce2eeb36c`. El árbol Supabase conserva
`3e3575f5ff6d509ecdd624ae7fc1772508b5dce6`.

El delta de esta revisión agrega sólo el recibo 0156, su entrada de journal
(`idx` igual a `156`, `version` igual a `7`, `breakpoints` igual a `true`) y su
snapshot generado. Conserva los bytes de los SQL, las entradas y los snapshots
previos, incluida la 0155.

| Migración | `when` | SHA256 canónico (LF) |
| --- | --- | --- |
| `0155_create_customer_with_prospect_link.sql` | `1796250000000` | `dc402ecc68ed87720df95b40444090f74f6e0996969e8eb9a6f4b945585dd611` |
| `0156_create_customer_with_prospect_link_receipt.sql` | `1796250000001` | `a4946f81272dd97c7c3a770f80c56e0d66b61ef48bf1b3c9e108375d4521053f` |

La 0156 es un recibo de sólo aserciones dentro de un bloque `DO`: comprueba
que `public.create_customer_with_prospect_link(jsonb, uuid)` existe, que es
`SECURITY INVOKER`, que `authenticated` puede ejecutarla y que `anon` no puede.
No contiene DDL, DML, cambios de ACL ni escrituras al ledger. Es portable: no
se liga al ledger de producción, por lo que también se ejecuta en el replay
aislado de CI.

Activación del 2 de diciembre de 2026 (UTC): la herramienta oficial aplicó la
0155 intacta y enseguida la 0156; el ledger quedó con ambas filas después de
la 0154. Una consulta de sólo lectura posterior confirmó la función, su modo
`SECURITY INVOKER` y los permisos de ejecución. No se invocó la función ni se
escribieron datos de negocio.

El guard de CI verifica la identidad exacta del nuevo árbol y sus pruebas
fijan los SQL 0149–0156 y el journal. La comprobación se limita al código
versionado y al replay aislado de CI.
