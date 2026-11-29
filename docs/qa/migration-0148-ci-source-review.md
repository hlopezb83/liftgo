# Migración 0148 para webhooks de Facturapi

El árbol Drizzle revisado pasa de
`516f3b388f1bc955828b7486c2918b51b65eab0e` a
`056d59f738ae00e8f53277047688e1f79f869f25`. El árbol Supabase conserva
`3e3575f5ff6d509ecdd624ae7fc1772508b5dce6`.

El delta agrega `0148_facturapi_webhook_settings.sql` y la entrada 148 del
journal con `when` igual a `1794542400005`, `version` igual a `7` y
`breakpoints` igual a `true`. Conserva los bytes de los SQL, las entradas y
los snapshots previos. El carril aplica este SQL manual desde el journal.
Su SHA256 canónico con finales LF es
`b39f5960fcf12ad382674fc12b8711cb26253b602798d3a771fbd30f07a254ae`.

La tabla nueva activa RLS y revoca el acceso de PUBLIC, anon y authenticated.
Por cada organización y modo se guarda un vínculo. La unicidad de la
organización de Facturapi por modo evita vincular un mismo origen a dos
organizaciones de LiftGo. La restricción de modo distingue Test y Live.

Las dos columnas nuevas conservan el ambiente fiscal de notas de crédito y
complementos de pago. Empiezan en NULL para registros existentes. Los
triggers protegen ambas columnas y la de facturas contra cambios desde anon
o authenticated y permiten que el procesamiento fiscal fije la procedencia.
La instalación comprende DDL y ACL. El SQL carece de escrituras de negocio,
HTTP y operaciones de cron.

El guard de CI verifica la identidad exacta del nuevo árbol. Sus pruebas fijan
el SQL y el journal, y rechazan tanto el árbol anterior como una alteración
del archivo 0148 antes del parcheo. La comprobación se limita al código
versionado y al replay aislado de CI.
