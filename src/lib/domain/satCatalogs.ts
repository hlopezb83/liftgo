import { REGIMEN_FISCAL_CATALOG } from "@/lib/fiscal/regimenFiscal";

/** SAT CFDI 4.0 catalog constants for dropdown menus */

export const REGIMEN_FISCAL: readonly { readonly code: string; readonly label: string }[] =
  REGIMEN_FISCAL_CATALOG.map(({ code, label }) => ({ code, label }));


export const USO_CFDI = [
  { code: "G01", label: "G01 - Adquisición de mercancías" },
  { code: "G02", label: "G02 - Devoluciones, descuentos o bonificaciones" },
  { code: "G03", label: "G03 - Gastos en general" },
  { code: "I01", label: "I01 - Construcciones" },
  { code: "I02", label: "I02 - Mobiliario y equipo de oficina" },
  { code: "I03", label: "I03 - Equipo de transporte" },
  { code: "I04", label: "I04 - Equipo de cómputo" },
  { code: "I08", label: "I08 - Otra maquinaria y equipo" },
  { code: "P01", label: "P01 - Por definir" },
  { code: "S01", label: "S01 - Sin efectos fiscales" },
  { code: "CP01", label: "CP01 - Pagos" },
] as const;

export const FORMA_PAGO = [
  { code: "01", label: "01 - Efectivo" },
  { code: "02", label: "02 - Cheque nominativo" },
  { code: "03", label: "03 - Transferencia electrónica de fondos" },
  { code: "04", label: "04 - Tarjeta de crédito" },
  { code: "05", label: "05 - Monedero electrónico" },
  { code: "06", label: "06 - Dinero electrónico" },
  { code: "28", label: "28 - Tarjeta de débito" },
  { code: "29", label: "29 - Tarjeta de servicios" },
  { code: "99", label: "99 - Por definir" },
] as const;

export const METODO_PAGO = [
  { code: "PUE", label: "PUE - Pago en una sola exhibición" },
  { code: "PPD", label: "PPD - Pago en parcialidades o diferido" },
] as const;

export const MONEDA = [
  { code: "MXN", label: "MXN - Peso Mexicano" },
  { code: "USD", label: "USD - Dólar Americano" },
  { code: "EUR", label: "EUR - Euro" },
] as const;

/** Common SAT product/service codes verified against c_ClaveProdServ; choices only, never automatic defaults. 24101602/24101603 are goods, for equipment sale lines only. */
export const CLAVE_PROD_SERV = [
  { code: "78121604", label: "78121604 - Servicio de arriendo o leasing de montacargas" },
  { code: "78181500", label: "78181500 - Servicios de mantenimiento y reparación de vehículos" },
  { code: "81141601", label: "81141601 - Logística" },
  { code: "24101602", label: "24101602 - Montacargas" },
  { code: "24101603", label: "24101603 - Elevadores forklift" },
] as const;

export const CLAVE_UNIDAD = [
  { code: "E48", label: "E48 - Unidad de servicio" },
  { code: "DAY", label: "DAY - Día" },
  { code: "WEE", label: "WEE - Semana" },
  { code: "MON", label: "MON - Mes" },
  { code: "HUR", label: "HUR - Hora" },
  { code: "ACT", label: "ACT - Actividad" },
  { code: "H87", label: "H87 - Pieza" },
] as const;

export const CANCELLATION_REASONS = [
  { code: "01", label: "01 - Comprobante emitido con errores con relación" },
  { code: "02", label: "02 - Comprobante emitido con errores sin relación" },
  { code: "03", label: "03 - No se llevó a cabo la operación" },
  { code: "04", label: "04 - Operación nominativa relacionada en la factura global" },
] as const;
