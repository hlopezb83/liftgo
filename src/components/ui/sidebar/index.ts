/**
 * Barrel del primitivo Sidebar (shadcn) — partido en módulos ≤150 LOC.
 *
 * Mantiene la API pública intacta: cualquier consumer que importe desde
 * `@/components/ui/sidebar` sigue resolviendo aquí sin cambios.
 */
export { SidebarProvider, useSidebar } from "./context";
export { Sidebar, SidebarTrigger } from "./Sidebar";
export {
  SidebarHeader,
  SidebarFooter,
  SidebarContent,
} from "./SidebarSections";
export {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarGroupContent,
} from "./SidebarGroup";
export {
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
  SidebarMenuBadge,
} from "./SidebarMenu";
