import { useCallback, useEffect, useRef, useState } from "react";
import { useDropzone } from "react-dropzone";
import { UploadIcon, X, SpinnerIcon, ImageIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { useUploadDocument } from "@/hooks/useDocuments";
import { countLabel } from "@/lib/format/countLabel";
import { notifyError, notifySuccess } from "@/lib/ui/appFeedback";
import { cn } from "@/lib/utils";

interface DragDropImageUploaderProps {
  entityType: string;
  entityId: string;
  maxFiles?: number;
  className?: string;
}

interface Preview { id: string; file: File; url: string }

function notifyTooManyFiles(maxFiles: number) {
  notifyError({
    error: new Error("max_files"),
    title: `Sólo se pueden adjuntar ${maxFiles} fotos`,
    description: "Se descartaron las fotos excedentes.",
    severity: "warning",
  });
}

function notifyRejectedDrop(maxFiles: number) {
  notifyError({
    error: new Error("drop_rejected"),
    title: "Archivo no válido o límite excedido",
    description: `Adjunta imágenes PNG, JPG, WEBP o HEIC (máx. ${maxFiles}).`,
    severity: "warning",
  });
}

export function DragDropImageUploader({ entityType, entityId, maxFiles = 10, className }: DragDropImageUploaderProps) {
  const uploadDoc = useUploadDocument();
  const [uploading, setUploading] = useState(false);
  const [previews, setPreviews] = useState<Preview[]>([]);
  // Ref espejo: revoca sólo al desmontar (si el usuario cierra sin subir).
  const previewsRef = useRef<Preview[]>([]);
  useEffect(() => {
    previewsRef.current = previews;
  }, [previews]);
  useEffect(() => () => {
    previewsRef.current.forEach((p) => URL.revokeObjectURL(p.url));
  }, []);

  const onDrop = useCallback((acceptedFiles: File[]) => {
    const room = Math.max(maxFiles - previewsRef.current.length, 0);
    const accepted = acceptedFiles.slice(0, room);
    if (acceptedFiles.length > room) notifyTooManyFiles(maxFiles);
    if (accepted.length === 0) return;
    const added = accepted.map((file) => ({
      id: `${file.name}-${file.lastModified}-${crypto.randomUUID()}`,
      file,
      url: URL.createObjectURL(file),
    }));
    setPreviews((prev) => [...prev, ...added]);
  }, [maxFiles]);

  const onDropRejected = useCallback(() => {
    notifyRejectedDrop(maxFiles);
  }, [maxFiles]);

  const { getRootProps, getInputProps, isDragActive, isDragReject } = useDropzone({
    onDropAccepted: onDrop,
    onDropRejected,
    accept: { "image/*": [".png", ".jpg", ".jpeg", ".webp", ".heic"] },
    maxFiles,
    multiple: true,
    // M-19a: no aceptar más fotos mientras hay una subida en curso.
    disabled: uploading,
  });

  const removePreview = (index: number) => {
    setPreviews((prev) => {
      const removed = prev[index];
      if (removed) URL.revokeObjectURL(removed.url);
      return prev.filter((_, i) => i !== index);
    });
  };


  const handleUploadAll = async () => {
    if (previews.length === 0) return;
    setUploading(true);
    // Snapshot: el estado puede cambiar mientras las subidas están en vuelo.
    const targets = previews;
    try {
      // R7 · Deuda: uploads en paralelo (antes serial) para reducir latencia
      // percibida al subir varias evidencias a la vez.
      // M-19b: `allSettled` — antes un solo fallo abortaba el batch y, como
      // las exitosas no se removían, reintentar las DUPLICABA en el servidor.
      // Ahora solo se remueven (y se revoca su objectURL) las subidas con
      // éxito; las fallidas se conservan para reintento.
      const results = await Promise.allSettled(
        targets.map(({ file }) => uploadDoc.mutateAsync({ file, entityType, entityId, silent: true })),
      );
      const succeededIds = new Set(
        targets.filter((_, i) => results[i].status === "fulfilled").map((p) => p.id),
      );
      const failedCount = results.length - succeededIds.size;

      setPreviews((prev) =>
        prev.filter((p) => {
          if (succeededIds.has(p.id)) {
            URL.revokeObjectURL(p.url);
            return false;
          }
          return true;
        }),
      );

      if (failedCount === 0) {
        notifySuccess(countLabel(targets.length, "foto subida", "fotos subidas"));
      } else {
        // GUI-FE-11e (G-MEC-04): mensaje genérico en español (sin el texto
        // técnico crudo del storage/edge function) + severidad warning.
        const firstError = results.find((r) => r.status === "rejected");
        notifyError({
          error: firstError && firstError.status === "rejected" ? firstError.reason : new Error("upload_failed"),
          title: "No se pudieron subir las fotos",
          description: `${failedCount === 1 ? "1 foto falló y se conserva" : `${failedCount} fotos fallaron y se conservan`} abajo para reintentar. Revisa tu conexión; si el problema continúa, intenta con fotos más ligeras.`,
          severity: "warning",
        });
      }
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className={cn("space-y-3", className)}>
      <div
        {...getRootProps()}
        aria-busy={uploading || undefined}
        className={cn(
          "border-2 border-dashed rounded-lg p-6 text-center cursor-pointer transition-colors ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
          uploading && "pointer-events-none opacity-60 cursor-not-allowed",
          isDragReject
            ? "border-destructive bg-destructive/5"
            : isDragActive
              ? "border-primary bg-primary/5"
              : "border-muted-foreground/25 hover:border-primary/50 hover:bg-muted/30",
        )}
      >
        <input {...getInputProps()} capture="environment" />
        <div className="flex flex-col items-center gap-2">
          <div className={cn(
            "rounded-full p-3 transition-colors",
            isDragActive ? "bg-primary/10" : "bg-muted"
          )}>
            {isDragActive ? (
              <UploadIcon className="h-6 w-6 text-primary" />
            ) : (
              <ImageIcon className="h-6 w-6 text-muted-foreground" />
            )}
          </div>
          <div>
            <p className="text-sm font-medium">
              {isDragActive ? "Suelta las fotos aquí" : "Arrastra fotos o toca para abrir cámara"}
            </p>
            <p className="text-xs text-muted-foreground mt-0.5">
              PNG, JPG, WebP — máx. {maxFiles} archivos
            </p>
          </div>
        </div>
      </div>

      {previews.length > 0 && (
        <>
          <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
            {previews.map((p, i) => (
              <div key={p.id} className="relative group aspect-square rounded-lg overflow-hidden border border-border">
                <img src={p.url} alt={`Vista previa ${i + 1}`} className="w-full h-full object-cover" />
                <Button
                  type="button" variant="secondary" size="iconSm" disabled={uploading}
                  onClick={() => removePreview(i)} aria-label={`Quitar foto ${i + 1}`}
                  className="absolute top-1 right-1 rounded-full bg-background/85 hover:bg-background opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100 touch:opacity-100 transition-opacity"
                >
                  <X className="text-destructive" />
                </Button>
              </div>
            ))}
          </div>
          <Button
            type="button"
            onClick={handleUploadAll}
            disabled={uploading}
            className="w-full"
          >
            {uploading ? <SpinnerIcon className="animate-spin" /> : <UploadIcon />}
            {uploading ? "Subiendo…" : `Subir ${countLabel(previews.length, "foto", "fotos")}`}
          </Button>
        </>
      )}
    </div>
  );
}
