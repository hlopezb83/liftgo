import { useMutation } from "@tanstack/react-query";
import { notifyError, notifySuccess, notifyWarning } from "@/lib/ui/appFeedback";
import { copyWithFeedback } from "@/lib/ui/copyWithFeedback";
import { resetUserPasswordFn } from "../../lib/userAdmin.functions";

export function useResetPassword() {
  return useMutation({
    mutationFn: async ({ userId }: { userId: string }) => {
      return await resetUserPasswordFn({ data: { user_id: userId } });
    },
    // El enlace es de un solo uso y la sesión del usuario ya fue revocada:
    // el toast debe durar lo suficiente y ofrecer copiado (mismo patrón que
    // useInviteUser). El diálogo además lo muestra de forma persistente.
    onSuccess: (data) => {
      const link = data.recovery_link;
      if (!link) {
        notifyWarning("No se generó el enlace de recuperación", {
          description: "Vuelve a intentarlo en unos segundos.",
          durationMs: 10_000,
        });
        return;
      }
      notifySuccess("Enlace de recuperación generado", {
        description: `Copia el enlace de un solo uso para compartirlo con ${data.email}.`,
        durationMs: 15_000,
        action: {
          label: "Copiar enlace",
          onClick: () => {
            void copyWithFeedback(link, "Enlace");
          },
        },
      });
    },
    onError: (err: Error) => {
      notifyError({ title: "Error al generar enlace de recuperación", error: err });
    },
  });
}
