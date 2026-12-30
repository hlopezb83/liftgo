import { Suspense, type ReactNode } from "react";
import { RoleGuard } from "@/layouts/RoleGuard";
import { PageFallback } from "./RouteSkeletons";

interface Props {
  module: string;
  minAccess?: "read" | "full";
  children: ReactNode;
}

export function GuardedPage({ module, minAccess, children }: Props) {
  return (
    <RoleGuard module={module} minAccess={minAccess}>
      <Suspense fallback={<PageFallback />}>{children}</Suspense>
    </RoleGuard>
  );
}
