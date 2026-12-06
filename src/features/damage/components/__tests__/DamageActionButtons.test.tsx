import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { describeBusinessBlock } from "@/lib/rules/businessBlocks";
import { DamageActionButtons } from "../DamageActionButtons";

const baseProps = {
  permissions: {
    canManageDamage: true,
    canChargeDamage: true,
    canArchive: false,
    canCharge: false,
  },
  blocks: {
    costMissing: false,
  },
  pending: {
    creatingWorkOrder: false,
    updating: false,
    archiving: false,
  },
  actions: {
    onCreateWorkOrder: vi.fn(),
    onMarkRepaired: vi.fn(),
    onCreateInvoice: vi.fn(),
    onArchive: vi.fn(),
  },
};

describe("DamageActionButtons", () => {
  it("mecánica debe iniciar una OT antes de marcar reparado y no puede archivar", () => {
    render(
      <DamageActionButtons
        status="reported"
        {...baseProps}
        permissions={{ ...baseProps.permissions, canMarkReportedRepaired: false, showArchive: false }}
      />,
    );
    expect(screen.getByRole("button", { name: /^reparar$/i })).toBeEnabled();
    expect(screen.queryByRole("button", { name: /marcar reparado/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /archivar/i })).not.toBeInTheDocument();
  });

  it("mecánica puede completar la reparación cuando existe la OT", () => {
    render(
      <DamageActionButtons
        status="in_repair"
        {...baseProps}
        permissions={{ ...baseProps.permissions, canMarkReportedRepaired: false, showArchive: false }}
      />,
    );
    expect(screen.getByRole("button", { name: /marcar reparado/i })).toBeEnabled();
  });
  // F6: reported → repaired ya no es un callejón sin salida (antes solo
  // se ofrecía "Marcar reparado" en in_repair).
  it("muestra 'Marcar reparado' en status reported", () => {
    render(<DamageActionButtons status="reported" {...baseProps} />);
    expect(screen.getByRole("button", { name: /marcar reparado/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /reparar/i })).toBeInTheDocument();
  });

  it("muestra 'Marcar reparado' en status in_repair (comportamiento previo intacto)", () => {
    render(<DamageActionButtons status="in_repair" {...baseProps} />);
    expect(screen.getByRole("button", { name: /marcar reparado/i })).toBeInTheDocument();
  });

  it("no muestra 'Marcar reparado' en status repaired ni invoiced", () => {
    render(<DamageActionButtons status="repaired" {...baseProps} />);
    expect(screen.queryByRole("button", { name: /marcar reparado/i })).not.toBeInTheDocument();
  });

  it("permite cerrar la reparación de una fila histórica ya facturada", () => {
    render(
      <DamageActionButtons
        status="invoiced"
        {...baseProps}
        permissions={{ ...baseProps.permissions, needsRepairCompletion: true }}
      />,
    );
    expect(screen.getByRole("button", { name: /marcar reparado/i })).toBeInTheDocument();
  });
});

describe("DamageActionButtons · archivar bloqueado", () => {
  it("mantiene 'Archivar' visible y deshabilitada con el bloqueo de negocio", () => {
    const onArchive = vi.fn();
    render(
      <DamageActionButtons
        status="reported"
        {...baseProps}
        actions={{ ...baseProps.actions, onArchive }}
        blocks={{ ...baseProps.blocks, archiveBlock: describeBusinessBlock("damage_not_repaired") }}
      />,
    );
    const archive = screen.getByRole("button", { name: /archivar/i });
    expect(archive).toHaveAttribute("aria-disabled", "true");
  });
});
