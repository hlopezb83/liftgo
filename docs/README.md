# Documentación de LiftGo

Revisada el 30 de noviembre de 2026. Este índice lista las guías vigentes. Los
informes fechados de auditorías y validaciones pasadas se retiraron del
repositorio en esa fecha; siguen disponibles en el historial de Git.

## Fuentes de verdad

1. Código, pruebas, workflows y migraciones describen lo que el repositorio
   implementa. CI acredita únicamente el commit que ejecutó.
2. `public/changelog.json` es el historial funcional consumido por la app;
   `CHANGELOG.md` es su espejo legible para GitHub.
3. La base Lovable Cloud, Storage, secretos, usuarios, respaldos y despliegues
   son estado externo: Git no confirma su contenido.
4. Una guía describe el contrato vigente. Si registra una medición o revisión
   fechada, lo indica; esa parte no se actualiza con el código.

## Para empezar

- [README](../README.md): requisitos, comandos y flujo de desarrollo.
- [Arquitectura](../architecture.md): módulos, capas, integraciones e invariantes.
- [Roadmap operativo](../roadmap.md): pendientes abiertos.
- [CI](./ci.md): CI automático (ocho shards de Vitest) y validaciones manuales.
- [Guardrails de arquitectura](./architecture-guardrails.md): reglas de
  `scripts/arch-check.sh` y ESLint.
- [Guía de textos](./copy-guide.md): vocabulario, estados y mensajes.
- [Identidad de versión](./release-identity.md) y [Sentry](./sentry.md).

## Base de datos y migraciones

- [Política de migraciones](./migrations.md): historial legado, Drizzle y
  verificación en Lovable Cloud.
- [Contrato del carril de migraciones](./migration-release-contract.md) y
  [baseline del linter](./migration-lint-baseline.md).
- [Revisiones de fuentes de CI](./qa/): una nota por cada migración que cambia
  la huella revisada del guard (`scripts/ci_database.py`), de la 0142 a la 0151.
- [Recibo 0123](./audits/2026-11-04/release-0123/README.md): lo usa
  `scripts/tests/run_control0123_receipt.py`.
- [Pruebas SQL de RLS](../supabase/tests/rls/README.md) y
  [SQL efectivo del estado de resultados](./income-statement-effective-sql.md).

## Facturación y fiscal

- [Inventario de Edge Functions](./functions-inventory.md): código bajo
  `supabase/functions/`; no acredita qué funciones están desplegadas.
- [Propiedad de la cola CFDI](./cfdi-queue-ownership.md),
  [recuperación fiscal de plataforma](./platform-fiscal-recovery.md) y
  [diagnósticos de funciones](./edge-diagnostics.md).
- [Guardado atómico de fuentes de factura](./invoice-source-transaction.md) y
  [traslape de periodos no recurrentes](./nonrecurring-invoice-period-overlap.md).
- [Seguimiento de cargos de cotización](./quote-charge-tracking.md) y
  [conciliación de cargos históricos](./quote-charge-legacy-reconciliation.md).
- [Vista previa de facturación recurrente](./recurring-modal-review.md).
- [XML de REP de proveedor](./security/supplier-rep-xml.md).
- Los paquetes de revisión de Facturapi 6 viven en `qa/` y se retiran en la
  Fase 5 del roadmap.

## Producto y pantallas

- [Paginación incremental](./paginacion-incremental.md).
- [Búsqueda global de cotizaciones](./quality/global-quote-search.md).
- [Selector de pólizas de mantenimiento](./testing/maintenance-policy-selector.md).
- [Exportación para el contador](./reports/accountant-export.md).
- [Recorrido guiado](./design/mej003-guided-demo.md) y
  [saldo a favor](./design/mej008-credit-balance.md).

## Multiempresa y ecosistema LiftGo

- [Centro de Plataforma](./platform-center.md): acceso global, fichas,
  checklist, bitácora y separación de caché.
- [Estado multiempresa](./multiempresa/onboarding.md): evidencia del código y
  límites de certeza externos.
- [Gates para varias organizaciones](./multiempresa/gates-segunda-organizacion.md):
  pruebas aisladas A/B y restauración.
- [Diseño de unicidad por empresa](./multiempresa/tramo-8-plan-migraciones-unicidad.md):
  antecedente histórico citado por la migración 0029.
- [Plan del ecosistema compartido](./shared-ecosystem/implementation-plan.md):
  estado al 29 de septiembre de 2026 y propuestas futuras.

## Pruebas

- [Inventario de suites de prueba](./testing-inventory.md): cobertura automática,
  nocturna/manual y suites opt-in o E2E.
- [E2E de Playwright](../tests/e2e/README.md): comandos, variables y guardas
  para evitar producción.
- Cada carpeta de `tests/` y `scripts/tests/` tiene su propia guía.
