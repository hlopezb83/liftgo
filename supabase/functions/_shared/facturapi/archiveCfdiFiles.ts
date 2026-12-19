import { organizationStoragePath } from "../storagePath.ts";
import type { SupabaseLike } from "../types.ts";

const CFDI_BUCKET = "cfdi-files";

export interface ArchiveCfdiFilesParams {
  supabase: SupabaseLike;
  downloadXml: () => Promise<string>;
  downloadPdf: () => Promise<Uint8Array>;
  organizationIdRaw: unknown;
  /** Path relative to `<org>/` without extension (e.g. `<invoiceId>/<uuid>`). */
  basePath: string;
  logTag: string;
  logContext: Record<string, unknown>;
  formatError?: (err: unknown) => unknown;
  onArchiveError?: (error: unknown, stage: string) => void;
}

export async function archiveCfdiFiles(
  params: ArchiveCfdiFilesParams,
): Promise<{
  cfdiXml: string | null;
  xmlPath: string | null;
  pdfPath: string | null;
}> {
  const {
    supabase,
    downloadXml,
    downloadPdf,
    organizationIdRaw,
    basePath,
    logTag,
    logContext,
    formatError = (e: unknown) => (e instanceof Error ? e.message : String(e)),
    onArchiveError,
  } = params;

  const archiveXml = async (): Promise<{
    cfdiXml: string | null;
    xmlPath: string | null;
  }> => {
    let cfdiXml: string | null = null;
    let xmlPath: string | null = null;
    try {
      cfdiXml = await downloadXml();
      const path = organizationStoragePath(
        organizationIdRaw,
        `${basePath}.xml`,
      );
      const { error: upErr } = await supabase.storage
        .from(CFDI_BUCKET)
        .upload(path, new Blob([cfdiXml], { type: "application/xml" }), {
          contentType: "application/xml",
          upsert: true,
        });
      if (!upErr) xmlPath = path;
      else {
        onArchiveError?.(upErr, "post_stamp_archive");
        console.error(`${logTag} archive xml upload failed`, {
          ...logContext,
          err: upErr,
        });
      }
    } catch (err) {
      onArchiveError?.(err, "post_stamp_archive");
      console.error(`${logTag} archive xml failed`, {
        ...logContext,
        err: formatError(err),
      });
    }
    return { cfdiXml, xmlPath };
  };

  const archivePdf = async (): Promise<string | null> => {
    try {
      const pdfBytes = await downloadPdf();
      const path = organizationStoragePath(
        organizationIdRaw,
        `${basePath}.pdf`,
      );
      const { error: upErr } = await supabase.storage
        .from(CFDI_BUCKET)
        .upload(path, pdfBytes, {
          contentType: "application/pdf",
          upsert: true,
        });
      if (!upErr) return path;
      onArchiveError?.(upErr, "post_stamp_archive");
      console.error(`${logTag} archive pdf upload failed`, {
        ...logContext,
        err: upErr,
      });
    } catch (err) {
      onArchiveError?.(err, "post_stamp_archive");
      console.error(`${logTag} archive pdf failed`, {
        ...logContext,
        err: formatError(err),
      });
    }
    return null;
  };

  const [{ cfdiXml, xmlPath }, pdfPath] = await Promise.all([
    archiveXml(),
    archivePdf(),
  ]);
  return { cfdiXml, xmlPath, pdfPath };
}
