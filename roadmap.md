# Roadmap operativo

Revisado el 2 de diciembre de 2026. Sólo pendientes abiertos; lo terminado
está en `CHANGELOG.md` y en el historial de Git.

## Auditoría de archivos md (30 de noviembre de 2026)

- [x] Borrados los informes fechados que ni el código ni la CI usan (decisión del usuario: «Borrar todos los no usados»), con sus archivos de evidencia; se conservan guías vigentes y lo referenciado.
- [x] Guías desactualizadas corregidas e índice de `docs/` rehecho. CI completa pendiente.

## Activación Banxico del PR #548

- [x] Migración 0153 aplicada intacta junto con el recibo de sólo lectura 0154; tabla, RLS, función y permisos verificados por consulta (2 de diciembre, UTC).
- [x] Dos horarios administrados de lunes a viernes, 12:30 y 18:00 `America/Monterrey` (`30 18 * * 1-5` y `0 0 * * 2-6` UTC), hacia `/api/public/cron/sync-banxico-fx`.
- [x] Sincronización real ejecutada desde Preview: 10 tasas SF60653 y tasa vigente correcta. No se ejecutó el generador de facturas.
- [ ] Publicar: los horarios llaman a la app publicada y devolverán error hasta que esta versión esté publicada. Después, confirmar la primera ejecución programada.
- [ ] Los tipos generados del backend no se actualizaron: el generador actual produce un formato que rompe 27 puntos de compilación; se conserva la versión anterior y el contrato local `exchangeRateRpc.ts`. Requiere un cambio aparte.
- [ ] CI completa pendiente con el nuevo árbol de migraciones (0154).

## Activación del PR #549 (cliente con vínculo a prospecto)

- [x] Migración 0155 aplicada intacta junto con el recibo de sólo lectura 0156; función, modo y permisos verificados por consulta (2 de diciembre, UTC).
- [x] `sync-banxico-fx` y `generate-recurring-invoices` desplegadas de nuevo desde `cab7d4fdd`; no se ejecutó el generador de facturas.
- [ ] Publicar y probar en la app la creación de un cliente desde un prospecto; la función no se invocó.
- [ ] CI completa pendiente con el nuevo árbol de migraciones (0156).

## Esperan al usuario

- [ ] Publicar la liberación asistida de extensiones (8.58.x). No se probó en navegador ni con una cancelación real. RSV-0051 requiere pulsar una vez «Liberar para refacturar».
- [ ] Autorizar el despliegue de `stamp-cfdi` (clave SAT 78121604 de renta) y revisar las facturas históricas con el contador. No consta que ya se haya desplegado.
- [ ] Facturapi 6, verificación posterior a la activación: 4 CFDI de ELOGISTIX en ambiente de prueba, PDF/XML, cancelación y persistencia. No probado de punta a punta.
- [ ] Facturapi 6, Fase 5: retirar el alias npm `facturapi6-preview`, la pantalla QA de preflight, los kits y copias de `qa/` y desactivar la función booleana sin DROP. Ya pasaron las dos semanas desde la ventana del 10 de noviembre; espera confirmación de estabilidad.
- [ ] Facturapi 6, ruta alternativa de sandbox (PR #438): sólo si se elige; requiere revisión independiente, aprobación y sesión admin del tenant. Ver `qa/facturapi6-phase3/adaptation/WIRING_REVIEW.md`.

## Pendientes de CI

- [ ] Confirmar CI en verde tras registrar las migraciones 0149–0151 en el guard (8.58.1).
- [ ] Prueba SQL en base efímera de la liberación automática de extensiones (suite manual `rls`).

## Sentry

- [ ] LIFTGO-C (recuperación de chunks) y LIFTGO-A (edición de facturas de proveedor): contrastar la versión publicada con los eventos posteriores. Las correcciones están en el código; la resolución del incidente no está acreditada.
- Usar los short IDs LIFTGO y las etiquetas/release de LiftGo para delimitar el alcance; no corregir otras aplicaciones.

## QA visual nunca ejecutada en navegador real (lote de octubre)

- [ ] V01 contraste (Resultados con sesión), V02–V03 acciones de proveedor y filtros (1366/1440/375), V04–V05 y KPI móvil (375/640/1024/1440 y texto al 200%), V06 inspector bancario, V08 detalle de equipo (375/1440), V09 acciones móviles de reserva (320/375/390). Las pruebas de componente pasaron; jsdom no demuestra geometría.
- [ ] KPI al 200%: con etiquetas de tres o más líneas se pierde la alineación en Resultados y hay desbordes en StatCards/MRR a 375.
- [ ] V08: `useForkliftFinancials` y `useUserRole` conservan datos en caché tras un cambio de rol en caliente; requiere revisión separada de permisos/caché.

## Multiempresa (recomendaciones abiertas desde septiembre)

- [ ] Confirmar con lecturas fechadas el estado de Lovable Cloud: ledger aplicado, organizaciones, membresías, Storage y llaves fiscales. Ver `docs/migrations.md` y `docs/multiempresa/onboarding.md`.
- [ ] Repetir el ensayo A/B (suite manual `multiempresa`) sobre la versión que se pretenda liberar; el resultado de `c4a6b69` del 21 de septiembre no acredita commits posteriores.
- [ ] Validación funcional por organización con usuarios y permisos representativos, sin datos productivos como fixtures.
- [ ] Exigir los checks de CI como protección de `main` en GitHub.
- [ ] Gobierno del catálogo compartido: propietario, permisos de edición y política de retirada.
- La restauración aislada quedó excluida por decisión de producto (3 de octubre); ver `docs/platform-center.md`.

Criterio: no declarar un entorno multiempresa listo sólo con código, un build o
un ensayo histórico. Incluir SHA probado, CI vigente, ledger de Lovable Cloud,
ensayo A/B y resultados de operación entre usuarios.
