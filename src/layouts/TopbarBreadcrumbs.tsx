import { Link, useLocation } from "@tanstack/react-router";
import { ChevronRightIcon, HomeIcon } from "@/components/icons";
import { useBreadcrumbEntityLabel } from "@/layouts/hooks/useBreadcrumbEntityLabel";

// Etiquetas de segmentos comunes (es-MX). Si no está en el mapa se capitaliza el slug.
const SEGMENT_LABELS: Record<string, string> = {
  "": "Inicio",
  fleet: "Equipos",
  bookings: "Reservas",
  calendar: "Calendario",
  deliveries: "Entregas",
  returns: "Devoluciones",
  pending: "Devoluciones pendientes",
  damage: "Daños",
  maintenance: "Mantenimiento",
  inventory: "Refacciones",
  crm: "CRM",
  customers: "Clientes",
  "validacion-sat": "Validación SAT",
  quotes: "Cotizaciones",
  contracts: "Contratos",
  invoices: "Facturas",
  reconciliation: "Conciliación",
  expenses: "Gastos",
  reports: "Reportes",
  "income-statement": "Estado de resultados",
  mrr: "Métricas de renta",
  suppliers: "Proveedores",
  activity: "Actividad",
  audit: "Bitácora",
  users: "Usuarios",
  "role-permissions": "Permisos",
  changelog: "Historial de cambios",
  help: "Ayuda",
  settings: "Configuración",
  organizations: "Empresas",
  catalogs: "Catálogo compartido LiftGo",
  operations: "Operaciones",
  company: "Datos fiscales",
  "cuentas-por-pagar": "Facturas de proveedor",
  "cuentas-bancarias": "Cuentas bancarias",
  "conciliacion-bancaria": "Conciliación bancaria",
  "flujo-de-caja": "Flujo de caja",
  "mis-reportes": "Mis reportes",
  leaderboard: "Ranking",
  feedback: "Gestión de reportes",
  permissions: "Permisos",
  historial: "Historial",
  cerrados: "Cerrados",
  antiguedad: "Antigüedad",
  new: "Nuevo",
  edit: "Editar",
};

function labelFor(seg: string): string {
  if (seg in SEGMENT_LABELS) return SEGMENT_LABELS[seg];
  // IDs largos / UUIDs / números → usar #abreviado
  if (/^[0-9a-f-]{20,}$/i.test(seg) || /^\d+$/.test(seg)) {
    return `#${seg.slice(0, 6)}`;
  }
  return seg.charAt(0).toUpperCase() + seg.slice(1).replace(/-/g, " ");
}

export function TopbarBreadcrumbs() {
  const pathname = useLocation({ select: (location) => location.pathname });
  const segments = pathname.split("/").filter(Boolean);
  const { targetSegment, label: entityLabel, isLoading: loadingLabel } = useBreadcrumbEntityLabel(pathname);

  // Inicio sólo
  if (segments.length === 0) {
    return (
      <nav aria-label="Ruta" className="flex items-center text-sm text-muted-foreground">
        <HomeIcon className="h-3.5 w-3.5" />
        <span className="ml-1.5 font-medium text-foreground">Panel</span>
      </nav>
    );
  }

  const crumbs = segments.map((seg, i) => {
    const path = "/" + segments.slice(0, i + 1).join("/");
    const isLast = i === segments.length - 1;
    let label = labelFor(seg);
    if (seg === targetSegment) {
      if (entityLabel) label = entityLabel;
      else if (loadingLabel) label = "…";
    }
    return { label, path, isLast };
  });

  // v7.184 (Lote C · C5): en móvil colapsamos crumbs intermedios para dejar
  // sólo Home > … > último, evitando pelea con FeedbackFab + GlobalSearch en
  // el header sticky (h-12).
  const lastIndex = crumbs.length - 1;
  const hasIntermediate = crumbs.length > 1;
  return (
    <nav aria-label="Ruta" className="flex items-center gap-1 text-sm text-muted-foreground min-w-0 overflow-x-clip">
      {/* R6-FE-09: target táctil ≥44px (antes 38px con touch:p-3). */}
      <Link to="/" className="rounded-sm hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring transition-colors flex items-center justify-center shrink-0 touch:min-h-11 touch:min-w-11 touch:-m-3" aria-label="Inicio">
        <HomeIcon className="h-3.5 w-3.5" />
      </Link>
      {hasIntermediate && (
        <span className="flex items-center gap-1 sm:hidden shrink-0" aria-hidden="true">
          <ChevronRightIcon className="h-3.5 w-3.5 opacity-50" />
          <span className="opacity-60">…</span>
        </span>
      )}
      {crumbs.map((c, i) => {
        const isLast = i === lastIndex;
        const hideOnMobile = !isLast && hasIntermediate;
        return (
          <span key={c.path} className={`items-center gap-1 min-w-0 ${hideOnMobile ? "hidden sm:flex" : "flex"}`}>
            <ChevronRightIcon className="h-3.5 w-3.5 shrink-0 opacity-50" />
            {isLast ? (
              <span className="font-medium text-foreground truncate">{c.label}</span>
            ) : (
              <Link to={c.path} className="rounded-sm hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring transition-colors truncate touch:min-h-11 touch:inline-flex touch:items-center">
                {c.label}
              </Link>
            )}
          </span>
        );
      })}
    </nav>
  );
}
