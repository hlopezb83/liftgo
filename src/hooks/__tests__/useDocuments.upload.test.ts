/**
 * BL-35 / BL-36 · useUploadDocument
 *
 *  - BL-35: la fila `documents` debe registrar `uploaded_by` con el user.id
 *           actual para conservar trazabilidad del autor del archivo.
 *  - BL-36: si el INSERT falla después de que el archivo ya subió al bucket,
 *           el objeto debe eliminarse para no dejar archivos huérfanos.
 */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import { createElement, type ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const uploadMock = vi.fn();
const removeMock = vi.fn();
const insertMock = vi.fn();
const getUserMock = vi.fn();
const currentOrganizationMock = vi.fn();
const captureOperationalErrorMock = vi.fn();

vi.mock("@/lib/observability/captureOperationalError", () => ({
  captureOperationalError: (...args: unknown[]) => captureOperationalErrorMock(...args),
  markOperationalErrorSuppressed: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: { getUser: (...args: unknown[]) => getUserMock(...args) },
    rpc: (...args: unknown[]) => currentOrganizationMock(...args),
    storage: {
      from: () => ({
        upload: (...args: unknown[]) => uploadMock(...args),
        remove: (...args: unknown[]) => removeMock(...args),
      }),
    },
    from: () => ({
      insert: (row: unknown) => {
        insertMock(row);
        const results = insertMock.mock.results;
        const last = results[results.length - 1]?.value;
        return {
          select: () => Object.assign(Promise.resolve(last), { single: () => last }),
        };
      },
    }),

  },
}));

import { useUploadDocument, useUploadDocumentsBatch } from "@/hooks/useDocuments";

function wrapper({ children }: { children: ReactNode }) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return createElement(QueryClientProvider, { client: qc }, children);
}

const USER_ID = "11111111-1111-1111-1111-111111111111";
const ORGANIZATION_ID = "2f3d0e7a-9b8c-4a56-8a22-41d9e8f0c123";

beforeEach(() => {
  uploadMock.mockReset();
  removeMock.mockReset();
  insertMock.mockReset();
  getUserMock.mockReset();
  currentOrganizationMock.mockReset();
  captureOperationalErrorMock.mockReset();
  getUserMock.mockResolvedValue({ data: { user: { id: USER_ID } } });
  currentOrganizationMock.mockResolvedValue({
    data: ORGANIZATION_ID,
    error: null,
  });
});

describe("useUploadDocument · BL-35/BL-36", () => {
  it("BL-35: inserta uploaded_by con el auth user actual", async () => {
    uploadMock.mockResolvedValue({ error: null });
    insertMock.mockReturnValue({ data: { id: "d1" }, error: null });

    const { result } = renderHook(() => useUploadDocument(), { wrapper });
    const file = new File(["x"], "orden.pdf", { type: "application/pdf" });
    await result.current.mutateAsync({
      file,
      entityType: "supplier",
      entityId: "s-1",
    });

    await waitFor(() => expect(insertMock).toHaveBeenCalledTimes(1));
    const row = insertMock.mock.calls[0][0] as { uploaded_by: string };
    expect(row.uploaded_by).toBe(USER_ID);
    expect(removeMock).not.toHaveBeenCalled();
  });

  it("BL-36: si el INSERT falla, elimina el archivo del bucket (sin huérfanos)", async () => {
    uploadMock.mockResolvedValue({ error: null });
    insertMock.mockReturnValue({
      data: null,
      error: { code: "23505", message: "duplicate" },
    });

    const { result } = renderHook(() => useUploadDocument(), { wrapper });
    const file = new File(["x"], "cfdi.xml", { type: "text/xml" });
    await expect(
      result.current.mutateAsync({
        file,
        entityType: "supplier",
        entityId: "s-1",
      }),
    ).rejects.toBeTruthy();

    expect(uploadMock).toHaveBeenCalledTimes(1);
    expect(removeMock).toHaveBeenCalledTimes(1);
    const removedPaths = removeMock.mock.calls[0][0] as string[];
    expect(removedPaths[0]).toMatch(
      new RegExp(`^${ORGANIZATION_ID}/supplier/s-1/\\d+_[0-9a-f-]{36}_cfdi\\.xml$`),
    );
  });

  it("usa rutas distintas al subir en paralelo archivos con el mismo nombre", async () => {
    uploadMock.mockResolvedValue({ error: null });
    insertMock.mockReturnValue({ data: { id: "d1" }, error: null });

    const { result } = renderHook(() => useUploadDocument(), { wrapper });
    const file = new File(["x"], "foto.jpg", { type: "image/jpeg" });
    await Promise.all([
      result.current.mutateAsync({ file, entityType: "return_inspection", entityId: "r-1" }),
      result.current.mutateAsync({ file, entityType: "return_inspection", entityId: "r-1" }),
    ]);

    const paths = uploadMock.mock.calls.map(([path]) => path as string);
    expect(paths).toHaveLength(2);
    expect(new Set(paths).size).toBe(2);
    expect(paths[0]).toContain(`${ORGANIZATION_ID}/return_inspection/r-1/`);
    expect(paths[1]).toContain(`${ORGANIZATION_ID}/return_inspection/r-1/`);
  });

  it("no llama a remove si el upload al bucket falla", async () => {
    uploadMock.mockResolvedValue({ error: { message: "denied" } });

    const { result } = renderHook(() => useUploadDocument(), { wrapper });
    const file = new File(["x"], "a.pdf", { type: "application/pdf" });
    await expect(
      result.current.mutateAsync({
        file,
        entityType: "forklift",
        entityId: "f-1",
      }),
    ).rejects.toBeTruthy();

    expect(insertMock).not.toHaveBeenCalled();
    expect(removeMock).not.toHaveBeenCalled();
  });

  it("no inicia Storage si cambia el contexto mientras resuelve la organización", async () => {
    let current = true;
    currentOrganizationMock.mockImplementation(async () => { current = false; return { data: ORGANIZATION_ID, error: null }; });
    const { result } = renderHook(() => useUploadDocument(), { wrapper });
    await expect(result.current.mutateAsync({ file: new File(["x"], "a.pdf"), entityType: "forklift",
      entityId: "f-1", shouldContinue: () => current })).rejects.toThrow("ya no está activa");
    expect(uploadMock).not.toHaveBeenCalled();
    expect(insertMock).not.toHaveBeenCalled();
  });

  it("no inicia trabajo para una ficha que ya no está activa", async () => {
    const { result } = renderHook(() => useUploadDocument(), { wrapper });
    await expect(result.current.mutateAsync({ file: new File(["x"], "a.pdf"), entityType: "forklift",
      entityId: "f-1", shouldContinue: () => false })).rejects.toThrow("ya no está activa");
    expect(currentOrganizationMock).not.toHaveBeenCalled();
    expect(uploadMock).not.toHaveBeenCalled();
  });

  it("no transforma un INSERT confirmado en fallo reintentable si cambia el contexto después", async () => {
    let current = true;
    uploadMock.mockResolvedValue({ error: null });
    insertMock.mockImplementation(() => { current = false; return { data: { id: "confirmed" }, error: null }; });
    const { result } = renderHook(() => useUploadDocument(), { wrapper });
    await expect(result.current.mutateAsync({ file: new File(["x"], "a.pdf"), entityType: "forklift",
      entityId: "f-1", shouldContinue: () => current })).resolves.toEqual({ id: "confirmed" });
    expect(removeMock).not.toHaveBeenCalled();
  });

  it.each(["upload", "user"])("limpia el objeto y evita INSERT si cambia el contexto tras %s", async phase => {
    let current = true;
    uploadMock.mockImplementation(async () => { if (phase === "upload") current = false; return { error: null }; });
    getUserMock.mockImplementation(async () => { current = false; return { data: { user: { id: USER_ID } } }; });
    removeMock.mockResolvedValue({ error: null });
    const { result } = renderHook(() => useUploadDocument(), { wrapper });
    await expect(result.current.mutateAsync({ file: new File(["x"], "a.pdf"), entityType: "forklift",
      entityId: "f-1", shouldContinue: () => current })).rejects.toThrow("ya no está activa");
    expect(removeMock).toHaveBeenCalledOnce();
    expect(insertMock).not.toHaveBeenCalled();
  });

  it("reporta el fallo de rollback en Storage con captureOperationalError sin ocultar el error original", async () => {
    const dbError = { code: "23505", message: "duplicate" };
    const rollbackError = new Error("storage remove failed");
    uploadMock.mockResolvedValue({ error: null });
    insertMock.mockReturnValue({ data: null, error: dbError });
    removeMock.mockRejectedValueOnce(rollbackError);

    const { result } = renderHook(() => useUploadDocument(), { wrapper });
    await expect(
      result.current.mutateAsync({
        file: new File(["x"], "cfdi.xml", { type: "text/xml" }),
        entityType: "supplier",
        entityId: "s-1",
      }),
    ).rejects.toEqual(dbError);

    expect(captureOperationalErrorMock).toHaveBeenCalledWith(rollbackError, { phase: "mutation" });
  });
});

describe("useUploadDocumentsBatch", () => {
  it("resuelve org y usuario una vez, limita concurrencia en Storage y hace un solo INSERT en lote", async () => {
    let activeUploads = 0;
    let maxConcurrent = 0;
    uploadMock.mockImplementation(async () => {
      activeUploads += 1;
      maxConcurrent = Math.max(maxConcurrent, activeUploads);
      await new Promise((res) => setTimeout(res, 10));
      activeUploads -= 1;
      return { error: null };
    });
    insertMock.mockReturnValue({
      data: [{ id: "d1" }, { id: "d2" }, { id: "d3" }, { id: "d4" }, { id: "d5" }],
      error: null,
    });

    const files = Array.from({ length: 5 }, (_, i) => new File(["x"], `f${i}.pdf`, { type: "application/pdf" }));
    const { result } = renderHook(() => useUploadDocumentsBatch(), { wrapper });
    const res = await result.current.mutateAsync({
      files,
      entityType: "forklift",
      entityId: "f-1",
      concurrency: 2,
      silent: true,
    });

    expect(currentOrganizationMock).toHaveBeenCalledTimes(1);
    expect(getUserMock).toHaveBeenCalledTimes(1);
    expect(maxConcurrent).toBeLessThanOrEqual(2);
    expect(insertMock).toHaveBeenCalledTimes(1);
    expect(insertMock.mock.calls[0][0]).toHaveLength(5);
    expect(res.uploaded).toHaveLength(5);
    expect(res.failed).toHaveLength(0);
  });

  it("revierte los objetos subidos si el INSERT en lote falla y captura error si rollback falla", async () => {
    const dbError = new Error("batch insert failed");
    const rollbackErr = { message: "remove failed" };
    uploadMock.mockResolvedValue({ error: null });
    insertMock.mockReturnValue({ data: null, error: dbError });
    removeMock.mockResolvedValue({ error: rollbackErr });

    const files = [new File(["a"], "a.pdf"), new File(["b"], "b.pdf")];
    const { result } = renderHook(() => useUploadDocumentsBatch(), { wrapper });
    const res = await result.current.mutateAsync({
      files,
      entityType: "damage_record",
      entityId: "dmg-1",
      silent: true,
    });

    expect(res.uploaded).toHaveLength(0);
    expect(res.failed).toHaveLength(2);
    expect(removeMock).toHaveBeenCalledTimes(1);
    expect(removeMock.mock.calls[0][0]).toHaveLength(2);
    expect(captureOperationalErrorMock).toHaveBeenCalledWith(rollbackErr, { phase: "mutation" });
  });
});
