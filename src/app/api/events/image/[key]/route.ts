import { bindings, mediaRoot, validKey } from "@/lib/discovery/media";
export const dynamic = "force-dynamic";
export async function GET(_request: Request, { params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  const bucket = bindings().EVENT_IMAGES;
  const file = validKey(key) && bucket ? await bucket.get(mediaRoot + key) : null;
  if (!file) return new Response(null, { status: 404 });
  return new Response(file.body, {
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": "public, max-age=300, must-revalidate",
      "X-Content-Type-Options": "nosniff",
      ETag: file.httpEtag,
    },
  });
}
