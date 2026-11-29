import { NextResponse, type NextRequest } from "next/server";
import { revalidateContent } from "@/lib/admin/helpers";

const ALLOWED = new Set([
  "destinations", "categories", "subcategories", "districts", "destinationGallery",
  "hotels", "restaurants", "articles", "userProfiles", "destinationPhotos", "badges", "userBadges",
]);

/** Constant-time string compare. */
function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/**
 * POST { collections: string[] } with header `x-revalidate-secret`.
 * Called by the Cloud Function that watches Firestore, so edits made OUTSIDE the admin
 * dashboard (e.g. in the Firebase console or a script) still refresh the site.
 */
export async function POST(req: NextRequest) {
  const secret = process.env.REVALIDATE_SECRET;
  const given = req.headers.get("x-revalidate-secret") ?? "";
  if (!secret || secret.length < 16 || !safeEqual(secret, given)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const body = (await req.json().catch(() => null)) as { collections?: unknown } | null;
  const cols = Array.isArray(body?.collections) ? body.collections.filter((c): c is string => typeof c === "string" && ALLOWED.has(c)) : [];
  if (!cols.length) return NextResponse.json({ error: "No valid collections" }, { status: 400 });
  revalidateContent(...cols);
  return NextResponse.json({ revalidated: cols });
}
