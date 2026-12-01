import { fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { PlatformLayout } from "../components/PlatformLayout";

vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ user: { id: "op-1", email: "op@example.com" }, signOut: vi.fn() }),
}));
vi.mock("@/features/changelog", () => ({
  useCurrentVersion: () => "1.0.0",
}));
vi.mock("../hooks/usePlatformAccess", () => ({
  usePlatformCapabilities: () => ({
    access: { isOperator: true, profile: "root", revision: "1", capabilities: ["organizations.read"] },
  }),
  canAccessPlatformRoute: () => true,
}));
vi.mock("@/lib/router-compat", () => ({
  useLocation: () => ({ pathname: "/platform" }),
}));
vi.mock("@/lib/router-compat-ui", () => ({
  Link: ({ to, children, ...props }: { to: string; children: ReactNode; className?: string }) => (
    <a href={to} {...props}>{children}</a>
  ),
  Outlet: () => <div>Outlet</div>,
}));

describe("PlatformLayout mobile navigation sheet", () => {
  it("renders SheetContent with flex flex-col and scrollable navigation wrapper", () => {
    render(<PlatformLayout />);

    fireEvent.click(screen.getByRole("button", { name: "Abrir navegación" }));

    const dialog = screen.getByRole("dialog");
    expect(dialog.className).toContain("flex");
    expect(dialog.className).toContain("flex-col");

    const navs = screen.getAllByRole("navigation", { name: "Centro de Plataforma" });
    const mobileNav = navs.find((nav) => dialog.contains(nav));
    expect(mobileNav).toBeDefined();
    expect(mobileNav?.parentElement?.className).toContain("min-h-0");
    expect(mobileNav?.parentElement?.className).toContain("flex-1");
    expect(mobileNav?.parentElement?.className).toContain("overflow-y-auto");
  });
});
