import { unstable_rethrow } from "next/navigation";
import { cache } from "react";
import { publicDb, adminDb, type Doc } from "@/lib/firebase/firestore";
import { isFirebaseConfigured } from "@/lib/firebase/config";
import { hasServiceAccount } from "@/lib/firebase/runtime";
import { taxonomyMaps } from "@/services/taxonomyService";
import { badgesForUsers, type PublicBadge } from "@/lib/badges/lookup";
import type { Article, ArticleStatus } from "@/types/entities";

/**
 * storyService — article/story queries for the Stories module (Firestore).
 * Public reads see only PUBLISHED articles (also enforced by Security Rules)
 * and use the public read cache; `comment_count` / `like_count` are maintained on the
 * article document by Cloud Functions, so no per-story count queries run.
 */

export interface ArticleWithRelations extends Article {
  author?: { id: string; full_name: string | null; username: string | null; avatar_url: string | null; badges?: PublicBadge[] } | null;
  district?: { id: string; name: string; slug: string } | null;
  category?: { id: string; name: string; slug: string; icon: string | null } | null;
  comment_count?: number;
  like_count?: number;
}

export interface ArticleFilters {
  status?: ArticleStatus;
  districtId?: string;
  categoryId?: string;
  districtSlug?: string;
  categorySlug?: string;
  featured?: boolean;
  authorId?: string;
  sortBy?: "newest" | "popular" | "trending" | "editors_picks";
  limit?: number;
  offset?: number;
}

/** Everything except the (large) article body — listings never render it. */
const LIST_FIELDS = [
  "author_id", "title", "slug", "summary", "featured_image", "status", "featured", "featured_order", "views",
  "published_at", "created_at", "updated_at", "district_id", "category_id", "tags",
  "reading_time", "gallery_images", "comment_count", "like_count",
];

async function attach(rows: Array<Doc<Partial<Article>>>, db: typeof publicDb): Promise<ArticleWithRelations[]> {
  const tax = await taxonomyMaps();
  const authors = await db.getMany<Record<string, any>>("userProfiles", rows.map((r) => r.author_id ?? ""));
  const byId = new Map(authors.map((a) => [a.id, a]));
  const badges = await badgesForUsers(rows.map((r) => r.author_id), db);
  return rows.map((r) => {
    const a = r.author_id ? byId.get(r.author_id) : undefined;
    const d = r.district_id ? tax.districts.get(r.district_id) : undefined;
    const c = r.category_id ? tax.categories.get(r.category_id) : undefined;
    return {
      content: null, summary: null, featured_image: null, published_at: null, reading_time: null,
      tags: [], gallery_images: [], views: 0, featured: false, author_id: null, district_id: null, category_id: null,
      comment_count: 0, like_count: 0,
      ...r,
      author: a ? { id: a.id, full_name: a.full_name ?? null, username: a.username ?? null, avatar_url: a.avatar_url ?? null, badges: badges.get(a.id) ?? [] } : null,
      district: d ? { id: d.id, name: d.name, slug: d.slug } : null,
      category: c ? { id: c.id, name: c.name, slug: c.slug, icon: c.icon } : null,
    } as ArticleWithRelations;
  });
}

const publishedList = (extra: Array<[string, "==", unknown]> = []) =>
  publicDb.list<Partial<Article>>("articles", {
    where: [["status", "==", "published"], ...extra],
    select: LIST_FIELDS,
  });

const byDateDesc = (a: Partial<Article>, b: Partial<Article>) =>
  (b.published_at ?? b.created_at ?? "").localeCompare(a.published_at ?? a.created_at ?? "");

/** Published stories with optional filters and sorting. */
export async function fetchStories(filters: ArticleFilters = {}): Promise<ArticleWithRelations[]> {
  if (!isFirebaseConfigured) return [];
  try {
    const extra: Array<[string, "==", unknown]> = [];
    if (filters.districtId) extra.push(["district_id", "==", filters.districtId]);
    if (filters.categoryId) extra.push(["category_id", "==", filters.categoryId]);
    if (filters.authorId) extra.push(["author_id", "==", filters.authorId]);
    if (filters.featured !== undefined) extra.push(["featured", "==", filters.featured]);
    if (filters.sortBy === "editors_picks") extra.push(["featured", "==", true]);

    if(filters.districtSlug||filters.categorySlug){
      const maps=await taxonomyMaps();
      for(const [slug,field,items] of [[filters.districtSlug,"district_id",maps.districts],[filters.categorySlug,"category_id",maps.categories]] as const){
        if(!slug)continue;
        const match=[...items.values()].find(x=>x.slug===slug);
        if(!match)return [];
        extra.push([field,"==",match.id]);
      }
    }
    let rows = await publishedList(extra);
    if (filters.sortBy === "popular" || filters.sortBy === "trending") {
      rows.sort((a, b) => (b.views ?? 0) - (a.views ?? 0));
    } else {
      rows.sort(filters.featured || filters.sortBy === "editors_picks"
        ? (a,b) => (a.featured_order ?? Infinity) - (b.featured_order ?? Infinity) || byDateDesc(a,b) || a.id.localeCompare(b.id)
        : byDateDesc);
    }
    const from = filters.offset ?? 0;
    rows = rows.slice(from, filters.limit ? from + filters.limit : undefined);

    let results = await attach(rows, publicDb);
    if (filters.districtSlug) results = results.filter((s) => s.district?.slug === filters.districtSlug);
    if (filters.categorySlug) results = results.filter((s) => s.category?.slug === filters.categorySlug);
    return results;
  } catch (err) {
    unstable_rethrow(err);
    console.warn("fetchStories exception:", err);
    return [];
  }
}

/** Share the published list with /stories, without loading authors and badges for XML. */
export async function fetchStorySitemapEntries() {
  if (!isFirebaseConfigured) return [];
  try {
    return (await publishedList()).sort(byDateDesc).slice(0, 100);
  } catch (err) {
    unstable_rethrow(err);
    console.warn("fetchStorySitemapEntries:", err instanceof Error ? err.message : err);
    return [];
  }
}

// Metadata and the page render share the same lookup, including badge reads.
export const fetchStoryBySlug = cache(async (slug: string): Promise<ArticleWithRelations | null> => {
  if (!isFirebaseConfigured) return null;
  try {
    const [row] = await publicDb.list<Partial<Article>>("articles", {
      where: [["slug", "==", slug], ["status", "==", "published"]],
      limit: 1,
    });
    return row ? (await attach([row], publicDb))[0] : null;
  } catch (err) {
    unstable_rethrow(err);
    return null;
  }
});

/**
 * The signed-in author's own stories (drafts included). Reads with service
 * credentials, so callers MUST pass the VERIFIED session user id.
 */
export async function fetchStoriesByAuthor(authorId: string, status?: ArticleStatus): Promise<ArticleWithRelations[]> {
  if (!isFirebaseConfigured || !hasServiceAccount()) return [];
  try {
    const rows = await adminDb.list<Partial<Article>>("articles", {
      where: [["author_id", "==", authorId], ...(status ? ([["status", "==", status]] as [string, "==", unknown][]) : [])],
    });
    rows.sort((a, b) => (b.created_at ?? "").localeCompare(a.created_at ?? ""));
    return await attach(rows, adminDb);
  } catch (err) {
    unstable_rethrow(err);
    console.warn("fetchStoriesByAuthor warning:", err);
    return [];
  }
}

export async function fetchRelatedStories(
  storyId: string,
  districtId?: string | null,
  categoryId?: string | null,
  limit = 4,
): Promise<ArticleWithRelations[]> {
  if (!isFirebaseConfigured) return [];
  try {
    const extra: Array<[string, "==", unknown]> = [];
    if (districtId) extra.push(["district_id", "==", districtId]);
    else if (categoryId) extra.push(["category_id", "==", categoryId]);
    const rows = (await publishedList(extra)).filter((r) => r.id !== storyId).sort(byDateDesc).slice(0, limit);
    return await attach(rows, publicDb);
  } catch (err) {
    unstable_rethrow(err);
    return [];
  }
}

/** Increment story view count (non-fatal analytics). */
export async function recordStoryView(storyId: string): Promise<void> {
  if (!isFirebaseConfigured || !hasServiceAccount()) return;
  try {
    await adminDb.increment("articles", storyId, "views");
  } catch (err) {
    unstable_rethrow(err);
    /* never block a page on analytics */
  }
}

export async function fetchFeaturedStories(limit = 6): Promise<ArticleWithRelations[]> {
  return fetchStories({ featured: true, limit });
}
