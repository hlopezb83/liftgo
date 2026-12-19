import { useEntityMutation } from "@/hooks/useEntityMutation";
import { notifySuccess, notifyWarning } from "@/lib/ui/appFeedback";
import { copyWithFeedback } from "@/lib/ui/copyWithFeedback";
import { userKeys } from "../../lib/queryKeys";
import { inviteUserFn } from "../../lib/userAdmin.functions";

export function useInviteUser() {
  return useEntityMutation({
    mutationFn: async (payload: { email: string; full_name: string; role: string; password?: string }) => {
      // El motivo real (ej. 409 "Ya existe un usuario con ese correo") llega en error.message.
      return await inviteUserFn({ data: payload });
    },
    invalidateKeys: [userKeys.all],
    errorTitle: "Error al crear usuario",
    // FIX-R2-02 (N8): se devuelve un recovery_link de un solo uso para que el
    // invitado defina su contraseña; antes se descartaba y el usuario creado no
    // tenía forma de entrar. Mismo patrón que useResetPassword: toast con el link.
    // `successMsg` se omite a propósito para no duplicar el toast de éxito.
    onSuccess: (data) => {
      if (data.password_set_manually) {
        notifySuccess("Usuario creado", {
          description: `${data.email} ya puede entrar con la contraseña que definiste.`,
        });
        return;
      }
      if (data.recovery_link) {
        const link = data.recovery_link;
        notifySuccess("Usuario creado", {
          description: `Copia el enlace de un solo uso para compartirlo con ${data.email}.`,
          durationMs: 15_000,
          action: {
            label: "Copiar enlace",
            onClick: () => {
              void copyWithFeedback(link, "Enlace");
            },
          },
        });
      } else {
        // No se logró generar el link (no bloquea la invitación): orientar al
        // admin para que use "Restablecer contraseña" desde la lista de usuarios.
        notifyWarning("Usuario creado sin enlace de acceso", {
          description:
            "No se generó el enlace de acceso. Usa “Restablecer contraseña” en la lista de usuarios para enviárselo.",
          durationMs: 10_000,
        });
      }
    },
  });
}
