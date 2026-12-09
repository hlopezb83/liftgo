import { act, renderHook } from "@testing-library/react";
import { useForm } from "react-hook-form";
import { describe, expect, it } from "vitest";
import { applySupplierCsfPatch, mapSupplierCsfData } from "../applySupplierCsfPatch";
import { emptySupplierFormData, type SupplierFormData } from "../supplierFormSchema";

describe("importación de CSF de proveedor", () => {
  it("mapSupplierCsfData extrae campos fiscales y cae a razon_social y representante_legal", () => {
    expect(
      mapSupplierCsfData({
        razon_social: "EQUIPOS INDUSTRIALES SA",
        rfc: "EIN010101AB1",
        regimen_fiscal: "601",
        address: "Av. Reforma 100",
        representante_legal: "María López",
      }),
    ).toEqual({
      name: "EQUIPOS INDUSTRIALES SA",
      rfc: "EIN010101AB1",
      regimen_fiscal: "601",
      address: "Av. Reforma 100",
      contact_person: "María López",
    });

    expect(mapSupplierCsfData({ name: "Nombre Directo", razon_social: "Otro" })).toEqual({
      name: "Nombre Directo",
    });
    expect(mapSupplierCsfData({})).toEqual({});
  });

  it("marca los campos importados como cambios por guardar", () => {
    const { result } = renderHook(() => useForm<SupplierFormData>({ defaultValues: emptySupplierFormData }));
    expect(result.current.formState.isDirty).toBe(false);
    act(() => applySupplierCsfPatch(result.current, { name: "HYVA de México", rfc: "HME123456ABC" }));
    expect(result.current.getValues("name")).toBe("HYVA de México");
    expect(result.current.formState.isDirty).toBe(true);
  });
});
