import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { PlatformAccess } from "@/lib/auth/platformAccess.types";
import { parsePlatformAccessResponse } from "./platformAccessResponse";

/** Sólo el acceso propio. No carga el cliente privilegiado ni acepta otro actor. */
export const getPlatformAccessFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<PlatformAccess> => {
    const [{ setVerifiedServerIdentity }, g] = await Promise.all([
      import("@/lib/observability/serverSentry.server"),
      import("@/lib/server/adminGuards.server"),
    ]);
    setVerifiedServerIdentity({ userId: context.userId, workspace: "platform" });
    const result = await g.asUntypedRpc(context.supabase).rpc("get_platform_access");
    const parsed = parsePlatformAccessResponse(result.data);
    if (result.error || !parsed.success) {
      throw new g.HttpError(503, "No se pudo verificar el acceso a la plataforma. Reintenta.");
    }
    return parsed.data;
  });
