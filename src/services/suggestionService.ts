import { unstable_rethrow } from "next/navigation";
import { adminDb } from "@/lib/firebase/firestore";
import { mapById, personBriefs } from "@/lib/db/joins";
import type {
  Suggestion,
  SuggestionStatus,
  SuggestionType,
  SuggestionWithRelations,
} from "@/types/entities";

/**
 * Suggestion service — community suggestions (`suggestions` collection).
 * Server-side only; callers have already authorised the viewer.
 */

export interface SuggestionFilters {
  status?: SuggestionStatus;
  type?: SuggestionType;
  userId?: string;
  claimedBy?: string;
  reviewedBy?: string;
  limit?: number;
  offset?: number;
}

function whereFor(f: SuggestionFilters): Array<[string, "==", unknown]> {
  const w: Array<[string, "==", unknown]> = [];
  if (f.status) w.push(["status", "==", f.status]);
  if (f.type) w.push(["suggestion_type", "==", f.type]);
  if (f.userId) w.push(["user_id", "==", f.userId]);
  if (f.claimedBy) w.push(["claimed_by", "==", f.claimedBy]);
  if (f.reviewedBy) w.push(["reviewed_by", "==", f.reviewedBy]);
  return w;
}

async function attach(rows: Suggestion[]): Promise<SuggestionWithRelations[]> {
  const [people, districts, categories] = await Promise.all([
    personBriefs(rows.flatMap((r) => [r.user_id, r.claimed_by, r.reviewed_by])),
    mapById<{ id: string; name: string; slug: string }>("districts", rows.map((r) => r.district_id)),
    mapById<{ id: string; name: string; slug: string }>("categories", rows.map((r) => r.category_id)),
  ]);
  const brief = (id: string | null) => (id ? (people.get(id) ?? null) : null);
  const named = <T extends { id: string; name: string; slug: string }>(m: Map<string, T>, id: string | null) => {
    const d = id ? m.get(id) : null;
    return d ? { id: d.id, name: d.name, slug: d.slug } : null;
  };
  return rows.map((r) => ({
    ...r,
    images: r.images ?? [],
    tags: r.tags ?? [],
    data: r.data ?? {},
    user: brief(r.user_id),
    claimed_by_user: brief(r.claimed_by),
    reviewed_by_user: brief(r.reviewed_by),
    district: named(districts, r.district_id),
    category: named(categories, r.category_id),
  }));
}

export async function fetchSuggestions(filters: SuggestionFilters = {}): Promise<SuggestionWithRelations[]> {
  try {
    const rows = await adminDb.list<Suggestion>("suggestions", { where: whereFor(filters) });
    rows.sort((a, b) => b.created_at.localeCompare(a.created_at));
    const from = filters.offset ?? 0;
    const page = rows.slice(from, filters.limit ? from + filters.limit : undefined);
    return await attach(page);
  } catch (err) {
    unstable_rethrow(err);
    console.error("Error fetching suggestions:", err);
    return [];
  }
}

export async function fetchSuggestionById(id: string): Promise<SuggestionWithRelations | null> {
  try {
    const row = await adminDb.get<Suggestion>("suggestions", id);
    return row ? (await attach([row]))[0] : null;
  } catch (err) {
    unstable_rethrow(err);
    return null;
  }
}

export async function fetchSuggestionsByUser(
  userId: string,
  filters: Omit<SuggestionFilters, "userId"> = {},
): Promise<SuggestionWithRelations[]> {
  return fetchSuggestions({ ...filters, userId });
}

export async function countSuggestions(filters: SuggestionFilters = {}): Promise<number> {
  try {
    return await adminDb.count("suggestions", { where: whereFor(filters) });
  } catch (err) {
    unstable_rethrow(err);
    return 0;
  }
}
