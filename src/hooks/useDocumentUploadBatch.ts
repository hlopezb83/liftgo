import { useLayoutEffect, useRef, useState } from "react";
import { useUploadDocumentsBatch, type UploadDocumentsBatchResult } from "@/hooks/useDocuments";
import { getErrorMessage } from "@/lib/errors";
import { countLabel } from "@/lib/format/countLabel";
import { notifySuccess } from "@/lib/ui/appFeedback";

type FailedUpload = { file: File; message: string };

/** Owned by a keyed attachment panel: changing entity/identity discards its retry queue. */
export function useDocumentUploadBatch(entityType: string, entityId: string, enabled: boolean) {
  const uploadBatch = useUploadDocumentsBatch();
  const mounted = useRef(false);
  const batch = useRef({ pending: false, failed: [] as FailedUpload[] });
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState<FailedUpload[]>([]);
  useLayoutEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const run = async (files: File[]) => {
    if (!enabled || !mounted.current || batch.current.pending || files.length === 0) return;
    batch.current.pending = true;
    setPending(true);
    const shouldContinue = () => mounted.current;
    let result: UploadDocumentsBatchResult;
    try {
      result = await uploadBatch.mutateAsync({
        files,
        entityType,
        entityId,
        shouldContinue,
        silent: true,
      });
    } catch (error) {
      if (!shouldContinue()) return;
      const failures = files.map((file) => ({ file, message: getErrorMessage(error) }));
      batch.current = { pending: false, failed: failures };
      setFailed(failures);
      setPending(false);
      return;
    }
    if (!shouldContinue()) return;
    const failures: FailedUpload[] = result.failed.map(({ file, error }) => ({
      file,
      message: getErrorMessage(error),
    }));
    batch.current = { pending: false, failed: failures };
    setFailed(failures);
    setPending(false);
    const completed = result.uploaded.length;
    if (completed > 0) notifySuccess(countLabel(completed, "archivo subido", "archivos subidos"));
  };

  return {
    pending, failed,
    uploadFiles: (files: File[]) => batch.current.failed.length === 0 ? run(files) : Promise.resolve(),
    retryFailed: () => run(batch.current.failed.map(({ file }) => file)),
    discardFailed: () => {
      if (batch.current.pending) return;
      batch.current.failed = [];
      setFailed([]);
    },
  };
}
