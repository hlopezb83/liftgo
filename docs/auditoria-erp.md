# Auditoría Técnica Integral — LiftGo ERP

**Fecha:** 2026-12-01  
**Alcance:** Módulos de interfaz, operaciones, plataforma/seguridad y finanzas/fiscal (CFDI 4.0) en `src/features/` y `supabase/functions/`, contrastados contra las reglas arquitectónicas de `AGENTS.md`.  
**Estado:** Verificado contra código fuente por `audit-verifier` (28 hallazgos confirmados, 0 falsos positivos).

---

## 1. Resumen ejecutivo

La auditoría técnica integral de **LiftGo ERP** identificó **28 hallazgos verificados** distribuidos en errores funcionales (Bugs), brechas de flujos de negocio/autorización (Workflow) y defectos de usabilidad, accesibilidad y diseño responsivo (UI/UX). **No se detectaron hallazgos críticos de severidad P0** que comprometan la integridad fiscal o de base de datos en producción gracias a las guardas atómicas y de dominio existentes (documentadas en `AGENTS.md`), pero sí **6 hallazgos de severidad alta (P1)** que generan bloqueos operativos, datos obsoletos en vistas clave, desviaciones de zona horaria en métricas comerciales y barreras de accesibilidad/navegación móvil.

### Matriz de conteo por Severidad y Categoría

| Severidad | Bug | Workflow | UI/UX | Total |
| :--- | :---: | :---: | :---: | :---: |
| **P0 — Crítico** | 0 | 0 | 0 | **0** |
| **P1 — Alto** | 3 | 1 | 2 | **6** |
| **P2 — Medio** | 6 | 3 | 5 | **14** |
| **P3 — Bajo** | 5 | 1 | 2 | **8** |
| **Total** | **14** | **5** | **9** | **28** |

> **Nota de clasificación:** Los hallazgos híbridos se contabilizan una sola vez en su categoría primaria para mantener la suma exacta de 28: `FIN-01` (*Bug & Workflow*) se clasifica en **Workflow** por generar un callejón sin salida en el timbrado de REP; `OPS-04` y `OPS-06` (*Bug / Workflow*) se clasifican en **Bug** por tratarse de invalidaciones de caché incompletas con impacto operativo en flujos de mantenimiento y entregas.

### Top 5 prioridades críticas

1. **[FIN-01] P1 — Callejón sin salida en pagos en moneda extranjera y timbrado de REP (`invoices` + `stamp-payment-complement`):** El formulario de registro de pago permite guardar pagos en divisa extranjera (ej. USD) con `exchange_rate = 1`, lo cual la Edge Function `stamp-payment-complement` rechaza (`422`), y `EditPaymentDialog` carece de campo para corregir el tipo de cambio en la UI.
2. **[OPS-03] P1 — Doble desplazamiento horario (`-6h`) al cerrar oportunidades ganadas en CRM (`crm`):** `CloseWonDialog` serializa `nowMty()` con `.toISOString()` en lugar de `fromZonedTime(..., APP_CONFIG.TIMEZONE)`, desplazando cierres entre `00:00` y `05:59` (hora Monterrey) al día/mes anterior y sesgando `wonCountMTD`, `wonTotalMTD` y `winRate30d`.
3. **[OPS-02] P1 — Vistas de flotilla, disponibilidad y mapa desactualizadas tras editar montacargas (`fleet`):** `useUpdateForklift` no invalida `forkliftKeys.all`, dejando desincronizados `useForkliftsIncremental()` en `FleetPage` y las consultas `available`, `saleAvailable` y `map`.
4. **[OPS-01] P1 — Kanban de mantenimiento sin rollback optimista y con doble notificación de error (`maintenance`):** `onDragEnd` muta la caché sin `cancelQueries` ni snapshot previo; ante fallos o modo offline, las tarjetas quedan en la columna incorrecta y `useEntityMutation` + `notifyError` disparan dos toasts.
5. **[UI-01] & [UI-02] P1 — Barreras de accesibilidad por teclado en CRM y recorte de navegación móvil en Platform Center (`crm`, `platform`):** En `ProspectCardParts`, la insignia de cotización vinculada usa `<Badge>` (`<div>` con `onClick`) inaccesible por teclado/lector de pantalla; en `PlatformLayout`, el `<SheetContent>` móvil carece de `flex flex-col` y contenedor desplazable (`min-h-0 flex-1 overflow-y-auto`), recortando enlaces y el botón "Cerrar sesión" en viewports cortos.

---

## 2. Hallazgos de Bugs

Ordenados por severidad (`P0 -> P3`). Total en esta categoría: **14** (P0: 0, P1: 3, P2: 6, P3: 5).

### Severidad P1 — Alta

#### [OPS-01] Kanban de mantenimiento sin rollback optimista, sin cancelación de consultas en vuelo y con toasts duplicados
- **Módulo:** `maintenance`
- **Ubicación:** `src/features/maintenance/hooks/useMaintenanceKanban.ts:70-94`, `src/features/maintenance/hooks/useMaintenanceLogs.ts:80-82`
- **Causa raíz:** En `onDragEnd`, la actualización optimista modifica `kanbanListKey` mediante `queryClient.setQueryData` sin invocar `cancelQueries` ni guardar una instantánea previa (`previous`). En `onError`, solo ejecuta `invalidateQueries({ queryKey: maintenanceLogKeys.all })` sin restaurar el estado anterior, y además llama a `notifyError` cuando `useEntityMutation` ya muestra su propio toast de error.
- **Impacto:** Si el movimiento falla o ocurre sin conexión, las tarjetas permanecen visualmente en la columna incorrecta hasta un refetch exitoso; las consultas en vuelo pueden sobreescribir el estado optimista; y cada error genera notificaciones duplicadas.
- **Solución recomendada:** Invocar `await queryClient.cancelQueries({ queryKey: kanbanListKey })`, capturar `previous = queryClient.getQueryData(kanbanListKey)` antes de mutar la caché, restaurar `previous` en `onError` y eliminar la llamada redundante a `notifyError`.

#### [OPS-02] `useUpdateForklift` no invalida las consultas incrementales, de disponibilidad ni de mapa
- **Módulo:** `fleet`
- **Ubicación:** `src/features/fleet/hooks/forklifts/useForkliftMutations.ts:81-88` (consumido en `src/features/fleet/pages/FleetPage.tsx:38`)
- **Causa raíz:** `useUpdateForklift` únicamente invalida `insuranceAlertsKeys.all` y parchea `forkliftKeys.lists()` y `forkliftKeys.detail(data.id)`. Sin embargo, `FleetPage` usa `useForkliftsIncremental()` (`["forklifts", "incremental"]`), y otras vistas consultan `forkliftKeys.available(...)`, `saleAvailable()` y `map()`, claves que no se invalidan.
- **Impacto:** Al editar nombre, modelo, tarifas o especificaciones de un equipo, `FleetPage` y las vistas de disponibilidad/mapa muestran datos obsoletos hasta recargar la página.
- **Solución recomendada:** Agregar `forkliftKeys.all` a `invalidateKeys` dentro de `useUpdateForklift`.

#### [OPS-03] Doble desplazamiento de zona horaria (`-6h`) al registrar el cierre ganado en CRM
- **Módulo:** `crm`
- **Ubicación:** `src/features/crm/components/CloseWonDialog.tsx:36,43,58` (junto con `src/lib/utils.ts:97-99,107-109` y `src/features/crm/hooks/useCRMMetrics.ts:50-56`)
- **Causa raíz:** `closedAt` se inicializa con `nowMty()` (`toZonedTime`, que desplaza el epoch para que los getters locales coincidan con la hora de Monterrey) y se serializa con `values.closedAt.toISOString()` en lugar de `fromZonedTime(values.closedAt, APP_CONFIG.TIMEZONE).toISOString()`. Posteriormente `useCRMMetrics` vuelve a aplicar `toMty(p.closedAt)`, provocando un doble desfase de `-6h`.
- **Impacto:** Las oportunidades cerradas entre las `00:00` y `05:59` hora Monterrey retroceden al día o mes calendario anterior, distorsionando `wonCountMTD`, `wonTotalMTD` y `winRate30d`.
- **Solución recomendada:** Serializar `closed_at` mediante `fromZonedTime(values.closedAt, APP_CONFIG.TIMEZONE).toISOString()`.

---

### Severidad P2 — Media

#### [OPS-04] Generación de mantenimiento recurrente omite invalidar políticas, calendario Gantt, reportes y contadores del menú
- **Módulo:** `maintenance` *(impacto Bug / Workflow)*
- **Ubicación:** `src/features/maintenance/hooks/useGenerateRecurringMaintenance.ts:38-40`
- **Causa raíz:** Cuando `result.generated > 0`, `onSuccess` solo invalida `maintenanceLogKeys.all`, omitiendo `maintenancePolicyKeys.all`, `operationSummaryKeys.calendarMaintenanceWindows.all`, `reportKeys.all` y `["sidebar-badge-counts"]`.
- **Impacto:** La tabla de políticas (`last_generated_month`), los bloqueos de mantenimiento en el Gantt del calendario, los reportes y los badges de la barra lateral quedan desactualizados tras generar órdenes recurrentes.
- **Solución recomendada:** Invalidar todas las claves mencionadas junto con `maintenanceLogKeys.all` cuando `result.generated > 0`.

#### [OPS-05] Cálculo de duración en detalle de cotización vulnerable a cambios de horario de verano (DST)
- **Módulo:** `quotes`
- **Ubicación:** `src/features/quotes/hooks/quoteDetail/useQuoteDetailData.ts:35-38`
- **Causa raíz:** `computeDurationDays` pasa cadenas `YYYY-MM-DD` directamente a `new Date(endDate)` / `new Date(startDate)` (interpretadas como medianoche UTC) antes de llamar a `differenceInDays`.
- **Impacto:** En navegadores o zonas horarias con transiciones DST, la duración calculada puede desviarse por 1 día.
- **Solución recomendada:** Parsear las fechas con `parseDateLocal(...)` (o `parseISO(...)`) antes de calcular `differenceInDays`.

#### [OPS-06] Alta de entrega ya completada no invalida estado ni ubicación de montacargas
- **Módulo:** `deliveries` *(impacto Bug / Workflow)*
- **Ubicación:** `src/features/deliveries/hooks/useDeliveries.ts:67-78`, `src/features/deliveries/components/DeliveryFormDialog.tsx:102`
- **Causa raíz:** `DeliveryFormDialog` permite insertar una entrega directamente con `status: "completed"` (`alreadyCompleted`), pero `useCreateDelivery` solo invalida `deliveryKeys.all`, `["bookings"]` y `operationSummaryKeys.dashboardStats.all` (a diferencia de `useCompleteDelivery`, que también invalida `["forklifts"]`, `["status_logs"]`, `fleetLocations.all` y `forkliftLocation.all`).
- **Impacto:** Al registrar una entrega histórica ya completada, el estatus y ubicación del montacargas permanecen desactualizados en Flotilla y Mapa.
- **Solución recomendada:** Utilizar `invalidateKeysFn` en `useCreateDelivery` para invalidar también `["forklifts"]`, `["status_logs"]`, `fleetLocations.all` y `forkliftLocation.all` cuando `vars.status === "completed"`.

#### [FIN-02] Validación de fecha en `EditPaymentDialog` permite fechas hasta 24h en el futuro
- **Módulo:** `invoices`
- **Ubicación:** `src/features/invoices/components/invoice-detail/EditPaymentDialog.tsx:33-35`
- **Causa raíz:** El esquema Zod valida `date` con `d.getTime() <= Date.now() + 24 * 60 * 60 * 1000`, permitiendo fechas futuras de hasta 24 horas (en contradicción con `disabledMatcher={{ after: nowMty() }}` en la línea 150 y `useRecordPaymentForm.ts:114`).
- **Impacto:** Ediciones por teclado, programáticas o con desfase horario pueden guardar un `payment_date` futuro que el SAT rechaza al timbrar el REP y que distorsiona reportes de flujo/periodo.
- **Solución recomendada:** Validar en fecha calendario de Monterrey: `(toYMD(values.date) ?? "") <= toYMD(nowMty())`.

#### [FIN-03] Aprobación de intención de pago del portal omite invalidar flujo de efectivo, KPIs y reportes
- **Módulo:** `invoices`
- **Ubicación:** `src/features/invoices/hooks/paymentIntents/useReviewPaymentIntent.ts:46-50`
- **Causa raíz:** `approve_payment_intent` inserta un registro en `payments` y actualiza el estado de la factura, pero `invalidateKeys` omite `cashFlowProjectionQueries.keys.all`, `reportKeys.all` y `["dashboard-financial-kpis"]` (presentes en `useCreatePayment` en `usePayments.ts:68`).
- **Impacto:** Tras aprobar un pago reportado desde el portal, el Flujo de Efectivo, los KPIs financieros del Dashboard y los reportes de Ingresos/Antigüedad muestran saldos obsoletos hasta expirar caché o recargar.
- **Solución recomendada:** Añadir `cashFlowProjectionQueries.keys.all`, `reportKeys.all` y `["dashboard-financial-kpis"]` a `invalidateKeys`.

#### [FIN-04] Llamada síncrona a `setState` durante la fase de renderizado en `useStatementTotals`
- **Módulo:** `reports`
- **Ubicación:** `src/features/reports/hooks/incomeStatement/useStatementTotals.ts:74-75`
- **Causa raíz:** `if (!isFetching && !selectionValid) setSelectedYear("all");` ejecuta `setSelectedYear` directamente durante el render cuando `requestedYear` no existe en `availableYears`.
- **Impacto:** Provoca actualizaciones de estado en fase de render y advertencias/re-renderizados innecesarios en React al cambiar rangos de fechas en reportes.
- **Solución recomendada:** Calcular `selectedYear` como estado derivado puro sin invocar `setSelectedYear` durante el render.

---

### Severidad P3 — Baja

#### [CORE-04] Filtros iniciales en páginas de Platform Center no se sincronizan con cambios posteriores de `location.search`
- **Módulo:** `platform`
- **Ubicación:** `src/features/platform/pages/PlatformSupportPage.tsx:19-23`, `src/features/platform/pages/PlatformFiscalJobsPage.tsx:16-20`
- **Causa raíz:** Ambas páginas leen `location.search` únicamente dentro del inicializador `useState(() => ...)`; navegaciones posteriores mientras el componente sigue montado no actualizan `filters`.
- **Impacto:** Estado de filtros obsoleto al navegar entre enlaces con distintos query params o al usar atrás/adelante del navegador.
- **Solución recomendada:** Sincronizar `status` con `useSearchParams()` (siguiendo el patrón de `PlatformAuditPage.tsx:60-64`).

#### [CORE-05] Posible bucle de auto-redirección en `/login?redirect=/login`
- **Módulo:** `auth`
- **Ubicación:** `src/routes/_main/login.tsx:11-16`
- **Causa raíz:** `LoginRedirect` solo valida `redirect.startsWith("/") && !redirect.startsWith("//")`; si `redirect` es `/login` (o `/login?...`), `<Navigate to={safe} replace />` redirige sobre sí mismo.
- **Impacto:** Usuarios ya autenticados que visiten `/login?redirect=/login` entran en un bucle de redirección.
- **Solución recomendada:** Rechazar destinos que apunten a `/login` en `LoginRedirect` y usar `"/"` como respaldo.

#### [FIN-05] Inconsistencia entre filtro calendario y conteo de días vencidos en `AgingReport`
- **Módulo:** `reports`
- **Ubicación:** `src/features/reports/components/AgingReport.tsx:71-73`
- **Causa raíz:** La línea 71 filtra con `differenceInCalendarDays(now, parseISO(i.due_date)) >= 1`, pero la línea 73 calcula `days` con `differenceInDays(...)` (que trunca intervalos completos de 24h).
- **Impacto:** Facturas con 1 día calendario de vencimiento pueden mostrar `0` días vencidos en la tabla y en la exportación CSV.
- **Solución recomendada:** Usar `differenceInCalendarDays` también en la línea 73 para mantener paridad con el filtro.

#### [FIN-07] Suma con punto flotante IEEE-754 en exportación XLSX de conciliación fiscal
- **Módulo:** `invoices`
- **Ubicación:** `src/features/invoices/lib/reconciliationExport.ts:74`
- **Causa raíz:** `total += totalMxn ?? 0;` acumula con aritmética flotante nativa en lugar de `sumMoney`.
- **Impacto:** Posible deriva menor de centavos en la fila resumen `TOTAL TIMBRADO (MXN)` en exportaciones grandes.
- **Solución recomendada:** Acumular los montos y calcular el total con `sumMoney(...)`.

#### [FIN-08] Auto-emparejamiento de proveedor por RFC en importación CFDI limitado por `LIST_FETCH_LIMIT`
- **Módulo:** `suppliers` + `accounts-payable`
- **Ubicación:** `src/features/suppliers/hooks/useSuppliers.ts:45-51`, `src/features/accounts-payable/hooks/useImportSupplierBillCfdi.ts:94,116`
- **Causa raíz:** `useSuppliers()` aplica `.limit(LIST_FETCH_LIMIT)` sin paginación, y `useImportSupplierBillCfdi` depende de esa lista en memoria para emparejar `emitterRfc`.
- **Impacto:** En organizaciones con más proveedores que `LIST_FETCH_LIMIT`, la importación de XML CFDI fallará al auto-emparejar proveedores fuera de ese límite.
- **Solución recomendada:** Consultar `suppliers` directamente por `rfc` durante la importación XML (o paginar `useSuppliers`).

---

## 3. Hallazgos de Workflow y Procesos de Negocio

Ordenados por severidad (`P0 -> P3`). Total en esta categoría: **5** (P0: 0, P1: 1, P2: 3, P3: 1).

### Severidad P1 — Alta

#### [FIN-01] Pagos en moneda extranjera con `exchange_rate = 1` bloquean el timbrado de REP sin vía de corrección en UI
- **Módulo:** `invoices` + `stamp-payment-complement` *(impacto Bug & Workflow)*
- **Ubicación:** `src/features/invoices/hooks/useRecordPaymentForm.ts:55-56,127-135`, `src/features/invoices/components/invoice-detail/EditPaymentDialog.tsx:30-40,144-188`, `src/features/invoices/components/invoice-detail/InvoiceDetailBody.tsx:113-120`, `supabase/functions/stamp-payment-complement/decisions.ts:125-141`
- **Causa raíz:** `useRecordPaymentForm` inicializa `initialRate` en `"1"` cuando falta `invoiceExchangeRate` o es `1` incluso para facturas no MXN, y `handleSubmit` solo rechaza valores `<= 0` (permitiendo `exchange_rate = 1` para USD). Por su parte, `stamp-payment-complement` (`validatePaymentExchange` -> `checkStampFx`) rechaza `exchange_rate === 1` en divisa extranjera (`422`), y `EditPaymentDialog.tsx` no incluye ningún campo para editar `exchange_rate`.
- **Impacto operativo:** Un pago en divisa extranjera guardado con `exchange_rate = 1` persiste en `payments`, falla el timbrado automático del REP y deja al usuario atrapado en un callejón sin salida operativo sin poder corregir el tipo de cambio desde la interfaz.
- **Solución recomendada:** Rechazar `exchange_rate === 1` para monedas distintas a MXN en `useRecordPaymentForm` (inicializando `initialRate` en `""` si no hay tipo de cambio válido) y agregar el campo `exchange_rate` en `EditPaymentDialog` (deshabilitado si `isRepStamped || paymentCurrency === "MXN"`).

---

### Severidad P2 — Media

#### [CORE-01] `FeedbackDetailSheet` expone controles de mutación y dispara clasificación IA a usuarios de solo lectura
- **Módulo:** `feedback` *(Workflow / RBAC)*
- **Ubicación:** `src/features/feedback/components/FeedbackDetailSheet.tsx:34-41,76-82,132-140`, `src/routes/_main/feedback.tsx:10-19`
- **Causa raíz:** La ruta `/feedback` está protegida con `minAccess="read"`, pero `FeedbackDetailSheet` renderiza incondicionalmente `<FeedbackStatusChanger>`, `<AiReasoningCard onReclassify={...}>` y dispara automáticamente `classify.mutate({ reportId: report.id })` al abrirse, sin verificar `useHasModuleAccess("Feedback", "full")`.
- **Impacto operativo:** Usuarios con permiso de solo lectura (`Feedback: read`) ven controles de cambio de estado/reclasificación y generan peticiones automáticas de clasificación IA que fallan con errores 403/RLS.
- **Solución recomendada:** Condicionar `FeedbackStatusChanger`, `onReclassify` y el `usePrefillEffect` de auto-clasificación a `useHasModuleAccess("Feedback", "full")`.

#### [CORE-02] Pérdida de parámetros de búsqueda en redirecciones y enlaces profundos de Platform Center
- **Módulo:** `platform`
- **Ubicación:** `src/features/platform/components/PlatformGuard.tsx:18,50`, `src/lib/auth/sessionExpiry.ts:61-64`
- **Causa raíz:** `PlatformGuard` y `expiredSessionDestination` leen y codifican únicamente `pathname` al construir `/platform/login?next=...`, descartando `search` pese a que `platformReturnDestination` sí permite query strings.
- **Impacto operativo:** Los deep-links y redirecciones tras expiración de sesión hacia vistas filtradas de Platform Center pierden sus parámetros de filtro después del login.
- **Solución recomendada:** Pasar `${pathname}${search}` en el parámetro `next` tanto en `PlatformGuard.tsx:50` como en `sessionExpiry.ts:64`.

#### [CORE-03] Sesiones expiradas del Portal de Clientes redirigen al login interno del ERP e ignoran `?redirect=`
- **Módulo:** `auth` / `portal`
- **Ubicación:** `src/lib/auth/sessionExpiry.ts:41-42,61-67`, `src/features/portal/pages/PortalLogin.tsx:45-47`
- **Causa raíz:** `handleSessionExpired` excluye `["/login", "/auth", "/platform/login"]` pero omite `"/portal/login"`, y `expiredSessionDestination` envía las sesiones expiradas de `/portal/*` a `/login?redirect=...` en lugar de `/portal/login`. Además, `PortalLogin.tsx:45-47` ignora `?redirect=` y siempre navega a `"/"`.
- **Impacto operativo:** Clientes externos cuya sesión expira en `/portal/*` terminan en la pantalla de acceso interno del ERP (`AuthPage`), y respuestas 401 en `/portal/login` redirigen a `/login?redirect=%2Fportal%2Flogin`.
- **Solución recomendada:** Agregar `"/portal/login"` a la lista de exclusión en `sessionExpiry.ts:42`, enrutar expiraciones de `/portal/*` hacia `/portal/login?redirect=...` y respetar rutas internas seguras de `?redirect=` en `PortalLogin.tsx`.

---

### Severidad P3 — Baja

#### [FIN-06] Archivos XML CFDI huérfanos en Storage al limpiar o cancelar la importación de factura de proveedor
- **Módulo:** `accounts-payable`
- **Ubicación:** `src/features/accounts-payable/components/SupplierBillFormDialog.tsx:82-107`, `src/features/accounts-payable/hooks/useImportSupplierBillCfdi.ts:118`
- **Causa raíz:** `importXml` sube el archivo XML a Storage (`cfdi-files`) inmediatamente al seleccionarlo, pero ni el cierre/cancelación de `SupplierBillFormDialog` ni `handleClear` (`SupplierBillFormDialog.tsx:82-100`) invocan `discardImportedCfdiXml`.
- **Impacto operativo:** Se acumulan archivos XML huérfanos en Storage cada vez que se previsualiza una importación y luego se limpia o cancela el diálogo.
- **Solución recomendada:** Rastrear la ruta del XML pendiente recién subido e invocar `discardImportedCfdiXml` al ejecutar `handleClear` y al cerrar el diálogo sin guardar.

---

## 4. Hallazgos de UI/UX, Accesibilidad y Diseño Responsivo

Ordenados por severidad (`P0 -> P3`). Total en esta categoría: **9** (P0: 0, P1: 2, P2: 5, P3: 2).

### Severidad P1 — Alta

#### [UI-01] Insignia de cotización vinculada en tarjeta de prospecto inaccesible por teclado y lector de pantalla
- **Componente / Módulo:** `ProspectCardParts` (`crm`)
- **Ubicación:** `src/features/crm/components/ProspectCardParts.tsx:63-73`, `src/components/ui/badge.tsx:26`
- **Defecto e impacto en usuario:** El `<Badge>` de cotización vinculada (que renderiza un `<div>`) tiene `onClick` y `cursor-pointer` sin `role="button"`, `tabIndex={0}` ni `onKeyDown`. Usuarios de teclado y lectores de pantalla no pueden enfocar ni activar el enlace a la cotización.
- **Solución recomendada:** Reemplazar por `<Link>` o `<button type="button">` con anillo `focus-visible` y `e.stopPropagation()`.

#### [UI-02] Menú móvil de Platform Center recorta navegación y botón "Cerrar sesión" en pantallas bajas
- **Componente / Módulo:** `PlatformLayout` (`platform`)
- **Ubicación:** `src/features/platform/components/PlatformLayout.tsx:148-169`
- **Defecto e impacto en usuario:** El `<SheetContent>` móvil carece de `flex flex-col` y de un contenedor desplazable (`min-h-0 flex-1 overflow-y-auto`) alrededor de `{navigation()}` (a diferencia del `<aside>` de escritorio en la línea 114). En viewports móviles de poca altura, los ítems de navegación y el botón "Cerrar sesión" quedan recortados sin posibilidad de scroll.
- **Solución recomendada:** Añadir `flex flex-col` a `<SheetContent>` y envolver `{navigation()}` en `<div className="min-h-0 flex-1 overflow-y-auto">`.

---

### Severidad P2 — Media

#### [UI-03] Etiquetas sin asociación programática en `CreateCreditNoteDialog`
- **Componente / Módulo:** `CreateCreditNoteDialog` (`invoices`)
- **Ubicación:** `src/features/invoices/components/invoice-detail/CreateCreditNoteDialog.tsx:48-71`
- **Defecto e impacto en usuario:** `<Label>Motivo *</Label>` y `<Label>Referencia interna *</Label>` carecen de `htmlFor` emparejado con `id` en `<SelectTrigger>` (línea 51) e `<Input>` (línea 66). Los lectores de pantalla no anuncian el nombre del campo y hacer clic en la etiqueta no enfoca el control.
- **Solución recomendada:** Vincular ambos pares con `useId()` mediante `htmlFor` / `id`.

#### [UI-04] Selector "Nuevo estatus" sin etiqueta programática en `BookingActionDialogs`
- **Componente / Módulo:** `BookingActionDialogs` (`bookings`)
- **Ubicación:** `src/features/bookings/components/BookingActionDialogs.tsx:42-51`
- **Defecto e impacto en usuario:** "Nuevo estatus" se renderiza como un `<p>` (línea 43), dejando `<SelectTrigger>` (línea 45) sin etiqueta accesible; los lectores de pantalla escuchan un combobox sin nombre.
- **Solución recomendada:** Usar `<Label htmlFor={id}>` asociado al `id={id}` de `<SelectTrigger>`.

#### [UI-05] Posible doble envío al cambiar estatus de reserva en `BookingStatusChangeDialog`
- **Componente / Módulo:** `BookingActionDialogs` & `BookingActions` (`bookings`)
- **Ubicación:** `src/features/bookings/components/BookingActionDialogs.tsx:22-74`, `src/features/bookings/components/BookingActions.tsx:202-212`
- **Defecto e impacto en usuario:** `BookingStatusChangeDialog` no recibe `isPending`; el `<FormDialog>` no se bloquea y `<Button onClick={onConfirm}>` (línea 68) permanece habilitado mientras la mutación está en curso, permitiendo envíos duplicados.
- **Solución recomendada:** Pasar `isPending` desde la mutación hacia `<FormDialog isPending={isPending}>` y deshabilitar los botones de confirmar y cancelar mientras esté pendiente.

#### [UI-06] Selector de ventana de días sin nombre accesible en conciliación bancaria
- **Componente / Módulo:** `BankMatchCandidateList` (`bank-reconciliation`)
- **Ubicación:** `src/features/bank-reconciliation/components/BankMatchCandidateList.tsx:74-80`
- **Defecto e impacto en usuario:** El `<SelectTrigger>` de ventana de días (línea 78) no tiene `aria-label` ni `<Label>` (a diferencia del `<Input>` de búsqueda adyacente en la línea 71), impidiendo que usuarios de lectores de pantalla identifiquen su propósito.
- **Solución recomendada:** Agregar `aria-label="Ventana de días para buscar candidatos"`.

#### [UI-07] Campos de búsqueda en CRM sin nombre accesible (`aria-label` o `<Label>`)
- **Componente / Módulo:** `CRMToolbar` & `CRMClosedPage` (`crm`)
- **Ubicación:** `src/features/crm/components/CRMToolbar.tsx:130-135`, `src/features/crm/pages/CRMClosedPage.tsx:39-44`
- **Defecto e impacto en usuario:** Los `<Input>` de búsqueda dependen únicamente de `placeholder` sin `aria-label` ni `<Label>`, dejando sin nombre accesible el control para lectores de pantalla.
- **Solución recomendada:** Añadir `aria-label` descriptivo (o migrar a `FiltersToolbar.Search`).

---

### Severidad P3 — Baja

#### [UI-08] Campo de notas en formulario de factura sin etiqueta accesible
- **Componente / Módulo:** `InvoiceForm` / `InvoiceNotesCard` (`invoices`)
- **Ubicación:** `src/features/invoices/pages/InvoiceForm.tsx:102-109`
- **Defecto e impacto en usuario:** El `<Textarea>` de `InvoiceNotesCard` carece de `<FormLabel>` o `aria-label`, por lo que los lectores de pantalla no anuncian su etiqueta.
- **Solución recomendada:** Añadir `aria-label="Notas"` o `<FormLabel className="sr-only">Notas</FormLabel>`.

#### [UI-09] Selector de cuenta bancaria sin `<Label htmlFor>` y con ancho fijo en pantallas estrechas
- **Componente / Módulo:** `BankReconciliationPage` (`bank-reconciliation`)
- **Ubicación:** `src/features/bank-reconciliation/pages/BankReconciliationPage.tsx:96-98`
- **Defecto e impacto en usuario:** Usa `<span>Cuenta:</span>` en lugar de `<Label htmlFor>` sobre `<SelectTrigger className="w-64">`, careciendo de asociación programática y usando un ancho fijo `w-64` en móviles.
- **Solución recomendada:** Usar `<Label htmlFor={id}>`, asignar `id` a `<SelectTrigger>` y aplicar `w-full sm:w-64`.

---

## 5. Plan de Remediación Priorizado

### Fase 1: Críticos y Quick Wins (P1)
- **Objetivo:** Desbloquear flujos fiscales/operativos, corregir integridad de métricas/caché y resolver barreras P1 de teclado y móvil.
- **Acciones:**
  1. **`FIN-01` (Invoices / REP):** Bloquear `exchange_rate = 1` en pagos no-MXN dentro de `useRecordPaymentForm.ts` y habilitar la edición controlada de `exchange_rate` en `EditPaymentDialog.tsx`.
  2. **`OPS-03` (CRM):** Corregir la serialización de `closedAt` con `fromZonedTime(..., APP_CONFIG.TIMEZONE).toISOString()` en `CloseWonDialog.tsx`.
  3. **`OPS-02` (Fleet):** Añadir `forkliftKeys.all` a `invalidateKeys` en `useUpdateForklift` (quick win de 1 línea).
  4. **`OPS-01` (Maintenance):** Implementar `cancelQueries` + snapshot/rollback en `onError` y retirar el `notifyError` duplicado en `useMaintenanceKanban.ts`.
  5. **`UI-01` & `UI-02` (CRM / Platform):** Convertir la insignia de cotización en `<Link>`/`<button>` accesible (`ProspectCardParts.tsx`) y agregar contenedor `flex flex-col` + `min-h-0 flex-1 overflow-y-auto` al `<SheetContent>` móvil (`PlatformLayout.tsx`).

### Fase 2: Estabilidad, Caché y Workflows (P2)
- **Objetivo:** Cerrar brechas de RBAC, redirecciones de sesión, validaciones de fechas y coherencia de caché entre módulos.
- **Acciones:**
  1. **Seguridad y Rutas (`CORE-01`, `CORE-02`, `CORE-03`):** Restringir mutaciones y auto-clasificación en `FeedbackDetailSheet.tsx` a `Feedback: full`; preservar `${pathname}${search}` en redirecciones de `PlatformGuard.tsx` y `sessionExpiry.ts`; enrutar expiraciones de `/portal/*` a `/portal/login` y respetar `?redirect=` en `PortalLogin.tsx`.
  2. **Finanzas y Reportes (`FIN-02`, `FIN-03`, `FIN-04`):** Alinear validación de fecha de pago en calendario Monterrey en `EditPaymentDialog.tsx`; añadir invalidaciones de flujo/KPIs/reportes en `useReviewPaymentIntent.ts`; derivar `selectedYear` sin `setState` en render en `useStatementTotals.ts`.
  3. **Operaciones (`OPS-04`, `OPS-05`, `OPS-06`):** Completar invalidaciones en `useGenerateRecurringMaintenance.ts` y `useCreateDelivery` (cuando `status === "completed"`); parsear fechas con `parseDateLocal`/`parseISO` en `useQuoteDetailData.ts`.

### Fase 3: Pulido UI/UX, Accesibilidad y Deuda Menor (P2–P3)
- **Objetivo:** Completar conformidad de accesibilidad en formularios/toolbars y resolver incidencias menores de almacenamiento, precisión y paginación.
- **Acciones:**
  1. **Accesibilidad y Bloqueo de UI (`UI-03` a `UI-09`):** Asociar etiquetas `htmlFor`/`id` (`CreateCreditNoteDialog`, `BookingActionDialogs`, `BankReconciliationPage`), añadir `aria-label` (`BankMatchCandidateList`, `CRMToolbar`, `CRMClosedPage`, `InvoiceForm`), propagar `isPending` en `BookingStatusChangeDialog` y hacer responsivo el selector de cuenta (`w-full sm:w-64`).
  2. **Limpieza y Precisión P3 (`CORE-04`, `CORE-05`, `FIN-05`, `FIN-06`, `FIN-07`, `FIN-08`):** Sincronizar filtros con `useSearchParams()` en Platform Center; prevenir bucle `/login?redirect=/login`; unificar `differenceInCalendarDays` en `AgingReport.tsx`; limpiar XMLs descartados/cancelados en `SupplierBillFormDialog.tsx`; usar `sumMoney` en `reconciliationExport.ts`; y consultar proveedor por `rfc` en `useImportSupplierBillCfdi.ts`.

---

## 6. Alcance y rigor de verificación

### Resumen de módulos auditados
La auditoría cubrió el código fuente activo del ERP en `src/features/` y sus funciones de respaldo en `supabase/functions/`, agrupado en cuatro frentes principales:
- **Finanzas, Fiscal y Contabilidad:** `invoices`, `accounts-payable`, `bank-reconciliation`, `cash-flow`, `reports`, `suppliers`, y Edge Functions asociadas (`stamp-cfdi`, `cancel-cfdi`, `stamp-credit-note`, `cancel-credit-note`, `stamp-payment-complement`, `cancel-payment-complement`, `generate-recurring-invoices`, `process-cfdi-retry-queue`, `refresh-cancellation-status`, `reconcile-stamping-invoices`, `facturapi-webhook`, `validate-supplier-rep`).
- **Operaciones y Comercial:** `fleet`, `bookings`, `quotes`, `contracts`, `crm`, `customers`, `deliveries`, `returns`, `damage`, `maintenance`, `availability`, `calendar`, `inventory`, `operations`, `dashboard`.
- **Plataforma, Seguridad y Núcleo:** `auth`, `portal`, `platform`, `users`, `company-settings`, `audit`, `feedback`, `changelog`, `help`, `qa`, `system`.
- **UI/UX transversal:** componentes compartidos (`src/components/ui/`), layouts, diálogos de acción, barras de filtros y soporte de teclado/lectores de pantalla/viewports móviles.

### Nota de verificación (`audit-verifier`)
- Todos los **28 hallazgos** reportados en las rondas de auditoría fueron contrastados directamente contra los archivos fuente en `c:\Repos\Liftgo` y las reglas de `AGENTS.md`.
- **Hallazgos descartados / falsos positivos:** **0**. Ningún hallazgo entró en conflicto con las guardas intencionales documentadas en `AGENTS.md`.
- **Hallazgos verificados por severidad:** P0 (`0/0`), P1 (`6/6`), P2 (`14/14`), P3 (`8/8`).
- **Ajustes y precisiones documentadas durante la verificación:**
  - En **`FIN-06`** (`SupplierBillFormDialog.tsx:82-107`), además del cierre/cancelación del diálogo, se confirmó que `handleClear` (líneas 82-100) también omite invocar `discardImportedCfdiXml`.
  - En **`FIN-08`** (`useImportSupplierBillCfdi.ts`), se precisó la referencia exacta en líneas `94,116`.
