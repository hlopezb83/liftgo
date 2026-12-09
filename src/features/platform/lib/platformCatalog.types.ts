import { z } from "zod";

export type SerializableValue =
  | string
  | number
  | boolean
  | null
  | SerializableValue[]
  | { [key: string]: SerializableValue };

export interface PlatformEquipmentModelRow {
  id: string;
  manufacturer: string;
  model: string;
  capacity_kg: number | null;
  mast_height_m: number | null;
  fuel_type: string | null;
  specifications: { [key: string]: SerializableValue };
  image_url: string | null;
  spec_sheet_url: string | null;
  is_active: boolean;
  organization_count: number;
  created_at: string;
  updated_at: string;
}

export interface EquipmentModelCatalogInput {
  id?: string;
  expected_updated_at?: string;
  manufacturer: string;
  model: string;
  capacity_kg?: number | null;
  mast_height_m?: number | null;
  fuel_type?: string | null;
  specifications?: { [key: string]: SerializableValue };
  image_url?: string | null;
  spec_sheet_url?: string | null;
}

export interface SetEquipmentModelCatalogActiveInput {
  id: string;
  active: boolean;
}

export interface PlatformPartCatalogRow {
  id: string;
  sku: string;
  name: string;
  description: string | null;
  manufacturer: string | null;
  oem_numbers: string[];
  category: string | null;
  unit_of_measure: string;
  image_url: string | null;
  is_active: boolean;
  equipment_model_ids: string[];
  organization_count: number;
  created_at: string;
  updated_at: string;
}

export interface PartCatalogInput {
  id?: string;
  expected_updated_at?: string;
  sku: string;
  name: string;
  description?: string | null;
  manufacturer?: string | null;
  oem_numbers?: string[];
  category?: string | null;
  unit_of_measure?: string;
  image_url?: string | null;
  equipment_model_ids?: string[];
}

export interface SetPartCatalogActiveInput {
  id: string;
  active: boolean;
}

const serializableValueSchema: z.ZodType<SerializableValue> = z.lazy(() =>
  z.union([
    z.string(),
    z.number(),
    z.boolean(),
    z.null(),
    z.array(serializableValueSchema),
    z.record(z.string(), serializableValueSchema),
  ]),
);

export const equipmentModelIdInputSchema = z.object({
  id: z.uuid("Identificador de modelo inválido"),
});

export const equipmentModelCatalogInputSchema = z
  .object({
    id: z.uuid("Identificador de modelo inválido").optional(),
    expected_updated_at: z.string().optional(),
    manufacturer: z.string().trim().min(1, "Fabricante y modelo son obligatorios"),
    model: z.string().trim().min(1, "Fabricante y modelo son obligatorios"),
    capacity_kg: z.number().finite().positive("La capacidad debe ser mayor que cero").nullable().optional(),
    mast_height_m: z.number().finite().positive("La altura de mástil debe ser mayor que cero").nullable().optional(),
    fuel_type: z.string().nullable().optional(),
    specifications: z.record(z.string(), serializableValueSchema).optional(),
    image_url: z.string().nullable().optional(),
    spec_sheet_url: z.string().nullable().optional(),
  })
  .refine(
    (data) => !data.id || Boolean(data.expected_updated_at && Number.isFinite(Date.parse(data.expected_updated_at))),
    "Actualiza el catálogo antes de editar el modelo",
  );

export const setEquipmentModelCatalogActiveInputSchema = z.object({
  id: z.uuid("Datos de modelo inválidos"),
  active: z.boolean("Datos de modelo inválidos"),
});

export const partCatalogIdInputSchema = z.object({
  id: z.uuid("Identificador de SKU inválido"),
});

export const partCatalogInputSchema = z
  .object({
    id: z.uuid("Identificador de SKU inválido").optional(),
    expected_updated_at: z.string().optional(),
    sku: z.string().trim().min(1, "SKU y nombre son obligatorios"),
    name: z.string().trim().min(1, "SKU y nombre son obligatorios"),
    description: z.string().nullable().optional(),
    manufacturer: z.string().nullable().optional(),
    oem_numbers: z.array(z.string()).optional(),
    category: z.string().nullable().optional(),
    unit_of_measure: z.string().trim().min(1, "La unidad de medida es obligatoria").optional(),
    image_url: z.string().nullable().optional(),
    equipment_model_ids: z.array(z.uuid("Modelo compatible inválido")).optional(),
  })
  .refine((data) => Boolean(data.unit_of_measure?.trim()), "La unidad de medida es obligatoria")
  .refine(
    (data) => !data.id || Boolean(data.expected_updated_at && Number.isFinite(Date.parse(data.expected_updated_at))),
    "Actualiza el catálogo antes de editar el SKU",
  );

export const setPartCatalogActiveInputSchema = z.object({
  id: z.uuid("Datos de SKU inválidos"),
  active: z.boolean("Datos de SKU inválidos"),
});
