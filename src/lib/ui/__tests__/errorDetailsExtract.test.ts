import { describe, expect, it } from "vitest";
import { ERROR_CODES } from "@/lib/domain/errorCatalog";
import { deriveErrorCode, extractErrorDetails } from "../errorDetailsExtract";

describe("errorDetailsExtract", () => {
  it("extracts details from strings, ZodError, Response, Error with cause/context, and Postgrest objects", () => {
    expect(extractErrorDetails("Fallo simple")).toEqual({ message: "Fallo simple" });
    expect(extractErrorDetails(123)).toEqual({ message: "Error desconocido" });

    const zodErr = {
      name: "ZodError",
      issues: [{ path: ["items", 0, "price"], message: "Debe ser positivo", code: "too_small" }],
    };
    expect(extractErrorDetails(zodErr)).toEqual({
      name: "ZodError",
      message: "Validación fallida",
      validationErrors: [{ path: "items.0.price", message: "Debe ser positivo", code: "too_small" }],
    });

    const resp = new Response("fail", { status: 502, statusText: "Bad Gateway" });
    expect(extractErrorDetails(resp)).toEqual({ message: "HTTP 502 Bad Gateway", status: 502 });

    const errWithCause = Object.assign(new Error("Wrapped"), {
      cause: zodErr,
      context: new Response("", { status: 429 }),
      code: "P0001",
    });
    const extracted = extractErrorDetails(errWithCause);
    expect(extracted.code).toBe("P0001");
    expect(extracted.status).toBe(429);
    expect(extracted.validationErrors).toHaveLength(1);

    expect(extractErrorDetails({ message: "dup", code: "23505", details: "Key exists", hint: null })).toEqual({
      message: "dup",
      code: "23505",
      details: "Key exists",
      hint: undefined,
    });
  });

  it("derives catalog error codes across validation, Postgres, HTTP, and domain messages", () => {
    expect(deriveErrorCode({ name: "ZodError", issues: [{ path: ["a"], message: "req", code: "custom" }] })).toBe(
      ERROR_CODES.VALIDATION_FAILED,
    );
    expect(deriveErrorCode({ message: "dup", code: "23505" })).toBe(ERROR_CODES.DB_UNIQUE_VIOLATION);
    expect(deriveErrorCode({ message: "fk", code: "23503" })).toBe(ERROR_CODES.DB_FOREIGN_KEY);
    expect(deriveErrorCode({ message: "rls", code: "42501" })).toBe(ERROR_CODES.DB_PERMISSION_DENIED);
    expect(deriveErrorCode({ message: "regla de negocio", code: "P0001" })).toBe(ERROR_CODES.VALIDATION_FAILED);
    expect(deriveErrorCode({ message: "violates row-level security" })).toBe(ERROR_CODES.DB_PERMISSION_DENIED);
    expect(deriveErrorCode(new Response("", { status: 401 }))).toBe(ERROR_CODES.AUTH_REQUIRED);
    expect(deriveErrorCode(new Response("", { status: 403 }))).toBe(ERROR_CODES.DB_PERMISSION_DENIED);
    expect(deriveErrorCode(new Response("", { status: 404 }))).toBe(ERROR_CODES.NOT_FOUND);
    expect(deriveErrorCode(new Response("", { status: 429 }))).toBe(ERROR_CODES.RATE_LIMITED);
    expect(deriveErrorCode(new Response("", { status: 503 }))).toBe(ERROR_CODES.INTERNAL_ERROR);
    expect(deriveErrorCode("Failed to fetch")).toBe(ERROR_CODES.NETWORK_ERROR);
    expect(deriveErrorCode("El equipo ya está reservado")).toBe(ERROR_CODES.BOOKING_OVERLAP);
    expect(deriveErrorCode("No se puede timbrar a Público en general")).toBe(ERROR_CODES.QUOTE_GENERIC_CUSTOMER);
    expect(deriveErrorCode("Error Facturapi sandbox")).toBe(ERROR_CODES.CFDI_FACTURAPI_ERROR);
    expect(deriveErrorCode("Otro error")).toBe(ERROR_CODES.UNKNOWN);
  });
});
