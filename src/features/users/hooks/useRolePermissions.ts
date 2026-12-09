import { useEntityMutation } from "@/hooks/useEntityMutation";
import { supabase } from "@/integrations/supabase/client";
import { rolePermissionKeys, type AccessLevel, type AppRole } from "@/lib/rbac";
import { assertRowsAffected } from "@/lib/supabase/assertRowsAffected";

export function useUpdatePermission() {
  return useEntityMutation({
    mutationFn: async ({ role, module, access_level }: { role: AppRole; module: string; access_level: AccessLevel }) => {
      const { data, error } = await supabase
        .from("role_permissions")
        .update({ access_level, updated_at: new Date().toISOString() })
        .eq("role", role)
        .eq("module", module)
        .select("role");
      if (error) throw error;
      assertRowsAffected(data, "Actualizar permiso de rol");
    },
    invalidateKeys: [rolePermissionKeys.all],
    errorTitle: "Error al actualizar permiso de rol",
  });
}
