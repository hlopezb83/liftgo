# Arquitectura y Componentes de LiftGo ERP

Documentación técnica integral de la arquitectura, componentes de interfaz, módulos de negocio, base de datos, funciones serverless e integraciones de **LiftGo ERP**, plataforma SaaS multiempresa para la gestión de renta, venta, mantenimiento, logística y facturación fiscal (CFDI 4.0) de montacargas y maquinaria.

---

## 1. Resumen Ejecutivo y Stack Tecnológico

LiftGo ERP es una aplicación web full-stack con renderizado en el servidor (SSR) desplegada en el borde sobre **Cloudflare Workers** y respaldada por **Supabase / Lovable Cloud** (PostgreSQL, Auth, Storage y Edge Functions en Deno). El sistema opera bajo un modelo **multiempresa (multi-tenant) fail-closed**: cada empresa (`organization_id`) mantiene aislamiento estricto de datos, folios, secretos fiscales y caché del navegador, mientras un **Centro de Plataforma** (`/platform`) permite a operadores globales gobernar el ciclo de vida de los tenants y un **Portal de Clientes** (`/portal`) ofrece autoservicio aislado para clientes finales.

### Stack Tecnológico Principal

| Capa | Tecnología / Paquete | Versión / Rol en LiftGo |
| :--- | :--- | :--- |
| **UI y Lenguaje** | React, TypeScript | React `19.3.1`, TypeScript `6.0.3` |
| **Bundler y SSR** | Vite, Nitro, TanStack Start | Vite `8.4.6` (`@lovable.dev/vite-tanstack-config`), Nitro (`cloudflare-module`), `@tanstack/react-start` |
| **Enrutamiento** | TanStack Router | `@tanstack/react-router` (file-based routing en `src/routes/`, árbol en `src/routeTree.gen.ts`) |
| **Estado Remoto y Tablas** | TanStack Query v5, Table v9, Virtual | `@tanstack/react-query` (persistencia aislada en `localStorage`), `@tanstack/react-table`, `@tanstack/react-virtual` |
| **Estilos y UI** | Tailwind CSS v4, Radix UI, Lucide | `@tailwindcss/vite` (tokens en `src/styles.css`), `shadcn/ui` (`src/components/ui/`), `sonner`, `next-themes` |
| **Formularios y Validación** | React Hook Form, Zod v4 | `react-hook-form`, `@hookform/resolvers`, `zod` (`src/lib/forms/zodConfig.ts`) |
| **Documentos PDF** | `@react-pdf/renderer` | Generación declarativa en `src/lib/pdf/` (code-splitting para `pdf-fonts`, `pdfkit`, `pdf-renderer`) |
| **Backend y Migraciones** | Supabase, Drizzle ORM/Kit | `@supabase/supabase-js` `2.121.0`, Edge Functions (Deno `2.9.10`), `drizzle/migrations/` (`0000`–`0154`) |
| **Facturación Fiscal** | Facturapi | `npm:facturapi@6.1.0` en Edge Functions; alias `facturapi6-preview` (`npm:facturapi@6.0.0`) para preflight |
| **Observabilidad** | Sentry | `@sentry/react` (`11.30.0`), `@sentry/cloudflare` (`11.30.0`), `@sentry/deno` (`11.30.0`), `@sentry/bundler-plugins/vite` |
| **Runtime y Calidad** | Node.js, Bun, Vitest, Playwright | Node `26.15.1`, Bun `1.5.0`, Vitest 5 (`happy-dom`), ESLint 10, Knip, `scripts/arch-check.sh` |

---

## 2. Arquitectura General

### Flujo de Peticiones, Entrypoints y Middlewares

1. **Cloudflare Worker (`src/server.ts`)**: Entrypoint principal del servidor. Intercepta el túnel de telemetría `SENTRY_TUNNEL_PATH` (`handleSentryTunnel`), envuelve `@tanstack/react-start/server-entry` con `withServerSentry` y `runWithRequestErrorCapture`, y normaliza errores 500 catastróficos (incluidos `HTTPError` de h3) a una página HTML segura mediante `renderErrorPage()` (`src/lib/observability/error-page.ts`).
2. **Middlewares de TanStack Start (`src/start.ts`)**:
   - `requestMiddleware`: `[errorMiddleware, csrfMiddleware]` (protección CSRF para `serverFn`).
   - `functionMiddleware`: `[attachSupabaseAuth, functionErrorMiddleware]` (`src/lib/auth/authAttacher.ts` adjunta `Authorization: Bearer <token>` de la sesión a toda server function).
3. **Router y Shell HTML (`src/router.tsx`, `src/routes/__root.tsx`)**: `getRouter()` crea un `QueryClient` por petición/sesión (`createAppQueryClient`), habilita `scrollRestoration` y serialización de búsqueda. `__root.tsx` invoca `installIntlLocaleShim()` (`@/lib/format/installIntlLocaleShim`, para `react-day-picker` v10) e `installStaleChunkRecovery()` (`@/lib/observability/installStaleChunkRecovery`), y define el shell HTML (`lang="es-MX"`), `ErrorBoundary`, `AppProviders` y `SentryNavigationSync`.
4. **Identidad de Build (`vite.config.ts`, `wrangler.jsonc`)**: `releaseIdentityPlugin` ejecuta `prepareBuildIdentity` (`scripts/gen-version.mjs`) en el hook `config()` para inyectar `VITE_APP_VERSION` y `VITE_APP_SOURCE_ID`. `wrangler.jsonc` fija `keep_names: false` para no romper el script inline de `next-themes` con `__name`.

```mermaid
flowchart TD
    Browser["Navegador (React 19 + TanStack Router/Query)"] -->|"HTTPS / RPC / ServerFn"| CFWorker["Cloudflare Worker (src/server.ts)"]
    CFWorker -->|"SENTRY_TUNNEL_PATH"| SentryTunnel["handleSentryTunnel -> Sentry"]
    CFWorker -->|"SSR y Server Functions"| StartMW["TanStack Start (src/start.ts): CSRF + attachSupabaseAuth"]
    StartMW -->|"getOrganizationContext / Server Guards"| SupabaseAuth["Supabase Auth (getClaims / JWT)"]
    StartMW -->|"Consultas y RPCs"| Postgres["Supabase Postgres (RLS Multi-Tenant + 335 RPCs)"]
    Browser -->|"Datos en vivo / Storage"| Postgres
    Browser -->|"Operaciones Privilegiadas / CFDI / IA"| EdgeFn["Supabase Edge Functions (Deno 2.9.10)"]
    EdgeFn -->|"Timbrado / Cancelación / Webhooks"| Facturapi["Facturapi 6.1.0 -> SAT"]
    EdgeFn -->|"Extracción CSF / Manual / Feedback"| LovableAI["Lovable AI Gateway"]
    Postgres -->|"Crons (pg_cron / secret)"| EdgeFn
```

### Estructura de Enrutamiento (`src/routes/`)

El árbol de rutas generado en `src/routeTree.gen.ts` se divide en cuatro superficies:

| Superficie | Archivos en `src/routes/` | Guard / Layout | Propósito |
| :--- | :--- | :--- | :--- |
| **Pública / QA** | `auth.tsx`, `portal.login.tsx`, `platform_.login.tsx`, `qa.facturapi6-preflight.tsx` | Sin sesión requerida (QA restringida a dev/preview) | Acceso interno, acceso portal, acceso plataforma y preflight Facturapi 6 |
| **ERP Interno (`_main`)** | `_main.tsx` + `_main/*.tsx` | `AuthGuard` → `MainLayout` + `RoleGuard` por ruta | Módulos operativos, comerciales, financieros y administrativos; carga diferida (`lazy()` + `Suspense`) y catálogo en `src/lib/navigation/navigationCatalog.ts` |
| **Portal de Clientes (`_portal`)** | `_portal.tsx` + `_portal/portal.*.tsx` | `AuthGuard` → `CustomerPortalLayout` (lazy) | Autoservicio para clientes externos (`memberType === "portal"`) |
| **Plataforma (`platform`)** | `platform.tsx` + `platform.*.tsx` | `PlatformGuard` → `PlatformLayout` | Consola SaaS de operadores globales (`PlatformSessionProvider`) |

### Multi-tenancy, Aislamiento de Caché y RBAC

- **Contexto de Organización (`src/contexts/OrganizationContext.tsx`, `src/lib/organization/organizationContext.functions.ts`)**: `OrganizationProvider` invoca `getOrganizationContext` (`createServerFn` con `requireSupabaseAuth`), que resuelve `organization_memberships` mediante `resolveOrganizationContext`. El navegador **nunca** envía ni selecciona `organization_id`. Sus estados explícitos son: `signed-out`, `loading`, `error`, `no-membership` (`organization_inactive`, `ambiguous_membership`, `portal_account_*`) y `ready` (`organizationId`, `memberType: "internal" | "portal"`, `customerId`). `OrganizationGate` bloquea el renderizado hasta alcanzar `ready`.
- **Guards de Servidor (`src/lib/server/guards/organizationScope.server.ts`, `roleAuthorization.server.ts`)**: `requireInternalOrganization` y `assertTargetInOrganization` aplican aislamiento fail-closed (`403`/`404`/`503`). `requireRole` y `requireAdmin` verifican `is_active_user` y `has_role` vía RPC antes de instanciar `supabaseAdmin`.
- **Aislamiento de Caché (`src/layouts/WorkspaceProviders.tsx`, `src/lib/query/IdentityScopedPersistence.tsx`)**: En rutas `/platform/*`, se monta `PlatformSessionProvider` sin persistencia en disco. En ERP y Portal, `IdentityScopedPersistence` particiona el almacenamiento de TanStack Query bajo la clave `liftgo:rq-cache:v4:{scope}` (`usuario:organización:tipo`) y cancela/purga queries previas en el mismo commit al cambiar de identidad.
- **Roles y Permisos (`src/layouts/AuthGuard.tsx`, `src/layouts/RoleGuard.tsx`, `src/lib/domain/roles.ts`)**:
  - `AuthGuard` coordina el flujo de recuperación de contraseña (`useRecoveryStatus`), timeout de carga (`8s`), redirección de operadores a `/platform` y confinamiento estricto entre `memberType === "portal"` (`/portal/*`) e `"internal"` (fuera de `/portal/*`).
  - Roles (`app_role`): `admin`, `administrativo`, `auditor`, `ventas`, `dispatcher`, `mechanic`, `customer`.
  - `useRolePermissions` consulta `role_permissions` (`role × module × access_level: none | read | full`, `staleTime: 5 min`) usando `MODULES` y `ROUTE_TO_MODULE`. `hasFinancialAccess` excluye explícitamente a `dispatcher` de módulos financieros (`DISPATCHER_FINANCIAL_MODULES` y `/income-statement`). `RoleGuard` valida rol, acceso financiero y `minAccess`, mostrando `NoAccess` si se deniega.

---

## 3. Componentes Compartidos y Sistema de Diseño

### Layouts y Contextos (`src/layouts/`, `src/contexts/`)

- **`AppProviders` (`src/layouts/AppProviders.tsx`)**: Envoltorio raíz con `ThemeProvider` (`next-themes`), `QueryClientProvider`, `AuthProvider`, `AuthQueryCacheSync`, `TooltipProvider`, `Sonner`, `ErrorDetailsDialog` y `WorkspaceProviders` (carga diferida excepto en `/auth`).
- **`AuthContext` (`src/contexts/AuthContext.tsx`)**: Suscribe a `supabase.auth.onAuthStateChange` con fallback `getSession()`. Expone `signIn`, `signOut` (purga `localStorage` y `formDraftStorage` en `finally`), `resetPassword`, `updatePassword` e inicializa `startRecoveryCapture()`.
- **`MainLayout` / `CustomerPortalLayout` / `PlatformLayout`**: Shells de navegación propios de cada superficie; `MainLayout` monta el sidebar, `GlobalSearch` (`Ctrl+K`) y `FeedbackFab`.

### Librería de Componentes (`src/components/`)

| Carpeta | Propósito | Componentes / Utilidades Clave |
| :--- | :--- | :--- |
| **`ui/`** | Primitivas base `shadcn/ui` sobre Radix UI | `dialog`, `sheet`, `alert-dialog`, `dropdown-menu`, `select`, `command`, `tabs`, `table`, `toast/sonner`, `sidebar/`, `ErrorDetailsDialog`, `confirm-dialog`, `Untranslated` |
| **`layout/`** | Esqueletos estandarizados de páginas de lista, detalle y formulario | `ListPageLayout` (orquesta `PageHeader`, `FiltersToolbar`, `ListPageBody`, `DataTableV2`/`MobileCardList`, pull-to-refresh y `LoadMoreFooter`), `DetailPageHeader`, `FormPageHeader`, `PageContainer`, `PageTransition` |
| **`dataTable/v2/`** | Motor tabular de alto rendimiento sobre TanStack Table v9 | `DataTableV2`, `useLiftgoTable`, `DataTableHeaderV2`, `DataTableBodyV2`, `DataTablePaginationV2`, `DataTableRowAction`, `VirtualBody` (`@tanstack/react-virtual`), selección, ordenamiento controlado y cambio automático a `mobileCardRender` en `<1024px` |
| **`domain/`** | Componentes de presentación pura cross-feature (sin queries) | `DetailRow`, `KpiTile`, `NotesCard`, `ReadOnlyLineItemsTable`, `ReportChartCard`, `TotalsSummary`, `AdminCorrectionDialog` |
| **`feedback/`** | Estados de carga, error, confirmación y retroalimentación | `ConfirmProvider`/`useConfirm`, `EmptyState`, `EmptyRow`, `ErrorState`, `QueryErrorState`, `ErrorDiagnostic`, `ErrorReportActions`, `StatusBadge`, `TablePagination`, `TableSkeleton`, `ListTruncationNotice`, `BlockedActionButton`/`BlockedActionNotice`, `KeyboardShortcutsDialog`, `SwipeableCard` |
| **`forms/`** | Controles de captura, fechas y carga de archivos | `SearchBar`, `DatePickerField`, `DateRangePickerField`, `MaskedDateInput`, `CsfDropzone`, `DragDropImageUploader`, `FormDialog`, `FormSection`, `FormActions`, `FormErrorSummary`, `PasswordVisibilityToggle`, `InfoRow`, `RequiredMark`, `SectionHeading` |
| **`filters/`, `branding/`, `icons/`** | Filtros unificados, identidad visual e iconografía | `FiltersToolbar`, `AuthBrandPanel`, `BrandLockup`/`BrandMark`, `icons/index.ts` (re-export centralizado de `lucide-react` con alias semánticos) |

---

## 4. Módulos Comerciales, Operaciones y Flota

### Ciclo de Vida End-to-End de la Renta

```mermaid
flowchart LR
    CRM["CRM (src/features/crm): Kanban de Prospectos"] -->|"cerrado_ganado -> enlace cliente"| Customers["Clientes (src/features/customers): Datos Fiscales SAT"]
    Customers -->|"Cotización renta/venta"| Quotes["Cotizaciones (src/features/quotes): convert_quote_with_customer_scoped"]
    Quotes -->|"Crea reserva confirmed"| Bookings["Reservas (src/features/bookings): Plazos y Extensiones"]
    Quotes -->|"Formaliza arrendamiento"| Contracts["Contratos (src/features/contracts): Firmas y Depósito"]
    Bookings <-->|"Valida traslapes y buffer"| Availability["Disponibilidad y Calendario (availability / calendar): Gantt"]
    Bookings -->|"bookingNextStep"| Deliveries["Entregas (src/features/deliveries): Firma y Horómetro -> rented"]
    Deliveries -->|"Entrega completada"| Returns["Devoluciones (src/features/returns): complete_return_inspection -> completed"]
    Returns -->|"Si hay daño -> maintenance"| Damage["Daños (src/features/damage): Evidencia y Cobro / OT"]
    Damage -->|"start_repair_work_order"| Maintenance["Mantenimiento (src/features/maintenance): Kanban OT + Mano de Obra"]
    Inventory["Inventario Refacciones (src/features/inventory): Descuento stock"] -->|"Consume refacciones"| Maintenance
    Maintenance -->|"Cierre OT -> available"| Fleet["Flota (src/features/fleet): Catálogo y Tarifas"]
    Fleet -->|"Unidades disponibles"| Availability
```

### 4.1 Comercial y Pre-renta

- **CRM (`src/features/crm`)**
  - **Para qué sirve**: Gestiona el embudo comercial de prospectos y oportunidades mediante un tablero Kanban activo y un historial de cierres ganados o perdidos.
  - **Cómo funciona**: `CRMPage.tsx` implementa drag-and-drop con `@dnd-kit/core` (`CRMKanbanGrid.tsx`, `KanbanColumn.tsx`, `ProspectCard.tsx`, `ProspectDetailSheet.tsx`), mientras `CRMClosedPage.tsx` muestra el histórico (`ClosedTable.tsx`). Las etapas activas (`nuevo_prospecto` → `contactado` → `cotizacion_enviada` → `negociacion`) se reordenan de forma optimista con `applyStageMove` y la RPC transaccional `reorder_prospect_stage` (alta con `next_stage_order` y reintento ante `23505`). `prospectCloseRules.ts` exige etapa `negociacion`, rol `admin`/`administrativo` (`useProspectGuard`) y `final_amount > 0` para marcar `cerrado_ganado`. Vincula cotizaciones (`ProspectQuoteSelector.tsx`) y convierte prospectos en clientes (`useCreateCustomerWithProspectLink`).

- **Clientes (`src/features/customers`)**
  - **Para qué sirve**: Administra el catálogo maestro de clientes, su relación por empresa (`organization_customers`), datos fiscales CFDI, acceso al portal y resumen financiero/rentabilidad.
  - **Cómo funciona**: `CustomersPage.tsx`, `CustomerDetailPage.tsx` (tarjetas de contacto, resumen financiero, rentabilidad, historial de reservas/facturas e invitación al portal) y `CustomersSatValidationPage.tsx`. `customerFormSchema.ts` valida CP de 5 dígitos, RFC, `regimenFiscalMatchesRfc` y `tax_rate` (0–100%). Las mutaciones en `customerMutations.ts` aplican bloqueo optimista (`expectedUpdatedAt`), compensación `soft_delete_customer` si falla el enlace con CRM, validación masiva contra SAT/PAC sin consumir timbre (`validate-customers-tax-info`) e invitaciones vía server function (`inviteCustomerFn`).

- **Cotizaciones (`src/features/quotes`)**
  - **Para qué sirve**: Emite cotizaciones de renta o venta de montacargas (con logística, seguro, moneda MXN/USD y tipo de cambio) y las convierte en reservas o facturas de venta.
  - **Cómo funciona**: `QuotesPage.tsx`, `QuoteForm.tsx` (`RentalLineItems.tsx`, `SaleLineItems.tsx`, `LogisticsCard.tsx`, `CostSummaryCard.tsx`) y `QuoteDetail.tsx` (`ConvertQuoteDialog.tsx`, `EquipmentAssignmentDialog.tsx`, `QuotePDFButton.tsx`). Estados: `draft` → `sent` → `accepted` → `converted` (o `rejected`/`expired`/`cancelled`). `equipmentAssignmentAvailability.ts` bloquea unidades en `maintenance`, `retired`, `sold` u `out_of_service`. Al convertir una cotización de renta, la RPC atómica `convert_quote_with_customer_scoped` asigna equipos disponibles y crea reservas (`bookings`), permitiendo reasignar cliente "Público en General" y activar `recurring_billing`.

- **Contratos (`src/features/contracts`)**
  - **Para qué sirve**: Formaliza legalmente los arrendamientos con cláusulas, condiciones, depósito en garantía, firma digital, PDF legal y verificación de ingresos.
  - **Cómo funciona**: `ContractsPage.tsx`, `ContractForm.tsx` y `ContractDetail.tsx` (`SignaturePad.tsx`, `ContractDepositCard.tsx`, `ContractPDFButton.tsx`, `RentalFinancialSummary.tsx`). Estados: `draft` → `sent` → `signed` (o `cancelled`/`completed`). Un contrato `signed` o `completed` queda bloqueado contra edición (`contract_signed_locked`); pasar a `signed` exige `signed_by`. El depósito en garantía (`held | applied | returned`) se gestiona con la RPC `set_contract_deposit_status_checked` (control de conflicto `40001`). Consume plantillas de `operations` y verifica ingresos contra `invoices` (`useContractRevenueVerification`).

### 4.2 Reservas, Disponibilidad y Calendario

- **Reservas (`src/features/bookings`)**
  - **Para qué sirve**: Controla el ciclo operativo de rentas confirmadas, extensiones de plazo, transportes, horómetro y elegibilidad de facturación recurrente.
  - **Cómo funciona**: `BookingsPage.tsx`, `BookingForm.tsx` y `BookingDetail.tsx` (`BookingNextStepCard.tsx`, `BookingTransportsCard.tsx`, `BookingExtensionsCard.tsx`, `BookingBillingCard.tsx`, `ExtensionReleaseAction.tsx`). Usa RPCs `create_booking`, `delete_booking`, `cancel_booking` y bloqueo optimista `expectedVersion` en actualizaciones. Las reservas `confirmed` solo pasan a `completed` mediante una inspección de retorno en `returns` (y `returnActionAvailability.ts` exige una entrega `delivery` completada). `allowsRecurringBilling` habilita recurrencia solo si `start + 1 mes <= end + 1 día`.

- **Disponibilidad (`src/features/availability`)**
  - **Para qué sirve**: Calcula el estado efectivo de ocupación de la flota en la fecha de negocio (`America/Monterrey`).
  - **Cómo funciona**: `useServerTodayMty.ts` y `fleetAvailability.ts` (`computeFleetAvailability`, `deriveForkliftDisplayStatus`). Si una unidad figura como `available` en BD pero tiene una reserva `confirmed` vigente hoy (`start_date <= todayYmd && end_date >= todayYmd`), se proyecta como `rented`. Los estados `maintenance`, `retired` y `sold` siempre prevalecen sobre las reservas.

- **Calendario (`src/features/calendar`)**
  - **Para qué sirve**: Visualiza en diagrama Gantt (semanal/mensual) la ocupación de equipos, alertas de rentas próximas a vencer y bloqueos por mantenimiento.
  - **Cómo funciona**: `CalendarPage.tsx` (`GanttChart.tsx`, `GanttRow.tsx`, `EquipmentListView.tsx`, `EndingSoonAlert`). `useGanttSegments.ts` calcula barras de reservas (`confirmed | completed | cancelled`) y franjas de mantenimiento con holgura `maintenanceBufferDays` consultando `get_calendar_maintenance_windows`.

### 4.3 Flota, Inventario y Configuración Operativa

- **Flota (`src/features/fleet`)**
  - **Para qué sirve**: Inventario maestro de montacargas con fichas técnicas, tarifas (diaria/semanal/mensual), seguros, documentos adjuntos, bitácora de estados y consulta de disponibilidad.
  - **Cómo funciona**: `FleetPage.tsx` (`EquipmentAvailabilityLookup.tsx`), `ForkliftDetail.tsx` y `ForkliftForm.tsx`. `useForkliftMutations.ts` registra unidad + `status_logs`, aplica bloqueo optimista `expectedUpdatedAt` y cambia estados vía `change_forklift_status` (validando rentas activas y exigiendo motivo para `maintenance`/`sold`/`retired`). `useAvailableForklifts.ts` (`get_available_forklifts`) y `explainUnavailableUnit` desglosan motivos de bloqueo. `forkliftFormSchema.ts` valida año (`1980` a `CURRENT_YEAR + 1`), seguro (`2000–2100`), capacidad (`<= 100,000 kg`) y altura (`<= 20 m`).

- **Inventario de Refacciones (`src/features/inventory`)**
  - **Para qué sirve**: Controla existencias, costos unitarios, mínimos de stock, ubicación en almacén y consumo de refacciones en órdenes de mantenimiento.
  - **Cómo funciona**: `InventoryPage.tsx` (`PartFormDialog.tsx`, `ActivatePartDialog.tsx`, `AdjustPartStockDialog.tsx`, `PartDetailSheet.tsx`). Las mutaciones usan las RPCs `activate_parts_catalog`, `update_part_inventory_metadata`, `adjust_part_stock` (con `expectedQuantity` para concurrencia) y `useAddMaintenancePart` (`maintenancePartRpc.ts`) para descontar existencias directamente desde `maintenance`.

- **Operaciones (`src/features/operations`)**
  - **Para qué sirve**: Centro de configuración operativa y catálogos base de la empresa.
  - **Cómo funciona**: `OperationsSetupPage.tsx` organiza 7 pestañas: `EquipmentModelsTab` (modelos y tarifas base), `DriversTab` (operadores), `MechanicsTab` (mecánicos), `MaintenancePoliciesTab` + `MaintenanceBufferCard` (pólizas recurrentes y días de margen `0–30` en `company_settings`), `ContractTemplateTab` (checklists, cláusulas y overrides legales), `FiscalDataTab` y `CxpApprovalTab`.

### 4.4 Logística, Devoluciones, Daños y Mantenimiento

- **Entregas y Recolecciones (`src/features/deliveries`)**
  - **Para qué sirve**: Programa y ejecuta en tránsito entregas (`delivery`) y recolecciones (`pickup`) con firma digital, horómetro y control de atrasos.
  - **Cómo funciona**: `DeliveriesPage.tsx`, `DeliveryDetail.tsx` (`DeliverySignatureDialog.tsx`, `PostDeliveryPickupDialog.tsx`, `DeliveryAdminCorrections.tsx`) y `OverdueDeliveriesPage.tsx`. `useDeliveryCompletion.ts` calcula el piso monótono `minHours` antes de completar; el servidor sella `completed_at`. Al completar una entrega, sugiere programar la recolección (`PostDeliveryPickupDialog`). `deliveryOverdue.ts` calcula atrasos en `America/Monterrey` excluyendo registros conciliados históricamente.

- **Devoluciones (`src/features/returns`)**
  - **Para qué sirve**: Realiza la inspección física de recepción al finalizar o anticipar una renta, cerrando la reserva y registrando uso, combustible y daños.
  - **Cómo funciona**: `ReturnInspectionPage.tsx`, `ReturnInspectionDetail.tsx` y `PendingReturnsPage.tsx`. `useReturnInspectionDialog.ts` ejecuta la RPC `complete_return_inspection`, validando `forklift_id`, fecha mínima (`earliestReturnDate(booking)`) e identidad del inspector (`inspectorIdentity.ts`). Si la condición es `minor_damage`, `major_damage` o `needs_repair`, exige notas y costo de daño, envía el equipo a `maintenance` y crea el registro en `damage_records`.

- **Daños (`src/features/damage`)**
  - **Para qué sirve**: Da seguimiento a daños detectados en devoluciones o reportados manualmente, gestionando evidencia fotográfica, órdenes de reparación y cobro al cliente.
  - **Cómo funciona**: `DamageTrackingPage.tsx` (`DamageDetailSheet.tsx`, `ReportDamageDialog.tsx`, `DamageEvidenceSection.tsx`, `ImageGalleryLightbox.tsx`). Usa `save_manual_damage_report`, `soft_delete_damage_record` (exige `invoice_id` o estado `repaired`), `restore_damage_record` y `start_repair_work_order` (con fallback compensado a `maintenance_logs`). Flujo: `reported` → `in_repair` → `repaired` (o reparación directa), con botón para iniciar facturación al cliente.

- **Mantenimiento (`src/features/maintenance`)**
  - **Para qué sirve**: Administra órdenes de trabajo (OT) preventivas y correctivas en vista tabla y Kanban, mano de obra, refacciones, pólizas recurrentes y reapertura auditada.
  - **Cómo funciona**: `MaintenancePage.tsx` (`MaintenanceKanban.tsx`, `MaintenanceDetailSheet.tsx`, `MaintenancePartsSection.tsx`, `MaintenanceLaborSection.tsx`, `CloseWorkOrderDialog.tsx`, `ReopenWorkOrderDialog.tsx`). Arrastrar una OT a `completed` abre `CloseWorkOrderDialog` para confirmar costos y verificar daños abiertos (`useOpenDamageForLog`). La reapertura solo procede mediante la RPC `reopen_work_order` (exigida por el trigger `guard_maintenance_reopen`). Las pólizas recurrentes se generan vía Edge Function `generate-recurring-maintenance`.

---

## 5. Módulos Financieros y Fiscales CFDI

### Flujo de Facturación, Cancelación CFDI y Conciliación

```mermaid
flowchart TD
    Origin["Origen: Manual / Cotización / Extensión / Daño / Recurrente"] -->|"save_invoice_with_sources o save_invoice_with_bookings"| Draft["Factura Borrador (invoices + invoice_bookings)"]
    Draft -->|"cfdiPrechecks + stamp-cfdi"| Facturapi["Facturapi 6.1.0 -> Timbrado SAT (UUID)"]
    Facturapi -->|"Timeout / Incertidumbre"| RetryQ["cfdi_retry_queue (process-cfdi-retry-queue + reconcile-stamping-invoices)"]
    Facturapi -->|"Webhook firmado"| Webhook["facturapi-webhook (idempotente en webhook_events)"]
    Facturapi -->|"Timbrada (UUID)"| ActiveInv["Factura Vigente"]
    ActiveInv -->|"Pago cliente / Portal paymentIntent"| REP["Complemento de Pago REP (stamp-payment-complement)"]
    ActiveInv -->|"Devolución / Descuento"| NC["Nota de Crédito Egreso (stamp-credit-note)"]
    ActiveInv -->|"cancel-cfdi (+ set_extension_rebill_authorization si extensión)"| Cancel["Cancelación SAT"]
    Cancel -->|"PAC_UNCERTAIN / En proceso"| PendingCancel["Cancelación Pendiente (refresh-cancellation-status)"]
    Cancel -->|"Cancelación definitiva + trigger"| ReleaseExt["Liberación de extensión para refacturar"]
    REP -->|"Movimientos"| BankRec["Conciliación Bancaria (matchingScore: 60/25/15 pts)"]
    ActiveInv -->|"Saldos MXN"| CashFlow["Flujo de Caja (8 semanas) y Reportes / Edo. Resultados"]
```

### 5.1 Facturación, CFDI 4.0, Notas de Crédito y REP (`src/features/invoices`)

- **Para qué sirve**: Gestiona el ciclo completo de ingresos y facturación fiscal mexicana (CFDI 4.0 vía Facturapi): facturas manuales o vinculadas (cotización, extensión, daños), facturación recurrente de rentas, timbrado y cancelación ante el SAT, notas de crédito, complementos de pago (REP), reportes de pago del portal y conciliación de folios vs. UUID.
- **Cómo funciona**:
  - **Vistas**: `InvoicesPage.tsx` (paginación infinita), `InvoiceDetail.tsx` (pagos, NCs, saldo y acciones CFDI), `InvoiceForm.tsx` (protección contra cambios sin guardar) e `InvoicesReconciliation.tsx` (cruce folio LiftGo / Facturapi ID / UUID SAT y detección de huecos).
  - **Guardas atómicas de guardado (`invoiceSaveContract.ts`)**: Enruta a `save_invoice_with_sources` si hay `extensionId` o `acceptQuoteId` (atomizando factura, pivotes, aceptación y claim `pending_invoice_id`), o a `save_invoice_with_bookings` en flujos ordinarios/daños; `readSavedInvoice` falla cerrado sin reintentar ante respuestas ambiguas. `sync_invoice_bookings` (migración `0109`) rechaza traslapes inclusivos de fechas con código `23505`. Para cargos de cotización, `useQuoteChargeAvailability` consulta `get_quote_charge_availability` y `useQuoteChargeLegacyReview` reconcilia historial previo a `0107` sin mutar XML.
  - **Facturación recurrente**: `useRecurringInvoiceWorkflow.ts` invoca `generate-recurring-invoices` (`preview: true` para dry-run, `preview: false` para crear borradores), restando cobertura real (borradores, timbradas, cancelación pendiente), exigiendo selección consecutiva en `includeFuturePeriods` con `previewFingerprint` y bloqueando tarifas desactualizadas salvo `allowStaleRate`.
  - **Timbrado, Cancelación, NCs y REP**: Pre-validación en `cfdiPrechecks.ts` (incluyendo Información Global para `XAXX010101000`). Timbrado vía `stamp-cfdi` y recuperación con `useRecoverPendingCfdiXml.ts`; la cola de reintentos `process-cfdi-retry-queue` usa tokens optimistas `updated_at` y timeout de 15s. En cancelaciones de extensiones (`useCancelCfdi.ts`), registra autorización vía `set_extension_rebill_authorization`; ante `PAC_UNCERTAIN` mantiene pendiente la cancelación y la autorización. Notas de crédito (`useCreditNoteMutations.ts`) y REPs (`usePaymentComplement.ts`) bloquean reintentos locales si falla la lectura post-error para evitar doble emisión. Los pagos reportados en el portal se aprueban/rechazan atómicamente con `approve_payment_intent` / `reject_payment_intent`.

### 5.2 Cuentas por Pagar (`src/features/accounts-payable`) y Proveedores (`src/features/suppliers`)

- **Cuentas por Pagar (`src/features/accounts-payable`)**
  - **Para qué sirve**: Administra facturas de proveedores (CxP), importación y validación de CFDI XML recibidos, flujo de aprobación con segregación de funciones, lotes de pago, abonos, REPs de proveedores y antigüedad de saldos.
  - **Cómo funciona**: `CuentasPorPagarPage.tsx` (tabla paginada en servidor, filtros y KPIs) y `AgingReportPage.tsx` (buckets: Corriente, 1–30, 31–60, 61–90, +90, Sin vencimiento). `useImportSupplierBillCfdi.ts` parsea XML (`parseCfdiXml`), valida totales, detecta UUID duplicado y empata proveedor por RFC. Usa RPCs `approve_supplier_bill`, `reject_supplier_bill`, `request_bill_reapproval`, `register_supplier_payment`, `create_supplier_payment_batch` y `release_stale_payment_locks` (locks `> 24h`). Los REPs recibidos se validan con `validateSupplierRepFn` (`supplierRep.functions.ts`).

- **Proveedores (`src/features/suppliers`)**
  - **Para qué sirve**: Centraliza el padrón de proveedores, datos fiscales (con extracción de Constancia de Situación Fiscal vía `applySupplierCsfPatch.ts`), cuentas bancarias (`CLABE_REGEX`, `isValidClabe`, `maskClabe`), contactos y trazabilidad de gastos/mantenimientos.
  - **Cómo funciona**: `SuppliersPage.tsx` (listado incremental y exportación CSV) y `SupplierDetailPage.tsx` (detalle con conversión a MXN vía `toMxn`/`isFxMissing`, facturas y mantenimientos vinculados).

### 5.3 Conciliación Bancaria, Flujo de Caja y Reportes

- **Conciliación Bancaria (`src/features/bank-reconciliation`)**
  - **Para qué sirve**: Gestiona cuentas bancarias, importación de estados de cuenta (CSV/XML), emparejamiento automático/manual contra pagos del ERP e historial de importaciones.
  - **Cómo funciona**: `BankReconciliationPage.tsx`, `BankAccountsPage.tsx` y `BankStatementImportsHistoryPage.tsx`. `useStatementUpload.ts` ejecuta un ciclo cancelable (`useAnalysisRun`) para parsear CSV/XML con mapeo persistido (`mappingStorage.ts`) y límites de tamaño (`limits.ts`). `matchingScore.ts` (`computeMatchScore`) replica la puntuación del servidor: monto exacto convertido a moneda de la cuenta (tolerancia `0.01`, sin asumir TC 1:1) = `60 pts`, cercanía de fecha (`<= 3 días`) = hasta `25 pts`, referencia parcial = `15 pts`.

- **Flujo de Caja (`src/features/cash-flow`)**
  - **Para qué sirve**: Proyecta entradas y salidas semanales de efectivo en MXN en un horizonte configurable (por defecto 8 semanas) con saldo inicial y colchón de seguridad (`safetyBuffer`).
  - **Cómo funciona**: `CashFlowPage.tsx` consulta en paralelo `v_invoices_with_balance` (`balance_mxn`), `supplier_bills` aprobadas/no requeridas y la RPC `get_cash_flow_recurring_bookings`. `cashFlowTransformers.ts` excluye documentos sin `due_date`, sin TC válido (`isFxMissing`) o saldos `< 0.005 MXN`, y omite rentas recurrentes cuya cobertura facturada no pudo verificarse (`ExcludedNotice`).

- **Reportes y Estado de Resultados (`src/features/reports`)**
  - **Para qué sirve**: Agrupa reportes operativos y financieros (utilización, ingresos, costos de mantenimiento, rentabilidad por modelo, antigüedad de cartera), Estado de Resultados (devengado/flujo) y exportación contable integral.
  - **Cómo funciona**: `ReportsPage.tsx` sincroniza reporte y fechas con `useSearchParams`, restringe reportes financieros vía `useHasFinancialAccess` (sin acceso financiero solo muestra `utilization` y `utilization-model`) y carga cada vista con `React.lazy`. `IncomeStatementPage.tsx` alterna `accrual` vs. `cash` consumiendo `get_income_statement(date,date,text)` y `get_income_statement_documents(...)` (paginación de 25 documentos, verificadas en CI por `scripts/ci-drizzle-function-report.mjs`). `useAccountantExport.ts` genera libros XLSX en Web Worker (`workbook.worker.ts`) y empaqueta XML/PDF (`buildPackage.ts`).

---

## 6. Plataforma (`/platform`), Portal de Clientes (`/portal`), Administración y Soporte

- **Centro de Plataforma (`src/features/platform`)**
  - **Para qué sirve**: Consola SaaS para operadores globales de LiftGo: gestión y gobernanza de empresas, onboarding, operadores, catálogos globales de equipos/refacciones e importación, plantillas legales, trabajos fiscales, monitoreo Facturapi, auditoría global, soporte y seguridad de sesión.
  - **Cómo funciona**: Rutas `/platform/login` (pública) y `/platform/*` bajo `PlatformGuard` + `PlatformLayout` (`PlatformSessionProvider` en memoria, sin contexto de empresa). El acceso granular se rige por `PlatformCapability` (`canAccessPlatformRoute` / `usePlatformCapabilities`) y toda mutación privilegiada corre en server functions (`lib/platform*.functions.ts`) + módulos `server/platform*.server.ts`.

- **Portal de Clientes (`src/features/portal`)**
  - **Para qué sirve**: Portal autoservicio aislado para clientes externos: resumen, rentas activas, cotizaciones, facturas, descarga de CFDI (XML/PDF), estado de cuenta, contratos y reporte de transferencias.
  - **Cómo funciona**: Rutas `/portal/login` y `/portal/*` bajo `AuthGuard` + `CustomerPortalLayout`. Identifica al cliente mediante `useVerifiedPortalCustomerId()`, mantiene query keys aisladas del backoffice, permite aceptar/rechazar cotizaciones vía RPC y reportar transferencias (`ReportTransferDialog`) creando `paymentIntents` sin confirmar pago automáticamente.

- **Autenticación (`src/features/auth`)**
  - **Para qué sirve**: Login interno (`/auth`), recuperación de contraseña y manejo seguro de enlaces de recuperación/invitación.
  - **Cómo funciona**: `AuthPage.tsx` + `AuthForm.tsx` + máquina de estados de recuperación (`recoveryCapture.ts`, `recoverySession.ts`, `recoveryPersistence.ts`, `useRecoveryStatus` con `useSyncExternalStore`) coordinada con `AuthGuard` para no desmontar el formulario de nueva contraseña y validar coincidencia de `user.id`.

- **Usuarios y Permisos (`src/features/users`)**
  - **Para qué sirve**: Administración de usuarios internos (invitar, editar, cambiar rol, activar/desactivar, restablecer contraseña, eliminar) y matriz de permisos por rol.
  - **Cómo funciona**: `UserManagementPage.tsx` (`/users`) y `RolePermissionsPage.tsx` (`/users/permissions`). Las mutaciones privilegiadas corren en `src/features/users/lib/userAdmin.functions.ts` (`inviteUserFn`, etc.) protegidas por `requireAdmin`, `requireInternalOrganization`, `enforceRateLimit` y guardas contra desactivar/eliminar al último admin activo.

- **Configuración de Empresa (`src/features/company-settings`)**
  - **Para qué sirve**: Gestiona datos fiscales (`company_settings`), secretos/ambiente Facturapi (`billing_secrets`), umbral de aprobación CxP, buffer de mantenimiento y branding público.
  - **Cómo funciona**: `/settings/company` redirige a `/settings/operations`, donde operan `CompanyFiscalForm`, `PacConfigForm` y `FacturapiWebhookSettings` mediante `useCompanySettings`, `useUpsertCompanySettings` (invalida `COMPANY_SETTINGS_INVALIDATION_KEYS`), `useBillingSecrets`, `usePublicBranding`, `useCxpApprovalThreshold` y `useMaintenanceBuffer`.

- **Auditoría y Actividad (`src/features/audit`)**
  - **Para qué sirve**: Bitácora inmutable de auditoría (`/audit`) y tablero de actividad del equipo en tiempo real (`/activity`).
  - **Cómo funciona**: `AuditTrailPage.tsx` usa `useAuditLogs` (filtros por tabla y origen `default | user | system | e2e | any` para ocultar ruido de pruebas), `DataTableV2`, `AuditLogDetailDialog` (diffs campo a campo) y acciones admin (`useRevertAuditLog`, `usePurgeE2eAuditLogs`). `ActivityPage.tsx` desglosa métricas (`today | 7d | 30d`) por miembro, módulo y línea de tiempo.

- **Feedback (`src/features/feedback`)**
  - **Para qué sirve**: Captura in-app de bugs y mejoras con screenshot y selector de elemento DOM, seguimiento (`/mis-reportes`), leaderboard (`/leaderboard`) y tablero Kanban admin (`/feedback`).
  - **Cómo funciona**: `FeedbackFab.tsx` (presente en `MainLayout` y `CustomerPortalLayout`) abre `FeedbackFormDialog`, captura contexto + selector DOM (`ElementPicker`/`cssPath.ts`) + screenshot (`captureScreenshot.ts` con `html-to-image` lazy) y sube a Storage con prefijo de organización. `FeedbackManagementPage.tsx` ofrece Kanban y clasificación asistida por IA (`feedbackAi.functions.ts` + `server/ai.server.ts`).

- **Changelog (`src/features/changelog`) y Ayuda (`src/features/help`)**
  - **Para qué sirve**: `changelog` muestra novedades de versión (`/changelog`) y badge en el sidebar; `help` ofrece el manual de usuario versionado (`/help`).
  - **Cómo funciona**: `ChangelogPage.tsx` consume `public/changelog.json` (`useChangelog` / `useChangelogArchive`), soporta deep-links y actualiza `liftgo:lastSeenVersion` en `localStorage`. `HelpPage.tsx` consulta versiones de `user_manual` en BD, filtra secciones, renderiza Markdown sanitizado (`marked` + `dompurify`) y permite a `admin` regenerarlo.

- **Dashboard (`src/features/dashboard`), Sistema (`src/features/system`) y QA (`src/features/qa`)**
  - **Para qué sirve**: `dashboard` provee el tablero principal (`/`) adaptado al rol y el detalle de MRR (`/mrr`); `system` provee búsqueda global (`Ctrl+K`) y página 404; `qa` ofrece un preflight aislado de Facturapi 6.
  - **Cómo funciona**: `Dashboard.tsx` (`useDashboardSections`) separa KPIs operativos de financieros (`FinancialKpiCards`: MRR, DSO, cartera vencida, `CashFlowChart`, `CollectionForecast`), ocultando finanzas a `dispatcher` (`hasFinancialAccess`), e incluye `DemoTour`. `GlobalSearch.tsx` combina `SEARCH_NAVIGATION_ITEMS` filtrados por permisos con `useEntitySearch` (`globalSearchRpc.ts`). `Facturapi6Preview.tsx` (`/qa/facturapi6-preflight`, `noindex, nofollow`) permanece deshabilitada salvo `PREVIEW_WINDOW.enabled && !PREVIEW_WINDOW.shutdown && import.meta.env.DEV`, emitiendo 0 documentos.

---

## 7. Backend, Base de Datos, Edge Functions e Integraciones

### 7.1 Base de Datos (`supabase/migrations/`, `drizzle/migrations/`)

El esquema combina un historial legado (*forward-only*) en `supabase/migrations/` con migraciones incrementales en `drizzle/migrations/` (`0000`–`0154`, `drizzle.config.ts` con `schema: "./drizzle/schema.ts"`). Según `src/integrations/supabase/types.ts`, la base cuenta con **95 tablas**, **7 vistas**, **6 enums** (`app_role`, `bank_line_status`, `expense_category`, `payment_intent_status`, `supplier_bill_approval_status`, `supplier_bill_status`) y **335 funciones/RPCs**.

#### Tablas Core por Dominio

| Dominio | Tablas Principales |
| :--- | :--- |
| **Multi-empresa, Identidad y Seguridad** | `organizations`, `organization_memberships`, `profiles`, `user_roles`, `role_permissions`, `role_permission_audit_events`, `rate_limits`, `billing_secrets`, `facturapi_webhook_settings`, `webhook_events`, `company_settings`, `brand_assets` |
| **Centro de Plataforma** | `platform_operators`, `platform_operator_guard`, `platform_audit_events`, `platform_onboarding_requests`, `platform_organization_governance`, `platform_catalog_imports`, `platform_catalog_import_source`, `platform_fiscal_jobs`, `platform_fiscal_job_events`, `platform_fiscal_actions`, `platform_integration_checks`, `platform_support_cases`, `platform_support_events`, `equipment_model_catalog`, `parts_catalog`, `parts_catalog_equipment_models`, `legal_template_definitions`, `legal_template_versions`, `organization_legal_template_assignments` |
| **Clientes, CRM y Portal** | `customers`, `organization_customers`, `customer_portal_accounts`, `customer_payment_intents`, `prospects`, `collection_notes`, `collection_reminders_log` |
| **Flota, Inventario, Mantenimiento y Daños** | `forklifts`, `equipment_models`, `status_logs`, `parts_inventory`, `part_stock_adjustments`, `maintenance_policies`, `maintenance_logs`, `maintenance_parts`, `maintenance_labor`, `mechanics`, `damage_records`, `return_inspections`, `return_inspection_usage_bases` |
| **Operación Comercial** | `quotes`, `quote_assigned_forklifts`, `quote_charge_legacy_reviews`, `quote_charge_legacy_reversals`, `bookings`, `booking_extensions`, `extension_rebill_authorizations`, `contracts`, `contract_templates`, `deliveries`, `delivery_historical_reconciliations`, `drivers` |
| **Facturación CFDI, Cobranza y Bancos** | `invoices`, `invoice_bookings`, `invoice_number_settings`, `organization_document_counters`, `credit_notes`, `payments`, `cfdi_retry_queue`, `fiscal_periods`, `bank_accounts`, `bank_statement_imports`, `bank_statement_uploads`, `bank_statement_upload_chunks`, `bank_statement_lines` |
| **Proveedores (CxP) y Gastos** | `suppliers`, `supplier_contacts`, `supplier_bank_accounts`, `supplier_bills`, `supplier_bill_approvals`, `supplier_payments`, `supplier_payment_batches`, `supplier_payment_batch_items`, `operating_expenses` |
| **Sistema, Documentos, Storage y Soporte** | `documents`, `notifications`, `activity_feed`, `audit_logs`, `feedback_reports`, `feedback_status_history`, `user_manual`, `storage_object_migrations`, `storage_reference_migrations`, `storage_migration_manual_resolutions` |
| **Vistas (7)** | `forklift_current_location`, `public_branding`, `v_booking_occupancy`, `v_invoice_forklift_revenue`, `v_invoices_with_balance`, `v_overdue_deliveries`, `v_overdue_invoices` |

#### Estrategia RLS Fail-Closed y RPCs Clave

- **Helpers de contexto (`SECURITY DEFINER`, `search_path = public`)**: `current_organization_id()` retorna un ID solo si `auth.uid()` tiene exactamente 1 fila en `organization_memberships` (en otro caso `NULL`); `current_active_organization_id()` exige `organizations.is_active = true`; `current_internal_organization_id()` restringe a `member_type = 'internal'`; `current_portal_customer_id()` resuelve el `customer_id` activo del portal; `organization_scope_matches(p_organization_id)` valida coincidencia activa.
- **Aislamiento reforzado (`RLS` + `FORCE ROW LEVEL SECURITY`)**: Aplicado en `platform_audit_events`, `platform_onboarding_requests`, `platform_support_*`, `facturapi_webhook_settings` (`0148`) y `extension_rebill_authorizations` (`0151`). Las mutaciones de plataforma verifican `has_platform_capability` / `assert_platform_capability`.
- **RPCs y Triggers clave**:
  - *Fiscales y extensiones*: `assign_stamped_invoice_number`, `assign_stamped_credit_note_number`, `claim_credit_note_for_stamping`, `claim_payment_rep_stamping`, `reconcile_stamping_invoice`, `create_recurring_invoice`, `prepare_payment_complement`, `assert_invoice_cancellable`, `sync_invoice_status`, `upsert_billing_secret`, `extension_invoice_is_definitively_cancelled`, `release_cancelled_extension_invoice`, `apply_extension_billing_release`, `set_extension_rebill_authorization`, trigger `enforce_booking_extension_billing_lock` y trigger `guard_facturapi_document_environment` (bloquea mutar `facturapi_env`/`rep_facturapi_env` desde `anon`/`authenticated`).
  - *Operación, bancos y plataforma*: `convert_quote_to_bookings_scoped`, `create_booking`, `extend_booking`, `cancel_booking`, `complete_delivery`, `complete_return_inspection`, `confirm_bank_match`/`confirm_bank_matches`, `set_contract_deposit_status_checked`, `claim_maintenance_policy_month`, `approve_supplier_bill`, `check_and_record_rate_limit`, `platform_begin_onboarding`/`platform_finish_onboarding`, `platform_begin_fiscal_action`/`platform_complete_fiscal_action`.

### 7.2 Edge Functions (`supabase/functions/`, `supabase/config.toml`)

Existen **26 carpetas de funciones** más `_shared` en disco (aunque `docs/functions-inventory.md` menciona 27 en su encabezado). Al ejecutarse con `service_role` (sin RLS), las funciones invocadas por usuarios validan tenant con `resolveCallerOrganization(admin, userId)` y `assertDocumentOrganization` (`_shared/orgContext.ts`, fail-closed).

| Dominio | Edge Functions | Mecánica / Seguridad |
| :--- | :--- | :--- |
| **CFDI / Facturapi (12)** | `stamp-cfdi`, `stamp-credit-note`, `stamp-payment-complement`, `cancel-cfdi`, `cancel-credit-note`, `cancel-payment-complement`, `download-cfdi`, `refresh-cancellation-status`, `configure-facturapi-webhook`, `facturapi-webhook`, `process-cfdi-retry-queue`, `reconcile-stamping-invoices` | Timbrado, cancelación, descarga XML/PDF y webhooks firmados (`Facturapi-Signature` + idempotencia en `webhook_events`). Los crons (`process-cfdi-retry-queue`, `reconcile-stamping-invoices`) autentican vía `authenticateCronRequest` (`x-cron-secret`, `Bearer CRON_SECRET`, Vault o `service_role`) |
| **Crons Recurrentes (2)** | `generate-recurring-invoices`, `generate-recurring-maintenance` | `verify_jwt = false`; aceptan `authenticateCronRequest` o JWT `admin`/`administrativo`. Calculan ciclos en `America/Monterrey` |
| **Validación Fiscal y REP (4)** | `parse-csf`, `validate-customers-tax-info`, `validate-receptor-tax-info`, `validate-supplier-rep` | `parse-csf` extrae CSF con `aiChatCompletion` y piloto `@sentry/deno`; `validate-*` validan RFC/CP/régimen contra Facturapi/SAT o XML de REP proveedor |
| **Storage, Manual y Feedback (3)** | `migrate-storage-org-prefix`, `generate-manual`, `classify-feedback-report` | Migración de Storage al prefijo `organization_id`, generación de manual de 18 secciones (`requireAdmin`) y clasificación de feedback con IA |
| **Retiradas HTTP 410 (5)** | `delete-user`, `invite-user`, `invite-customer`, `reset-user-password`, `toggle-user-status` | Devuelven `410 ENDPOINT_RETIRED_MULTITENANT` vía `_shared/retiredEndpoint.ts`; reemplazadas por `userAdmin.functions.ts` y `customerPortal.functions.ts` |

### 7.3 Integraciones Externas

- **Supabase / Lovable Cloud**: Proyecto `zxefrzfaynnfwazqhwxp`. Cliente browser en `src/integrations/supabase/client.ts` (`brokeredPreviewStorage`), cliente admin SSR en `src/integrations/supabase/client.server.ts` (`supabaseAdmin` con `SUPABASE_SERVICE_ROLE_KEY` y soporte `sb_secret_`/`sb_publishable_`) y middleware `requireSupabaseAuth` en `src/integrations/supabase/auth-middleware.ts`.
- **Facturapi**: `npm:facturapi@6.1.0` en `supabase/functions/deno.json` (y `facturapi6-preview` en `package.json`). Gestiona timbrado, cancelación, descarga XML/PDF, validación fiscal y webhooks por organización/ambiente.
- **Sentry**: `@sentry/react` (`src/instrument-client.ts`), `@sentry/cloudflare` (`src/server.ts`, `serverSentry.server.ts`, túnel `SENTRY_TUNNEL_PATH`), `@sentry/bundler-plugins/vite` (sourcemaps ocultos si existe `SENTRY_AUTH_TOKEN`) y `@sentry/deno` (`_shared/edgeSentry.ts`, `tracesSampleRate: 0`, sin Replay, `beforeSend` saneado sin PII/datos fiscales).
- **Cloudflare / Wrangler / Nitro**: `wrangler.jsonc` (`name: "liftgo"`, `compatibility_date: "2026-09-07"`, `nodejs_compat`, `keep_names: false`) + Nitro preset `cloudflare-module` (`dist/server`, `dist/client`).
- **Lovable AI Gateway**: `https://ai.gateway.lovable.dev/v1/chat/completions` en `supabase/functions/_shared/ai.ts` (`LOVABLE_API_KEY`), consumido por `parse-csf`, `generate-manual` y `classify-feedback-report`.

---

## 8. Mapa Rápido de Referencia

| Módulo | Propósito | Ruta(s) | Carpeta / Archivos Clave | Edge Functions / Tablas Clave |
| :--- | :--- | :--- | :--- | :--- |
| **Auth** | Login interno y recuperación de contraseña | `/auth`, `/login` | `src/features/auth/` (`AuthPage.tsx`, `recoveryCapture.ts`) | `profiles`, `organization_memberships` |
| **Dashboard** | Tablero operativo/financiero y detalle MRR | `/`, `/mrr` | `src/features/dashboard/` (`Dashboard.tsx`, `MrrDetailPage.tsx`) | `v_invoices_with_balance`, `bookings`, `forklifts` |
| **CRM** | Pipeline Kanban de prospectos y cierres | `/crm`, `/crm/cerrados`, `/prospects` | `src/features/crm/` (`CRMPage.tsx`, `stageMove.ts`, `prospectCloseRules.ts`) | `prospects`, `quotes`, `customers` |
| **Clientes** | Padrón maestro, datos fiscales y acceso portal | `/customers`, `/customers/new`, `/customers/$id`, `/customers/validacion-sat` | `src/features/customers/` (`CustomersPage.tsx`, `customerMutations.ts`) | `validate-customers-tax-info` / `customers`, `organization_customers` |
| **Cotizaciones** | Cotizaciones renta/venta y conversión | `/quotes`, `/quotes/new`, `/quotes/$id`, `/quotes/$id/edit` | `src/features/quotes/` (`QuoteForm.tsx`, `quoteConversionRpc.ts`) | `quotes`, `quote_assigned_forklifts`, `bookings` |
| **Contratos** | Contratos legales, firmas y depósito | `/contracts`, `/contracts/new`, `/contracts/$id`, `/contracts/$id/edit` | `src/features/contracts/` (`ContractDetail.tsx`, `contractDepositRpc.ts`) | `contracts`, `contract_templates`, `invoices` |
| **Reservas** | Ciclo de rentas confirmadas y extensiones | `/bookings`, `/bookings/new`, `/bookings/$id` | `src/features/bookings/` (`BookingDetail.tsx`, `useBookingMutations.ts`) | `bookings`, `booking_extensions`, `extension_rebill_authorizations` |
| **Disponibilidad** | Estado efectivo de flota (`America/Monterrey`) | `/availability` | `src/features/availability/` (`fleetAvailability.ts`, `useServerTodayMty.ts`) | `forklifts`, `bookings`, `v_booking_occupancy` |
| **Calendario** | Gantt semanal/mensual de ocupación | `/calendar` | `src/features/calendar/` (`CalendarPage.tsx`, `useGanttSegments.ts`) | `bookings`, `maintenance_logs`, `company_settings` |
| **Flota** | Catálogo de montacargas, tarifas y seguros | `/fleet`, `/fleet/new`, `/fleet/$id`, `/fleet/$id/edit` | `src/features/fleet/` (`FleetPage.tsx`, `useForkliftMutations.ts`) | `forklifts`, `equipment_models`, `status_logs` |
| **Inventario** | Stock y costos de refacciones | `/inventory` | `src/features/inventory/` (`InventoryPage.tsx`, `usePartInventoryMutations.ts`) | `parts_inventory`, `part_stock_adjustments`, `maintenance_parts` |
| **Operaciones** | Catálogos base, pólizas y configuración | `/settings/operations`, `/settings/catalogs` | `src/features/operations/` (`OperationsSetupPage.tsx`) | `equipment_models`, `drivers`, `mechanics`, `maintenance_policies` |
| **Entregas** | Programación y ejecución de entregas/recolecciones | `/deliveries`, `/deliveries/$id` | `src/features/deliveries/` (`DeliveriesPage.tsx`, `useDeliveryCompletion.ts`) | `deliveries`, `delivery_historical_reconciliations`, `v_overdue_deliveries` |
| **Devoluciones** | Inspección física de retorno y cierre | `/returns`, `/returns/pending`, `/returns/$id` | `src/features/returns/` (`ReturnInspectionPage.tsx`, `useReturnInspectionDialog.ts`) | `return_inspections`, `bookings`, `damage_records` |
| **Daños** | Seguimiento de daños, fotos y reparación | `/damage` | `src/features/damage/` (`DamageTrackingPage.tsx`, `useStartRepairWorkOrder.ts`) | `damage_records`, `maintenance_logs`, `documents` |
| **Mantenimiento** | Órdenes de trabajo Kanban, labor y pólizas | `/maintenance` | `src/features/maintenance/` (`MaintenancePage.tsx`, `useMaintenanceKanban.ts`) | `generate-recurring-maintenance` / `maintenance_logs`, `maintenance_labor` |
| **Facturación CFDI** | Facturas, recurrentes, NC, REP y conciliación | `/invoices`, `/invoices/new`, `/invoices/$id`, `/invoices/$id/edit`, `/invoices/reconciliation` | `src/features/invoices/` (`invoiceSaveContract.ts`, `useStampCfdi.ts`, `useCancelCfdi.ts`) | `stamp-*`, `cancel-*`, `download-cfdi`, `facturapi-webhook`, `process-cfdi-retry-queue`, `generate-recurring-invoices` / `invoices`, `credit_notes`, `payments` |
| **Cuentas por Pagar** | Facturas proveedor, aprobaciones, lotes y REP | `/cuentas-por-pagar`, `/cuentas-por-pagar/antiguedad`, `/accounts-payable` | `src/features/accounts-payable/` (`CuentasPorPagarPage.tsx`, `useBillApprovalMutations.ts`) | `validate-supplier-rep` / `supplier_bills`, `supplier_payments`, `supplier_payment_batches` |
| **Proveedores** | Padrón de proveedores, CSF y cuentas CLABE | `/suppliers`, `/suppliers/$id` | `src/features/suppliers/` (`SuppliersPage.tsx`, `applySupplierCsfPatch.ts`) | `parse-csf` / `suppliers`, `supplier_contacts`, `supplier_bank_accounts` |
| **Conciliación Bancaria** | Cuentas, estados de cuenta y matching | `/conciliacion-bancaria`, `/conciliacion-bancaria/historial`, `/cuentas-bancarias`, `/bank-reconciliation`, `/conciliacion` | `src/features/bank-reconciliation/` (`BankReconciliationPage.tsx`, `matchingScore.ts`) | `bank_accounts`, `bank_statement_imports`, `bank_statement_lines` |
| **Flujo de Caja** | Proyección semanal MXN (8 semanas) | `/flujo-de-caja`, `/cash-flow` | `src/features/cash-flow/` (`CashFlowPage.tsx`, `cashFlowTransformers.ts`) | `v_invoices_with_balance`, `supplier_bills`, `bookings` |
| **Reportes** | Reportes, Edo. Resultados y export contable | `/reports`, `/income-statement` | `src/features/reports/` (`ReportsPage.tsx`, `IncomeStatementPage.tsx`, `useAccountantExport.ts`) | `invoices`, `operating_expenses`, `supplier_bills`, `maintenance_logs` |
| **Plataforma** | Consola SaaS multiempresa para operadores | `/platform/login`, `/platform/*` | `src/features/platform/` (`PlatformGuard`, `platform*.functions.ts`) | `platform_operators`, `platform_organization_governance`, `platform_fiscal_jobs`, `platform_support_cases` |
| **Portal Clientes** | Autoservicio de rentas, CFDI y transferencias | `/portal/login`, `/portal/*` | `src/features/portal/` (`CustomerPortalLayout`, `useCustomerPortal.ts`) | `customer_portal_accounts`, `customer_payment_intents`, `invoices`, `quotes` |
| **Usuarios y Empresa** | Usuarios, roles, permisos y config fiscal | `/users`, `/users/permissions`, `/settings/company`, `/settings/organizations` | `src/features/users/`, `src/features/company-settings/` (`userAdmin.functions.ts`) | `user_roles`, `role_permissions`, `company_settings`, `billing_secrets` |
| **Auditoría y Soporte** | Auditoría, actividad, feedback, changelog, ayuda | `/audit`, `/activity`, `/feedback`, `/mis-reportes`, `/leaderboard`, `/changelog`, `/help` | `src/features/audit/`, `feedback/`, `changelog/`, `help/` | `generate-manual`, `classify-feedback-report` / `audit_logs`, `activity_feed`, `feedback_reports`, `user_manual` |
| **Sistema y QA** | Búsqueda global (`Ctrl+K`), 404 y preflight Facturapi 6 | `*` (`_main/$`), `/qa/facturapi6-preflight` | `src/features/system/` (`GlobalSearch.tsx`), `src/features/qa/` (`Facturapi6Preview.tsx`) | `quotes`, `invoices`, `customers`, `bookings` |
