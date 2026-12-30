import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { GuardedPage } from "@/app-routes/GuardedPage";

const RolePermissionsPage = lazy(() => import("@/features/users/pages/RolePermissionsPage"));

export const Route = createFileRoute("/_main/users/permissions")({
  component: () => <GuardedPage module="Gestión de Usuarios"><RolePermissionsPage /></GuardedPage>,
});
