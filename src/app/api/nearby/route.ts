import { unstable_rethrow } from "next/navigation";
import { FirestoreError } from "@/lib/firebase/firestore";
import { NextResponse, type NextRequest } from "next/server";
import { fetchDestinationLocation } from "@/services/destinationService";
import { fetchNearbyBusinesses } from "@/services/businessService";

/**
 * GET /api/nearby?destination=<slug>&type=hotels|restaurants&page=1
 * Loaded lazily when a visitor opens the Hotels / Restaurants tab.
 */
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const slug = sp.get("destination") ?? "";
  const type = sp.get("type");
  const page = Number(sp.get("page") ?? "1");
  if (!/^[a-z0-9-]{1,120}$/.test(slug) || (type !== "hotels" && type !== "restaurants")) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const dest = await fetchDestinationLocation(slug);
  // Food dishes never expose nearby listings.
  if (!dest || dest.content_type === "food") {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const center = { latitude: dest.latitude ?? undefined, longitude: dest.longitude ?? undefined };
  try {
    const data = await fetchNearbyBusinesses(type, center, { page: Number.isSafeInteger(page) ? page : 1 });
    return NextResponse.json(data, {
      headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300" },
    });
  } catch (error) {
    unstable_rethrow(error);
    console.error("Nearby lookup failed", type, error instanceof FirestoreError ? error.status : "unavailable");
    return NextResponse.json({ error: "Nearby listings unavailable" }, {
      status: 503,
      headers: { "Cache-Control": "no-store" },
    });
  }
}
