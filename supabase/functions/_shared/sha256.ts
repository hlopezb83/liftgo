/** SHA-256 hexadecimal en minúsculas de un buffer binario. */
export async function sha256Bytes(bytes: Uint8Array): Promise<string> {
  const slice = bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength,
  ) as ArrayBuffer;
  const digest = await crypto.subtle.digest("SHA-256", slice);
  return Array.from(
    new Uint8Array(digest),
    (byte) => byte.toString(16).padStart(2, "0"),
  ).join("");
}

/** SHA-256 hexadecimal en minúsculas de una cadena UTF-8. */
export function sha256(value: string): Promise<string> {
  return sha256Bytes(new TextEncoder().encode(value));
}
