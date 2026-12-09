import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { rolePermissionKeys, type AccessLevel, type PermissionsMap } from "@/lib/rbac";

export function useRolePermissions() {
  const { user } = useAuth();

  return useQuery({
    queryKey: user?.id ? rolePermissionKeys.detail(user.id) : rolePermissionKeys.all,
    enabled: !!user,
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("role_permissions")
        .select("role, module, access_level");
      if (error) throw error;

      const map: PermissionsMap = {};
      for (const row of data ?? []) {
        const role = row.role as string;
        if (!map[role]) map[role] = {};
        map[role][row.module] = row.access_level as AccessLevel;
      }
      return map;
    },
  });
}
