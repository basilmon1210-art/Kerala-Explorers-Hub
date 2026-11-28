"use server";

import { getSessionUser } from "@/lib/auth";
import { contributorError } from "@/lib/auth/guards";
import { adminDb } from "@/lib/firebase/firestore";
import { createNotification } from "@/services/notificationService";
import type { SuggestionType } from "@/types/entities";

const TYPES: SuggestionType[] = ["category", "subcategory", "destination", "food", "festival", "other"];

/** Signed-in users submit suggestions; the user id is taken from the verified session. */
export async function submitSuggestionAction(input: {
  suggestionType: SuggestionType;
  title: string;
  description: string;
  data?: Record<string, unknown>;
}): Promise<{ error: string | null }> {
  const user = await getSessionUser();
  if (!user) return { error: "Please login to submit suggestions" };
  const blocked = await contributorError(user.uid);
  if (blocked) return { error: blocked };

  const title = String(input.title ?? "").trim();
  const description = String(input.description ?? "").trim();
  if (!TYPES.includes(input.suggestionType)) return { error: "Invalid suggestion type" };
  if (!title || title.length > 200) return { error: "Please provide a title (max 200 characters)" };
  if (!description || description.length > 5000) return { error: "Please provide a description (max 5000 characters)" };
  if (JSON.stringify(input.data ?? {}).length > 20_000) return { error: "Additional data is too large" };

  try {
    const now = new Date().toISOString();
    const id = await adminDb.create("suggestions", {
      user_id: user.uid, suggestion_type: input.suggestionType, title, description,
      data: input.data ?? {}, images: [], district_id: null, category_id: null, tags: [],
      status: "submitted", claimed_by: null, claimed_at: null, reviewed_by: null, reviewed_at: null,
      rejection_reason: null, review_notes: null, created_at: now, updated_at: now,
    });
    await createNotification({
      userId: user.uid, type: "suggestion_submitted", title: "Suggestion received",
      message: `We received your suggestion “${title}”.`, link: null, data: { suggestion_id: id },
    });
    return { error: null };
  } catch (err) {
    console.error("submitSuggestionAction:", err);
    return { error: "Failed to submit suggestion. Please try again." };
  }
}

/** A signed-in user proposes a hotel/restaurant; staff review it in /admin/business-submissions. */
export async function submitBusinessAction(input: {
  kind: "hotel" | "restaurant";
  name: string;
  address?: string;
  latitude?: number | null;
  longitude?: number | null;
  phone?: string;
  website?: string;
  notes?: string;
}): Promise<{ error: string | null }> {
  const user = await getSessionUser();
  if (!user) return { error: "Please sign in to submit a business" };
  const blocked = await contributorError(user.uid);
  if (blocked) return { error: blocked };
  const name = String(input.name ?? "").trim();
  if (!name || name.length > 150) return { error: "Please enter the business name" };
  if (input.kind !== "hotel" && input.kind !== "restaurant") return { error: "Choose hotel or restaurant" };
  const lat = typeof input.latitude === "number" ? input.latitude : null;
  const lng = typeof input.longitude === "number" ? input.longitude : null;
  if ((lat === null) !== (lng === null)) return { error: "Provide both latitude and longitude, or neither" };
  if (lat !== null && lng !== null && (Math.abs(lat) > 90 || Math.abs(lng) > 180)) return { error: "Coordinates are out of range" };
  const clip = (v: unknown, n: number) => (String(v ?? "").trim().slice(0, n) || null);
  try {
    await adminDb.create("businesses", {
      submitted_by: user.uid, kind: input.kind, name, address: clip(input.address, 300), latitude: lat, longitude: lng,
      phone: clip(input.phone, 40), website: clip(input.website, 300), notes: clip(input.notes, 2000),
      status: "pending", rejection_reason: null, reviewed_by: null, listing_id: null, created_at: new Date().toISOString(),
    });
    return { error: null };
  } catch (err) {
    console.error("submitBusinessAction:", err);
    return { error: "Could not submit. Please try again." };
  }
}
