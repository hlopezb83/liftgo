import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { rolePermissionKeys, type AccessLevel, type PermissionsMap } from "@/lib/rbac";

export function useRolePermissions(options?: { enabled?: boolean }) {
  const { user } = useAuth();
  const userId = user?.id;

  return useQuery({
    queryKey: userId ? rolePermissionKeys.detail(userId) : rolePermissionKeys.all,
    enabled: !!userId && (options?.enabled ?? true),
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
