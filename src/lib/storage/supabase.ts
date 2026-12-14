import { FirestoreError } from "../db/errors.ts";
import { supabaseUrl } from "../db/supabase.ts";

export type Bucket = "chat-images";
const secret = () => process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || "";

function headers(extra: Record<string, string> = {}): Record<string, string> {
  const key = secret();
  if (!supabaseUrl() || !key) throw new FirestoreError(503, "Supabase Storage is not configured");
  return { apikey: key, ...(key.startsWith("eyJ") ? { Authorization: `Bearer ${key}` } : {}), ...extra };
}
const enc = (path: string) => path.split("/").map(encodeURIComponent).join("/");

export async function uploadObject(bucket: Bucket, path: string, bytes: Uint8Array, contentType: string): Promise<void> {
  const res = await fetch(`${supabaseUrl()}/storage/v1/object/${bucket}/${enc(path)}`, {
    method: "POST",
    headers: headers({ "Content-Type": contentType, "x-upsert": "false", "cache-control": "no-store" }),
    body: new Blob([bytes as BlobPart], { type: contentType }),
    signal: AbortSignal.timeout(20_000),
  });
  // Immutable content-addressed paths. SQL also requires the committed storage row.
  if(res.status===400||res.status===409){
    const error=await res.json().catch(()=>({}));
    if(error.error==="Duplicate"||error.code==="ResourceAlreadyExists"||error.code==="KeyAlreadyExists"||String(error.statusCode)==="409")return;
  }
  if (!res.ok) throw new FirestoreError(res.status, `Storage upload failed (${res.status})`);
}

export async function signedUrl(bucket: Bucket, path: string, expiresIn = 60): Promise<string> {
  const res = await fetch(`${supabaseUrl()}/storage/v1/object/sign/${bucket}/${enc(path)}`, {
    method: "POST",
    headers: headers({ "Content-Type": "application/json" }),
    body: JSON.stringify({ expiresIn }),
    signal: AbortSignal.timeout(8_000),
  });
  if (!res.ok) throw new FirestoreError(res.status, `Could not sign URL (${res.status})`);
  const { signedURL } = (await res.json()) as { signedURL: string };
  return `${supabaseUrl()}/storage/v1${signedURL}`;
}

export async function removeObject(bucket: Bucket, path: string): Promise<void> {
  const res = await fetch(`${supabaseUrl()}/storage/v1/object/${bucket}/${enc(path)}`, {
    method: "DELETE",
    headers: headers(),
    signal: AbortSignal.timeout(8_000),
  });
  if (!res.ok && res.status !== 404) throw new FirestoreError(res.status, `Storage delete failed (${res.status})`);
}
