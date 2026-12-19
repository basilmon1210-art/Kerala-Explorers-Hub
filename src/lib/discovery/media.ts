import { getCloudflareContext } from "@opennextjs/cloudflare";
import { unstable_rethrow } from "next/navigation.js";
import { sniffImage } from "../drive/image.ts";
import { bounded, type Download } from "./sources.ts";
import type { Poster } from "./calendar.ts";

type Transform = {
  transform(options: Record<string, unknown>): Transform;
  output(options: Record<string, unknown>): Promise<{ response(): Response }>;
};
export type Bindings = {
  EVENT_IMAGES?: {
    get(key: string): Promise<{ body: ReadableStream; httpEtag: string } | null>;
    head(key: string): Promise<unknown>;
    put(key: string, bytes: Uint8Array, options: Record<string, unknown>): Promise<unknown>;
    delete(key: string): Promise<void>;
  };
  IMAGES?: {
    info(stream: ReadableStream): Promise<{ width: number; height: number; format: string }>;
    input(stream: ReadableStream): Transform;
  };
  EVENT_SOURCE_HOSTS?: string;
  EVENT_CATEGORY_IMAGES?: string;
  EVENT_IMAGE_HOSTS?: string;
  BRAVE_SEARCH_KEY?: string;
};
export function bindings(): Bindings {
  try {
    return getCloudflareContext().env as Bindings;
  } catch (error) {
    unstable_rethrow(error);
    return {};
  }
}
export const mediaRoot = "managed-events/v1/";
export const imagePath = "/api/events/image/";
export const validKey = (key: string) => /^auto-[a-f0-9]{32}-[a-f0-9]{32}\.webp$/.test(key);
export const newKey = (id: string) => id + "-" + crypto.randomUUID().replaceAll("-", "") + ".webp";
export type MediaRecord = { owner: string; poster: Poster; created_at: string };
export async function acquire(key: string, poster: Poster, env: Bindings, download: Download) {
  const { EVENT_IMAGES: bucket, IMAGES: images } = env;
  if (!validKey(key) || !bucket || !images) throw Error("storage");
  const path = mediaRoot + key;
  if (await bucket.head(path)) return; // a previous upload completed before its Firestore reference was saved
  const res = await download(poster.url);
  const mime = res.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  if (!mime || !["image/png", "image/jpeg", "image/webp"].includes(mime)) throw Error("mime");
  const data = await bounded(res, 4 * 1024 * 1024);
  if (sniffImage(data) !== mime) throw Error("signature");
  const stream = () => new Response(data).body!;
  const { width, height, format } = await images.info(stream());
  if (
    !["image/png", "image/jpeg", "image/webp", "jpeg", "webp", "png"].includes(format.toLowerCase()) ||
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width < 240 ||
    height < 135 ||
    width * height > 24000000
  )
    throw Error("dimensions");
  const optimized = await images
    .input(stream())
    .transform({ width: 1200, height: 675, fit: "pad", background: "#16382e" })
    .output({ format: "image/webp", quality: 82 });
  const bytes = await bounded(optimized.response(), 2000000);
  if (sniffImage(bytes) !== "image/webp") throw Error("output");
  await bucket.put(path, bytes, {
    httpMetadata: { contentType: "image/webp" },
    customMetadata: { owner: key.slice(0, 37) },
  });
}
