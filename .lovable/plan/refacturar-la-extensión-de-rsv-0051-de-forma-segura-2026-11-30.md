# Refacturar la extensión de RSV-0051 de forma segura

## Objetivo
Liberar la extensión para crear una nueva factura después de la cancelación definitiva, sin modificar los CFDI anteriores ni las fechas operativas de la reserva.

## Situación verificada
- RSV-0051 está confirmada del **6 al 26 de noviembre de 2026**.
- Su extensión conserva el fin histórico del **30 de noviembre**, con fin anterior del **15 de noviembre**.
- FAC-0158 está **cancelada**, con cancelación **aceptada**, pero continúa asignada a la extensión y conserva `billed_at`.
- La tarjeta determina «Facturada» por la existencia del vínculo, sin consultar el estado fiscal.
- La protección actual de base de datos impide cambiar ese vínculo incluso después de la cancelación. El guardado también rechaza extensiones ya facturadas: cambiar únicamente la tarjeta no resuelve el problema.

## Cambios propuestos
1. **Liberación administrativa controlada.** Permitir liberar el vínculo de cobro únicamente cuando se compruebe en la base de datos la cancelación definitiva. Conservar FAC-0158 intacta, sus vínculos con la reserva y una evidencia durable de su relación con la extensión antes de limpiar `invoice_id` y `billed_at`.
2. **Trazabilidad y permisos.** Exigir sesión, empresa y permiso administrativo verificados. Registrar quién libera la extensión, cuándo, el motivo y la factura anterior. No desactivar protecciones ni permitir liberación con cancelación pendiente o incierta.
3. **Tarjeta de extensiones.** Mostrar «Factura cancelada» y conservar acceso a la factura anterior. Tras la liberación, mostrar el estado pendiente y habilitar «Facturar extensión» según los permisos existentes. Ante fallo de lectura del estado, mantener el bloqueo.
4. **Periodo correcto.** Para RSV-0051, proponer **16–26 de noviembre de 2026**, no hasta el día 30. Conservar las fechas históricas de la extensión; limitar el nuevo cobro a la fecha final vigente de la reserva y calcular el importe con sus tarifas, sin inventar un monto.
5. **Nueva factura sin duplicados.** Reservar la extensión de forma atómica al guardar el borrador; bloquear una segunda reserva concurrente y cualquier traslape con facturas vigentes. Mantener el flujo existente de revisión y timbrado: no emitir automáticamente.

## Detalles técnicos
- Preparar una migración acotada para la liberación auditada y adaptar las guardas afectadas: bloqueo del vínculo, reserva de borrador, validación de periodo y asignación al emitir.
- Revisar los mecanismos de auditoría existentes antes de decidir dónde guardar el historial. La evidencia debe permitir seguir consultando la factura anterior después de refacturar.
- Usar una operación transaccional con bloqueos y revalidación de estado fiscal, empresa y permisos; no ejecutar un UPDATE aislado ni modificar el estado SAT para liberar el cobro.
- La implementación no cambiará automáticamente todas las extensiones históricas ni liberará ninguna cuya cancelación esté pendiente. La primera liberación será explícita para RSV-0051.

## Validación y entrega
- Pruebas puntuales: cancelación aceptada permite liberar; pendiente o incierta bloquea; factura vigente bloquea; usuario o empresa no autorizados bloquean; historial permanece; doble borrador concurrente bloquea; periodo 16–26 y nunca 16–30 para este caso.
- Probar SQL solamente en PostgreSQL efímero, nunca con escrituras de prueba en producción.
- Verificar tarjeta y prellenado en Preview sin guardar ni timbrar documentos reales.
- Actualizar changelog, documentación y metadatos con el mecanismo canónico. La validación completa queda en GitHub Actions.
- Presentar la migración y evidencia antes de aplicarla o efectuar la liberación real. No publicar, desplegar ni emitir CFDI como parte de la preparación.

## Resultado esperado
RSV-0051 podrá volver a facturar los días aplicables de su extensión, conservando el historial de FAC-0158. Cancelar un comprobante seguirá sin cambiar las fechas operativas de la reserva: se reemplaza el comprobante, no la bitácora del equipo.
