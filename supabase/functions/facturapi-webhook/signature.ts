import { createFacturapiClient } from "../_shared/facturapi/client.ts";

/** SDK 6.1 verifies locally with Web Crypto. The placeholder cannot authorize a PAC call. */
export async function verifyFacturapiSignature(
  raw: string,
  signature: string,
  secret: string,
): Promise<boolean> {
  if (!globalThis.crypto?.subtle) {
    throw new Error("Webhook verification requires local cryptography");
  }
  const client = createFacturapiClient("webhook-signature-only");
  try {
    await client.webhooks.validateSignature({
      payload: raw,
      signature,
      secret,
    });
    return true;
  } catch (err) {
    if (err instanceof Error && err.message === "Invalid signature") {
      return false;
    }
    throw err;
  }
}
