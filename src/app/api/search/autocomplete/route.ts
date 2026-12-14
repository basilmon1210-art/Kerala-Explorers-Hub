import { NextRequest, NextResponse } from "next/server";
import { searchDestinations } from "@/services/destinationService";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const q = searchParams.get("q")?.trim() ?? "";

  if (!q || q.length < 2) {
    return NextResponse.json({ results: [] });
  }

  const results = await searchDestinations(q, 8);

  return NextResponse.json({
    results: results.map((dest) => ({
      id: dest.id,
      name: dest.name,
      slug: dest.slug,
      district: dest.district?.name,
      category: dest.category?.name,
    })),
  });
}
