import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { GuardedPage } from "@/app-routes/GuardedPage";

const UserManagementPage = lazy(() => import("@/features/users/pages/UserManagementPage"));

export const Route = createFileRoute("/_main/users/")({
  component: () => <GuardedPage module="Gestión de Usuarios"><UserManagementPage /></GuardedPage>,
});
