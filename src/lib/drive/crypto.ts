/**
 * AES-256-GCM encryption for Google refresh tokens at rest (Web Crypto: runs on Workers and Node).
 * Key = DRIVE_TOKEN_ENCRYPTION_KEY, 32 random bytes, base64 (`openssl rand -base64 32`).
 * A Firestore export or a leaked backup therefore never contains a usable token.
 */
const enc = new TextEncoder();
const dec = new TextDecoder();

const toB64 = (u: Uint8Array) => btoa(String.fromCharCode(...u));
const fromB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function importKey(keyB64: string | undefined): Promise<CryptoKey> {
  if (!keyB64) throw new Error("DRIVE_TOKEN_ENCRYPTION_KEY is not configured");
  const raw = fromB64(keyB64);
  if (raw.length !== 32) throw new Error("DRIVE_TOKEN_ENCRYPTION_KEY must be 32 bytes (base64)");
  return crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
}

export async function encryptSecret(plain: string, keyB64 = process.env.DRIVE_TOKEN_ENCRYPTION_KEY): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await importKey(keyB64), enc.encode(plain)));
  return `${toB64(iv)}.${toB64(ct)}`;
}

export async function decryptSecret(blob: string, keyB64 = process.env.DRIVE_TOKEN_ENCRYPTION_KEY): Promise<string> {
  const [iv, ct] = blob.split(".");
  if (!iv || !ct) throw new Error("Malformed encrypted secret");
  const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: fromB64(iv) }, await importKey(keyB64), fromB64(ct));
  return dec.decode(pt);
}
