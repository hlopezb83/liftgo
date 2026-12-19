/**
 * Hook cross-cutting de documentos adjuntos.
 *
 * Vive en `src/hooks/` (no en `features/documents/`) porque no existe un
 * dominio "documentos" con UI propia: es un servicio de attachments
 * consumido por múltiples features — damage, suppliers, fleet
 * (DocumentAttachments), forms (DragDropImageUploader). Migrarlo a un
 * feature implicaría dependencias cruzadas que la matriz ESLint prohíbe.
 *
 * Auditado en v6 (P1-3): confirmado como cross-cutting genuino.
 */
import { useQuery } from "@tanstack/react-query";
import { useEntityMutation } from "@/hooks/useEntityMutation";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { captureOperationalError } from "@/lib/observability/captureOperationalError";
import { documentsQueries } from "@/lib/query/documentsQueries";
import { documentsKeys, extractStoragePath, type DocumentsFilter } from "@/lib/query/documentsQueryKeys";
import { organizationStoragePath, organizationStoragePathForSession } from "@/lib/storage/organizationPath";
import { notifyError } from "@/lib/ui/appFeedback";

const STALE_BATCH_MESSAGE = "La carga pertenece a una ficha o sesión que ya no está activa.";
const DEFAULT_BATCH_CONCURRENCY = 3;

export interface UploadDocumentsBatchInput {
  files: File[];
  entityType: string;
  entityId: string;
  /** The owning upload batch can become stale after navigation or sign-out. */
  shouldContinue?: () => boolean;
  /** Suppresses error toast when the caller summarizes batch failures. */
  silent?: boolean;
  concurrency?: number;
}

interface UploadedDocumentItem {
  file: File;
  document: Tables<"documents">;
}

interface FailedDocumentItem {
  file: File;
  error: unknown;
}

export interface UploadDocumentsBatchResult {
  uploaded: UploadedDocumentItem[];
  failed: FailedDocumentItem[];
}

function assertUploadActive(shouldContinue?: () => boolean) {
  if (shouldContinue && !shouldContinue()) {
    throw new Error(STALE_BATCH_MESSAGE);
  }
}

function buildDocumentRelativePath(entityType: string, entityId: string, file: File) {
  // Supabase Storage rechaza claves fuera de [a-zA-Z0-9!\-_.*'()/]. Los XML
  // CFDI y PDFs de proveedores suelen traer espacios, acentos y ñ, lo que
  // provocaba "Invalid key". Se conserva el file.name original en la fila
  // documents; sólo se sanea el path físico.
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  // Varios archivos pueden subir en el mismo milisegundo y compartir nombre.
  // Un identificador por subida evita colisiones entre cargas paralelas.
  return `${entityType}/${entityId}/${Date.now()}_${crypto.randomUUID()}_${safeName}`;
}

async function rollbackStorageObjects(paths: string[]) {
  if (paths.length === 0) return;
  try {
    const removeRes = await supabase.storage.from("documents").remove(paths);
    if (removeRes?.error) {
      captureOperationalError(removeRes.error, { phase: "mutation" });
    }
  } catch (rollbackError) {
    captureOperationalError(rollbackError, { phase: "mutation" });
  }
}

async function runWithConcurrency<T, R>(
  items: readonly T[],
  concurrency: number,
  worker: (item: T) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let nextIndex = 0;
  const workerCount = Math.max(1, Math.min(concurrency, items.length));
  await Promise.all(
    Array.from({ length: workerCount }, async () => {
      while (nextIndex < items.length) {
        const index = nextIndex++;
        results[index] = await worker(items[index]);
      }
    }),
  );
  return results;
}

type StorageUploadOutcome =
  | { status: "uploaded"; file: File; filePath: string; storedUrl: string }
  | { status: "failed"; file: File; error: unknown }
  | { status: "aborted" };

async function uploadBatchFilesToStorage(
  files: File[],
  entityType: string,
  entityId: string,
  organizationId: string,
  concurrency: number,
  shouldContinue?: () => boolean,
): Promise<StorageUploadOutcome[]> {
  return runWithConcurrency(files, concurrency, async (file): Promise<StorageUploadOutcome> => {
    if (shouldContinue && !shouldContinue()) return { status: "aborted" };
    const relativePath = buildDocumentRelativePath(entityType, entityId, file);
    const filePath = organizationStoragePath(organizationId, relativePath);
    const { error: uploadError } = await supabase.storage.from("documents").upload(filePath, file);
    if (uploadError) return { status: "failed", file, error: uploadError };
    return { status: "uploaded", file, filePath, storedUrl: `documents/${filePath}` };
  });
}

async function persistUploadedDocumentsBatch({
  uploaded,
  failed,
  entityType,
  entityId,
  shouldContinue,
}: {
  uploaded: Extract<StorageUploadOutcome, { status: "uploaded" }>[];
  failed: FailedDocumentItem[];
  entityType: string;
  entityId: string;
  shouldContinue?: () => boolean;
}): Promise<UploadDocumentsBatchResult> {
  try {
    assertUploadActive(shouldContinue);
    // BL-35: registrar autor del upload (columna migrada a UUID FK a auth.users).
    const { data: { user } } = await supabase.auth.getUser();
    assertUploadActive(shouldContinue);

    const rows = uploaded.map(({ file, storedUrl }) => ({
      entity_type: entityType,
      entity_id: entityId,
      file_name: file.name,
      file_url: storedUrl,
      file_size: file.size,
      mime_type: file.type,
      uploaded_by: user?.id ?? null,
    }));
    const { data, error } = await supabase.from("documents").insert(rows).select();
    if (error) throw error;

    return {
      uploaded: uploaded.map((item, index) => ({
        file: item.file,
        document: data[index],
      })),
      failed,
    };
  } catch (error) {
    // BL-36: rollback de los archivos en Storage si el lote DB falla o se cancela.
    await rollbackStorageObjects(uploaded.map((item) => item.filePath));
    if (shouldContinue && !shouldContinue()) throw error;
    return {
      uploaded: [],
      failed: [...failed, ...uploaded.map((item) => ({ file: item.file, error }))],
    };
  }
}

function documentInvalidationKeys(entityType?: string | null) {
  return [
    documentsKeys.all,
    ...(entityType === "damage_record" ? [["damage_photo_counts"] as const] : []),
  ];
}

export function useDocuments(entityType: string, entityId: string | undefined) {
  const filter: DocumentsFilter = { entityType, entityId };
  return useQuery({
    ...documentsQueries.list(filter),
    enabled: !!entityId,
  });
}

export function useUploadDocument() {
  return useEntityMutation({
    mutationFn: async ({
      file,
      entityType,
      entityId,
      shouldContinue,
    }: {
      file: File;
      entityType: string;
      entityId: string;
      /** The owning upload batch can become stale after navigation or sign-out. */
      shouldContinue?: () => boolean;
      /** Suppresses per-file error toast when the caller summarizes batch failures. */
      silent?: boolean;
    }) => {
      assertUploadActive(shouldContinue);
      const relativePath = buildDocumentRelativePath(entityType, entityId, file);
      const filePath = await organizationStoragePathForSession(
        supabase,
        relativePath,
      );
      assertUploadActive(shouldContinue);
      const { error: uploadError } = await supabase.storage
        .from("documents")
        .upload(filePath, file);
      if (uploadError) throw uploadError;

      // Store the storage path as file_url (relative). Signed URLs are generated on read.
      const storedUrl = `documents/${filePath}`;

      try {
        assertUploadActive(shouldContinue);
        // BL-35: registrar autor del upload (columna migrada a UUID FK a auth.users).
        const { data: { user } } = await supabase.auth.getUser();
        assertUploadActive(shouldContinue);

        const { data, error } = await supabase
          .from("documents")
          .insert({
            entity_type: entityType,
            entity_id: entityId,
            file_name: file.name,
            file_url: storedUrl,
            file_size: file.size,
            mime_type: file.type,
            uploaded_by: user?.id ?? null,
          })
          .select()
          .single();
        if (error) throw error;
        // Once INSERT succeeds, it must not become a retryable upload failure.
        return data;
      } catch (error) {
        // BL-36: rollback del archivo en Storage si la fila no se pudo crear.
        // Sin esto, quedan objetos huérfanos ocupando espacio sin fila que los
        // referencie.
        await rollbackStorageObjects([filePath]);
        throw error;
      }
    },
    invalidateKeysFn: (_document, vars) => documentInvalidationKeys(vars.entityType),
    errorTitle: "Error al subir el documento",
    onError: (_error, vars) => Boolean(vars.silent || (vars.shouldContinue && !vars.shouldContinue())),
  });
}

export function useUploadDocumentsBatch() {
  return useEntityMutation<UploadDocumentsBatchInput, UploadDocumentsBatchResult>({
    mutationFn: async ({
      files,
      entityType,
      entityId,
      shouldContinue,
      concurrency = DEFAULT_BATCH_CONCURRENCY,
    }) => {
      assertUploadActive(shouldContinue);
      if (files.length === 0) return { uploaded: [], failed: [] };

      const { data: organizationId, error: orgError } = await supabase.rpc("current_organization_id");
      if (orgError || !organizationId) {
        throw new Error(
          orgError?.message ?? "No se pudo resolver la organización activa para guardar el archivo.",
        );
      }
      assertUploadActive(shouldContinue);

      const outcomes = await uploadBatchFilesToStorage(
        files, entityType, entityId, organizationId, concurrency, shouldContinue,
      );
      const uploaded = outcomes.filter((o): o is Extract<StorageUploadOutcome, { status: "uploaded" }> => o.status === "uploaded");
      const failed = outcomes
        .filter((o): o is Extract<StorageUploadOutcome, { status: "failed" }> => o.status === "failed")
        .map(({ file, error }) => ({ file, error }));

      if (outcomes.some((o) => o.status === "aborted") || (shouldContinue && !shouldContinue())) {
        await rollbackStorageObjects(uploaded.map((item) => item.filePath));
        throw new Error(STALE_BATCH_MESSAGE);
      }
      if (uploaded.length === 0) return { uploaded: [], failed };

      return persistUploadedDocumentsBatch({ uploaded, failed, entityType, entityId, shouldContinue });
    },
    invalidateKeysFn: (result, vars) => (
      result.uploaded.length > 0 ? documentInvalidationKeys(vars.entityType) : []
    ),
    errorTitle: "Error al subir el documento",
    onSuccess: (result, vars) => {
      if (!vars.silent && result.failed.length > 0) {
        notifyError({ title: "Error al subir el documento", error: result.failed[0].error });
      }
    },
    onError: (_error, vars) => Boolean(vars.silent || (vars.shouldContinue && !vars.shouldContinue())),
  });
}


export function useDeleteDocument() {
  return useEntityMutation({
    mutationFn: async (id: string) => {
      const { data: doc, error: metadataError } = await supabase
        .from("documents")
        .select("file_url, entity_type")
        .eq("id", id)
        .maybeSingle();
      if (metadataError) throw metadataError;
      const path = doc?.file_url ? extractStoragePath(doc.file_url) : null;
      // FIX-FE-03: borrar primero la fila DB. Antes se borraba el objeto de
      // Storage primero: si el DELETE fallaba, la fila viva quedaba apuntando
      // a un objeto inexistente (documento roto en la UI).
      const { error } = await supabase.from("documents").delete().eq("id", id);
      if (error) throw error;
      // Best-effort: si el remove falla queda un objeto huérfano en el bucket
      // (recuperable/purgable), no una referencia rota visible al usuario.
      if (path) {
        const { error: storageError } = await supabase.storage.from("documents").remove([path]);
        if (storageError) {
          captureOperationalError(storageError, {
            phase: "storage_cleanup",
            errorCode: "INTERNAL_ERROR",
          });
        }
      }
      return doc?.entity_type;
    },
    invalidateKeysFn: (entityType) => documentInvalidationKeys(entityType),
    errorTitle: "Error al eliminar el documento",
  });
}
