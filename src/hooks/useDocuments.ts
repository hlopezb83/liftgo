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
import { supabase } from "@/integrations/supabase/client";
import { useEntityMutation } from "@/lib/hooks/useEntityMutation";
import { documentsQueries } from "@/lib/query/documentsQueries";
import { documentsKeys, extractStoragePath, type DocumentsFilter } from "@/lib/query/documentsQueryKeys";
import { organizationStoragePathForSession } from "@/lib/storage/organizationPath";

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
      const assertCurrent = () => {
        if (shouldContinue && !shouldContinue()) throw new Error("La carga pertenece a una ficha o sesión que ya no está activa.");
      };
      assertCurrent();
      // Supabase Storage rechaza claves fuera de [a-zA-Z0-9!\-_.*'()/]. Los XML
      // CFDI y PDFs de proveedores suelen traer espacios, acentos y ñ, lo que
      // provocaba "Invalid key". Se conserva el file.name original en la fila
      // documents; sólo se sanea el path físico.
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
      // Varios archivos pueden subir en el mismo milisegundo y compartir nombre.
      // Un identificador por subida evita colisiones entre cargas paralelas.
      const relativePath = `${entityType}/${entityId}/${Date.now()}_${crypto.randomUUID()}_${safeName}`;
      const filePath = await organizationStoragePathForSession(
        supabase,
        relativePath,
      );
      assertCurrent();
      const { error: uploadError } = await supabase.storage
        .from("documents")
        .upload(filePath, file);
      if (uploadError) throw uploadError;

      // Store the storage path as file_url (relative). Signed URLs are generated on read.
      const storedUrl = `documents/${filePath}`;

      try {
        assertCurrent();
        // BL-35: registrar autor del upload (columna migrada a UUID FK a auth.users).
        const { data: { user } } = await supabase.auth.getUser();
        assertCurrent();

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
        try { await supabase.storage.from("documents").remove([filePath]); }
        catch { /* Preserve the original failure if best-effort cleanup fails. */ }
        throw error;
      }
    },
    invalidateKeysFn: (_document, vars) => documentInvalidationKeys(vars.entityType),
    errorTitle: "Error al subir el documento",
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
          console.warn("[useDeleteDocument] Fila eliminada pero el objeto quedó huérfano:", path, storageError);
        }
      }
      return doc?.entity_type;
    },
    invalidateKeysFn: (entityType) => documentInvalidationKeys(entityType),
    errorTitle: "Error al eliminar el documento",
  });
}
