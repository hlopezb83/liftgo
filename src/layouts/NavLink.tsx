import { useLocation } from "@/lib/router-compat";
import { Link } from "@/lib/router-compat-ui";
import { cn } from "@/lib/utils";
import type { ComponentProps, Ref } from "react";

interface NavLinkCompatProps extends Omit<ComponentProps<typeof Link>, "className"> {
  className?: string;
  activeClassName?: string;
  /** Conservado por compatibilidad de llamada; TanStack no expone isPending aquí. */
  pendingClassName?: string;
  /** react-router: activo sólo en match exacto (sin subrutas). */
  end?: boolean;
  ref?: Ref<HTMLAnchorElement>;
}

const NavLink = ({
  className,
  activeClassName,
  pendingClassName: _pendingClassName,
  end,
  to,
  ref,
  ...props
}: NavLinkCompatProps) => {
  const { pathname } = useLocation();
  const path = to.split(/[?#]/)[0] || "/";
  const exact = path === "/" || !!end;
  const isActive = exact
    ? pathname === path
    : pathname === path || pathname.startsWith(`${path}/`);
  return (
    <Link
      ref={ref}
      to={to}
      // TS-05: el estado activo NATIVO de TanStack (aria-current="page") debe
      // seguir la misma regla que el estilo. Sin esto, en
      // /invoices/reconciliation tanto «Facturas» como «Conciliación CFDI»
      // quedaban con aria-current. `includeSearch: false` mantiene activas las
      // URLs con filtros dentro de su sección.
      activeOptions={{ exact, includeSearch: false }}
      className={cn(
        "transition-[color,background-color,border-color] duration-150",
        className,
        isActive && "border-l-2 border-primary pl-1",
        isActive && activeClassName,
      )}
      {...props}
    />
  );
};

NavLink.displayName = "NavLink";

export { NavLink };
