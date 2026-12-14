"use server";
import {chatEnabled,blockChat} from "@/lib/db/chat";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole, requireSuperAdmin, requireUser } from "@/lib/auth";
import { contributorError } from "@/lib/auth/guards";
import { authorizeAdminAction, type Account, type AdminAction } from "@/lib/auth/policy";
import { adminDb } from "@/lib/firebase/firestore";
import {
  SLUG_RE, audit, bool, checkCoords, csv, errorRedirect, imageUrl, lines, num, opt, revalidateContent,
  slugIsFree, text,
  saveOrExplain,
} from "@/lib/admin/helpers";
import { createNotification } from "@/services/notificationService";
import { evaluateAutoBadges } from "@/lib/badges/award";
import { deleteCommentCascade,refreshCommentCount } from "@/services/commentServer";
import type { ContentType, EntryFeeType } from "@/types/entities";

/**
 * Admin server actions. EVERY action calls requireRole first (identity from a
 * verified Firebase session, role from the server-only roles/{uid} doc) — we
 * never rely on the client or middleware alone. Mutations are written to
 * audit_logs.
 */

const now = () => new Date().toISOString();

// ---------------------------------------------------------------------------
// Users — every change is authorised by lib/auth/policy.ts using data loaded HERE from
// roles/{uid}; the Super Administrator can never be modified by anyone.
// ---------------------------------------------------------------------------

async function changeRole(uid:string,data:Record<string,unknown>){
  const role=await adminDb.versioned("roles",uid);
  if(!role||role.row.deleting||role.row.is_super_admin)throw Error("Account protected");
  await adminDb.batch([{op:"update",col:"roles",id:uid,version:role.version,data}]);
}

async function loadAccount(uid: string): Promise<Account | null> {
  const r = await adminDb.get<Record<string, any>>("roles", uid);
  if (!r || r.deleting) return null;
  return {
    id: uid,
    role: (r.role ?? "user") as Account["role"],
    status: (r.status ?? "active") as Account["status"],
    is_super_admin: r.is_super_admin === true,
  };
}

/** Loads actor + target and applies the policy. Returns the target on success, or an error. */
async function authorizeOn(actorId: string, actorIsSuper: boolean, targetId: string, action: AdminAction) {
  const [actorDoc, target] = await Promise.all([loadAccount(actorId), loadAccount(targetId)]);
  // The actor's super power comes ONLY from the verified-email check done by requireRole /
  // requireSuperAdmin (`actorIsSuper`) — never from a stored flag.
  const actor: Account = { id: actorId, role: actorDoc?.role ?? "admin", status: actorDoc?.status ?? "active", is_super_admin: actorIsSuper };
  if (!target) return { ok: false as const, reason: "User not found" };
  const decision = authorizeAdminAction(actor, target, action);
  return decision.ok ? { ok: true as const, target } : { ok: false as const, reason: decision.reason };
}

function back(path: string, error?: string): never {
  redirect(error ? errorRedirect(path, error) : path);
}

export async function setUserStatusAction(formData: FormData): Promise<void> {
  const admin = await requireRole("admin");
  const userId = text(formData, "user_id");
  const status = text(formData, "status");
  const returnTo = text(formData, "return_to").startsWith("/admin/") ? text(formData, "return_to") : "/admin/users";
  if (!["active", "suspended", "banned"].includes(status)) back(returnTo, "Invalid status");

  const action: AdminAction = status === "active" ? "restore" : status === "banned" ? "ban" : "suspend";
  const auth = await authorizeOn(admin.id, admin.is_super_admin, userId, action);
  if (!auth.ok) {
    await audit(admin.id, `denied:user_status:${status}`, "roles", userId, { reason: auth.reason });
    back(returnTo, auth.reason);
  }

  const reason = opt(formData, "reason");
  if (status !== "active" && !reason) back(returnTo, "Please give a reason");
  let until: string | null = null;
  const untilRaw = opt(formData, "suspended_until");
  if (status === "suspended" && untilRaw) {
    const t = new Date(untilRaw);
    if (Number.isNaN(t.getTime()) || t.getTime() <= Date.now()) back(returnTo, "Expiry date must be in the future");
    until = t.toISOString();
  }
  // Restrict first, restore last. A failed second step can be retried safely.
  if(chatEnabled() && status!=="active") await blockChat(userId,until??"infinity");
  await changeRole(userId, {
    status,
    status_reason: status === "active" ? null : reason,
    suspended_until: status === "suspended" ? until : null,
    status_changed_by: admin.id,
    status_changed_at: now(),
  });
  if(chatEnabled() && status==="active") await blockChat(userId,"-infinity");
  await audit(admin.id, `user_status:${status}`, "roles", userId, { reason, until });
  revalidatePath("/admin/users");
  back(returnTo);
}

export async function setUserRoleAction(formData: FormData): Promise<void> {
  const admin = await requireRole("admin");
  const userId = text(formData, "user_id");
  const role = text(formData, "role");
  const returnTo = text(formData, "return_to").startsWith("/admin/") ? text(formData, "return_to") : "/admin/users";
  // Administrators are added/removed ONLY through promoteToAdminAction / removeAdminAction.
  if (role !== "moderator" && role !== "user") back(returnTo, "Use Administrator management to add administrators");

  const auth = await authorizeOn(admin.id, admin.is_super_admin, userId, role === "moderator" ? "set_role_moderator" : "set_role_user");
  if (!auth.ok) {
    await audit(admin.id, `denied:user_role:${role}`, "roles", userId, { reason: auth.reason });
    back(returnTo, auth.reason);
  }
  await changeRole(userId, { role });
  await audit(admin.id, `user_role:${role}`, "roles", userId);
  revalidatePath("/admin/users");
  back(returnTo);
}

// ---------------------------------------------------------------------------
// Destinations
// ---------------------------------------------------------------------------

const CONTENT_TYPES: ContentType[] = ["destination", "food"];
const FEE_TYPES: EntryFeeType[] = ["free", "paid", "unconfirmed"];

function destinationFromForm(fd: FormData) {
  const contentType = text(fd, "content_type") as ContentType;
  const feeType = (text(fd, "entry_fee_type") || "unconfirmed") as EntryFeeType;
  const feeAmount = opt(fd, "entry_fee_amount");
  return {
    name: text(fd, "name"),
    slug: text(fd, "slug").toLowerCase(),
    content_type: contentType,
    district_id: text(fd, "district_id"),
    category_id: text(fd, "category_id"),
    subcategory_id: opt(fd, "subcategory_id"),
    short_description: opt(fd, "short_description"),
    description: opt(fd, "description"),
    history: opt(fd, "history"),
    latitude: num(fd, "latitude"),
    longitude: num(fd, "longitude"),
    google_maps: opt(fd, "google_maps"),
    opening_hours: opt(fd, "opening_hours"),
    entry_fee_type: feeType,
    entry_fee_amount: feeType === "paid" ? feeAmount : null,
    // Legacy text field kept consistent for any consumer that still reads it.
    entry_fee: feeType === "free" ? "Free" : feeType === "paid" ? feeAmount : null,
    parking: opt(fd, "parking"),
    best_time: opt(fd, "best_time"),
    nearest_airport: opt(fd, "nearest_airport"),
    nearest_railway: opt(fd, "nearest_railway"),
    address: opt(fd, "address"),
    things_to_do: lines(fd, "things_to_do"),
    ingredients: lines(fd, "ingredients"),
    preparation: opt(fd, "preparation"),
    origin: opt(fd, "origin"),
    tags: csv(fd, "tags"),
    tips: lines(fd, "tips"),
    thumbnail: imageUrl(fd, "thumbnail"),
    cover_image: imageUrl(fd, "cover_image"),
    featured: bool(fd, "featured"),
    verified: bool(fd, "verified"),
    status: (opt(fd, "status") ?? "draft") as "draft" | "published" | "archived",
  };
}

/** Server-side validation. Returns an error message or null. */
async function validateDestination(row: ReturnType<typeof destinationFromForm>, selfId?: string): Promise<string | null> {
  if (!row.name || !row.slug || !row.district_id || !row.category_id) return "Name, slug, district and category are required";
  if (!SLUG_RE.test(row.slug)) return "Slug may contain only lowercase letters, numbers and hyphens";
  if (!CONTENT_TYPES.includes(row.content_type)) return "Choose a content type (destination or food)";
  if (!FEE_TYPES.includes(row.entry_fee_type)) return "Invalid entry fee type";
  if (row.entry_fee_type === "paid" && !row.entry_fee_amount) return "Enter the entry fee amount, or choose Free / Not confirmed";
  if (!["draft", "published", "archived"].includes(row.status)) return "Invalid status";
  const coords = checkCoords(row.latitude, row.longitude);
  if (coords) return coords;
  if (row.content_type === "destination" && row.status === "published" && row.latitude === null) {
    return "Published destinations need coordinates (hotels/restaurants nearby are calculated from them)";
  }
  if (!(await slugIsFree("destinations", row.slug, selfId))) return "That slug is already used by another destination";
  const [district, category] = await Promise.all([
    adminDb.get("districts", row.district_id),
    adminDb.get("categories", row.category_id),
  ]);
  if (!district) return "Selected district does not exist";
  if (!category) return "Selected category does not exist";
  if (row.subcategory_id && !(await adminDb.get("subcategories", row.subcategory_id))) return "Selected subcategory does not exist";
  return null;
}

export async function createDestinationAction(formData: FormData): Promise<void> {
  const admin = await requireRole("admin");
  const row = destinationFromForm(formData);
  const problem = await validateDestination(row);
  if (problem) redirect(errorRedirect("/admin/destinations/new", problem));

  const ts = now();
  let id = "";
  await saveOrExplain("/admin/destinations/new", [row.cover_image, row.thumbnail], async () => {
    id = await adminDb.create("destinations", {
      ...row, rating: 0, review_count: 0, view_count: 0,
      sub_subcategory_id: null, video: null, created_at: ts, updated_at: ts,
    });
  });
  await audit(admin.id, "create", "destinations", id, row);
  revalidatePath("/admin/destinations");
  revalidateContent("destinations");
  // Created from a folder ("＋ Add destination")? Go back to that folder so the new item is visible where it was filed.
  const back = text(formData, "return_to");
  redirect(/^\/admin\/folders(\/[A-Za-z0-9_-]+){1,2}$/.test(back) ? back : "/admin/destinations");
}

export async function updateDestinationAction(formData: FormData): Promise<void> {
  const admin = await requireRole("admin");
  const id = text(formData, "id");
  const row = destinationFromForm(formData);
  const problem = await validateDestination(row, id);
  if (problem) redirect(errorRedirect(`/admin/destinations/${id}`, problem));
  if (!(await adminDb.get("destinations", id))) redirect(errorRedirect("/admin/destinations", "Destination not found"));

  await saveOrExplain(`/admin/destinations/${id}`, [row.cover_image, row.thumbnail], () => adminDb.update("destinations", id, { ...row, updated_at: now() }));
  await audit(admin.id, "update", "destinations", id, row);
  revalidatePath("/admin/destinations");
  revalidateContent("destinations");
  // Created from a folder ("＋ Add Destination")? Go back to that folder so the new item is visible where it was filed.
  const back = text(formData, "return_to");
  redirect(/^\/admin\/folders(\/[A-Za-z0-9_-]+){1,2}$/.test(back) ? back : "/admin/destinations");
}

export async function setDestinationStatusAction(formData: FormData): Promise<void> {
  const admin = await requireRole("admin");
  const id = text(formData, "id");
  const status = text(formData, "status");
  if (!["draft", "published", "archived"].includes(status)) return;
  await adminDb.update("destinations", id, { status, updated_at: now() });
  await audit(admin.id, `status:${status}`, "destinations", id);
  revalidatePath("/admin/destinations");
  revalidateContent("destinations");
}

export async function deleteDestinationAction(formData: FormData): Promise<void> {
  const admin = await requireRole("admin");
  const id = text(formData, "id");
  const [gallery, comments] = await Promise.all([
    adminDb.list("destinationGallery", { where: [["destination_id", "==", id]], select: ["destination_id"] }),
    adminDb.list("comments", { where: [["destination_id", "==", id], ["parent_comment_id", "==", null]], select: ["status"] }),
  ]);
  for (const c of comments) await deleteCommentCascade(c.id);
  await adminDb.batch([
    ...gallery.map((g) => ({ op: "delete" as const, col: "destinationGallery", id: g.id })),
    { op: "delete" as const, col: "destinations", id },
  ]);
  await audit(admin.id, "delete", "destinations", id);
  revalidatePath("/admin/destinations");
  revalidateContent("destinations", "destinationGallery");
}

// ---------------------------------------------------------------------------
// Stories/Articles (authors can create, moderators can review)
// ---------------------------------------------------------------------------

/** Forms send a district/category slug (or id); resolve to a real id. */
async function resolveTaxonomyId(col: "districts" | "categories", value: string | null): Promise<string | null> {
  if (!value) return null;
  const [bySlug] = await adminDb.list(col, { where: [["slug", "==", value]], select: ["slug"], limit: 1 });
  if (bySlug) return bySlug.id;
  return (await adminDb.get(col, value)) ? value : null;
}

async function storyFields(fd: FormData) {
  return {
    title: text(fd, "title"),
    slug: text(fd, "slug").toLowerCase(),
    summary: opt(fd, "excerpt"),
    content: opt(fd, "body"),
    featured_image: imageUrl(fd, "featured_image"),
    district_id: await resolveTaxonomyId("districts", opt(fd, "district")),
    category_id: await resolveTaxonomyId("categories", opt(fd, "category")),
    tags: csv(fd, "tags"),
    reading_time: num(fd, "reading"),
    status: (text(fd, "action") === "publish" ? "pending" : "draft") as "pending" | "draft",
  };
}

/** Suspended/banned accounts cannot submit or change stories (checked on the server every time). */
async function requireContributor(next: string) {
  const user = await requireUser(next);
  const blocked = await contributorError(user.uid);
  if (blocked) redirect("/account-restricted");
  return user;
}

export async function createStoryAction(formData: FormData): Promise<void> {
  const user = await requireContributor("/stories/write");
  const f = await storyFields(formData);
  if (!f.title || !f.slug || !SLUG_RE.test(f.slug)) redirect("/stories/write?error=Title+and+a+valid+slug+are+required");
  if (!(await slugIsFree("articles", f.slug))) redirect("/stories/write?error=That+slug+is+already+taken");

  const ts = now();
  const id = await adminDb.create("articles", {
    ...f, author_id: user.uid, views: 0, featured: false, published_at: null,
    gallery_images: [], comment_count: 0, like_count: 0, created_at: ts, updated_at: ts,
  });
  await audit(user.uid, "create", "articles", id, { title: f.title, slug: f.slug });
  revalidateContent("articles");
  redirect("/stories/my-stories");
}

export async function updateStoryAction(formData: FormData): Promise<void> {
  const user = await requireContributor("/stories/my-stories");
  const id = text(formData, "id");
  const f = await storyFields(formData);
  if (!f.title || !f.slug || !SLUG_RE.test(f.slug)) redirect(`/stories/write?draft=${id}&error=Title+and+a+valid+slug+are+required`);

  const existing = await adminDb.get<Record<string, unknown>>("articles", id);
  if (!existing || existing.author_id !== user.uid) redirect("/stories?error=Unauthorized");
  if (!(await slugIsFree("articles", f.slug, id))) redirect(`/stories/write?draft=${id}&error=That+slug+is+already+taken`);
  // Authors cannot self-publish: an already-published story re-enters review only if edited to "publish".
  await adminDb.update("articles", id, { ...f, updated_at: now() });
  await audit(user.uid, "update", "articles", id, { title: f.title, slug: f.slug });
  revalidateContent("articles");
  redirect("/stories/my-stories");
}

export async function deleteStoryAction(formData: FormData): Promise<void> {
  const user = await requireContributor("/stories/my-stories");
  const id = text(formData, "id");
  const existing = await adminDb.get<Record<string, unknown>>("articles", id);
  if (!existing || existing.author_id !== user.uid) redirect("/stories?error=Unauthorized");
  await adminDb.delete("articles", id);
  await audit(user.uid, "delete", "articles", id);
  revalidateContent("articles");
  redirect("/stories");
}

// ---------------------------------------------------------------------------
// Articles (moderators may also review)
// ---------------------------------------------------------------------------

export async function setArticleStatusAction(formData: FormData): Promise<void> {
  const staff = await requireRole("admin", "moderator");
  const id = text(formData, "id");
  const status = text(formData, "status");
  if (!["draft", "pending", "published", "rejected", "archived"].includes(status)) return;
  const patch: Record<string, unknown> = { status, updated_at: now() };
  if (status === "published") patch.published_at = now();
  await adminDb.update("articles", id, patch);
  await audit(staff.id, `article:${status}`, "articles", id);
  if (status === "published") {
    const art = await adminDb.get<Record<string, any>>("articles", id);
    if (art?.author_id) await evaluateAutoBadges(art.author_id).catch((e) => console.error("badge evaluation failed:", e));
  }
  revalidatePath("/admin/articles");
  revalidatePath("/moderator");
  revalidateContent("articles");
}

export async function toggleArticleFeaturedAction(formData: FormData): Promise<void> {
  const admin = await requireRole("admin");
  const id = text(formData, "id");
  const featured = formData.get("featured") === "true";
  const order = Number(formData.get("featured_order"));
  if (formData.has("featured_order") && (!Number.isInteger(order) || order<1 || order>9999)) throw new Error("Invalid position");
  const guard=await adminDb.versioned("settings","featuredRevision");
  const [target,rows]=await Promise.all([adminDb.versioned("articles",id),adminDb.list("articles",{where:[["featured","==",true]],select:["featured_order","status"],limit:498})]);
  if(!target||rows.length>=498||featured&&target.row.status!=="published")throw Error("Review featured stories");
  rows.sort((a,b)=>(a.featured_order??Infinity)-(b.featured_order??Infinity)||a.id.localeCompare(b.id));
  const ids=rows.map(x=>x.id).filter(x=>x!==id);
  if(featured)ids.splice(order?order-1:ids.length,0,id);
  await adminDb.batch([
   {op:guard?"update":"create",col:"settings",id:"featuredRevision",version:guard?.version,data:{revision:crypto.randomUUID()}},
   ...ids.map((key,i)=>({op:"update" as const,col:"articles",id:key,version:key===id?target.version:undefined,data:{featured:true,featured_order:i+1}})),
   ...(!featured?[{op:"update" as const,col:"articles",id,version:target.version,data:{featured:false,featured_order:null}}]:[])
  ]);
  await audit(admin.id, `article_featured:${featured}`, "articles", id);
  revalidatePath("/admin/articles");
  revalidateContent("articles");
}

// ---------------------------------------------------------------------------
// Comments (moderators may also review)
// ---------------------------------------------------------------------------

export async function setCommentStatusAction(formData: FormData): Promise<void> {
  const staff = await requireRole("admin", "moderator");
  const id = text(formData, "id");
  const status = text(formData, "status");
  const reportId = opt(formData, "reportId");

  if (status === "delete") {
    await deleteCommentCascade(id);
  } else if (["active", "pending", "approved", "hidden", "removed", "spam"].includes(status)) {
    await adminDb.update("comments", id, { status, updated_at: now() });
    await refreshCommentCount((await adminDb.get("comments",id))?.article_id);
  } else {
    return;
  }

  if (reportId) {
    await adminDb.upsert("reports", reportId, {
      status: status === "active" ? "dismissed" : "actioned",
      reviewed_by: staff.id,
      reviewed_at: now(),
    });
  }
  await adminDb.create("moderation", { subject_type: "comment", subject_id: id, reviewed_by: staff.id, action: status, report_id: reportId, created_at: now() });
  await audit(staff.id, `comment:${status}`, "comments", id);
  revalidatePath("/admin/comments");
  revalidatePath("/moderator");
}

export async function dismissReportAction(formData: FormData): Promise<void> {
  const staff = await requireRole("admin", "moderator");
  const reportId = text(formData, "reportId");
  await adminDb.update("reports", reportId, { status: "dismissed", reviewed_by: staff.id, reviewed_at: now() });
  await adminDb.create("moderation", { subject_type: "report", subject_id: reportId, reviewed_by: staff.id, action: "dismissed", created_at: now() });
  await audit(staff.id, "report:dismissed", "reports", reportId);
  revalidatePath("/admin/comments");
  revalidatePath("/moderator");
}

// ---------------------------------------------------------------------------
// Requests
// ---------------------------------------------------------------------------

export async function reviewRequestAction(formData: FormData): Promise<void> {
  const admin = await requireRole("admin");
  const id = text(formData, "id");
  const status = text(formData, "status");
  if (!["pending", "approved", "rejected", "merged"].includes(status)) return;
  await adminDb.update("admin_requests", id, { status, admin_comment: opt(formData, "admin_comment") });
  await audit(admin.id, `request:${status}`, "admin_requests", id);
  revalidatePath("/admin/requests");
}

// ---------------------------------------------------------------------------
// Settings (platformSettings/main)
// ---------------------------------------------------------------------------

export async function updateSettingsAction(formData: FormData): Promise<void> {
  const admin = await requireRole("admin");
  const updates: Record<string, unknown> = { maintenance_mode: formData.get("maintenance_mode") === "true", updated_at: now() };
  for (const k of ["website_name", "contact_email", "contact_phone", "privacy_policy", "terms"]) {
    const v = opt(formData, k);
    if (v) updates[k] = v;
  }
  await adminDb.upsert("platformSettings", "main", updates);
  await audit(admin.id, "settings:update", "platformSettings", "main");
  revalidatePath("/admin/settings");
}

// ---------------------------------------------------------------------------
// Suggestions
// ---------------------------------------------------------------------------

export async function claimSuggestionAction(formData: FormData): Promise<void> {
  const admin = await requireRole("admin", "moderator");
  const id = text(formData, "id");
  const s = await adminDb.get<Record<string, any>>("suggestions", id);
  if (!s) return;
  await adminDb.update("suggestions", id, { status: "claimed", claimed_by: admin.id, claimed_at: now(), updated_at: now() });
  await audit(admin.id, "suggestion:claimed", "suggestions", id);
  await createNotification({
    userId: s.user_id, type: "suggestion_claimed", title: "Suggestion Claimed",
    message: `Your suggestion "${s.title}" has been claimed by an admin for review.`, link: "/account/suggestions",
  });
  revalidatePath("/admin/suggestions");
}

export async function approveSuggestionAction(formData: FormData): Promise<void> {
  const admin = await requireRole("admin", "moderator");
  const id = text(formData, "id");
  let editedData: Record<string, unknown> | null = null;
  const rawEdited = opt(formData, "edited_data");
  if (rawEdited) {
    try {
      editedData = JSON.parse(rawEdited);
    } catch {
      return;
    }
  }
  const s = await adminDb.get<Record<string, any>>("suggestions", id);
  if (!s) return;
  const finalData = editedData ?? s.data ?? {};

  // Create the content FIRST: if it fails nothing is half-approved.
  await createContentFromSuggestion(s.suggestion_type, finalData);

  await adminDb.create("moderation", {
    subject_type: "suggestion", subject_id: id, reviewed_by: admin.id, original_data: s.data ?? {},
    edited_data: finalData, action: "approved", review_notes: null, created_at: now(),
  });
  await adminDb.update("suggestions", id, { status: "approved", reviewed_by: admin.id, reviewed_at: now(), data: finalData, updated_at: now() });
  await audit(admin.id, "suggestion:approved", "suggestions", id);
  await createNotification({
    userId: s.user_id, type: "suggestion_approved", title: "Suggestion Approved",
    message: `Your suggestion "${s.title}" has been approved and published!`, link: "/account/suggestions",
  });
  revalidatePath("/admin/suggestions");
  revalidateContent("destinations", "categories", "subcategories");
}

export async function rejectSuggestionAction(formData: FormData): Promise<void> {
  const admin = await requireRole("admin", "moderator");
  const id = text(formData, "id");
  const reason = opt(formData, "reason");
  const s = await adminDb.get<Record<string, any>>("suggestions", id);
  if (!s) return;
  await adminDb.create("moderation", {
    subject_type: "suggestion", subject_id: id, reviewed_by: admin.id, original_data: s.data ?? {},
    edited_data: null, action: "rejected", rejection_reason: reason, review_notes: null, created_at: now(),
  });
  await adminDb.update("suggestions", id, { status: "rejected", reviewed_by: admin.id, reviewed_at: now(), rejection_reason: reason, updated_at: now() });
  await audit(admin.id, "suggestion:rejected", "suggestions", id);
  await createNotification({
    userId: s.user_id, type: "suggestion_rejected", title: "Suggestion Rejected",
    message: `Your suggestion "${s.title}" was not approved. ${reason ? `Reason: ${reason}` : ""}`, link: "/account/suggestions",
  });
  revalidatePath("/admin/suggestions");
}

export async function requestSuggestionChangesAction(formData: FormData): Promise<void> {
  const admin = await requireRole("admin", "moderator");
  const id = text(formData, "id");
  const notes = opt(formData, "notes");
  const s = await adminDb.get<Record<string, any>>("suggestions", id);
  if (!s) return;
  await adminDb.update("suggestions", id, { status: "needs_changes", reviewed_by: admin.id, reviewed_at: now(), review_notes: notes, updated_at: now() });
  await audit(admin.id, "suggestion:needs_changes", "suggestions", id);
  await createNotification({
    userId: s.user_id, type: "suggestion_needs_changes", title: "Suggestion Needs Changes",
    message: `Your suggestion "${s.title}" needs some changes. ${notes ? `Notes: ${notes}` : ""}`, link: "/account/suggestions",
  });
  revalidatePath("/admin/suggestions");
}

export async function deleteSuggestionAction(formData: FormData): Promise<void> {
  const admin = await requireRole("admin");
  const id = text(formData, "id");
  await adminDb.delete("suggestions", id);
  await audit(admin.id, "suggestion:deleted", "suggestions", id);
  revalidatePath("/admin/suggestions");
}

/** Turns an approved suggestion into real content. Throws on invalid data. */
async function createContentFromSuggestion(type: string, data: Record<string, unknown>): Promise<void> {
  const slug = String(data.slug ?? "").toLowerCase();
  const name = String(data.name ?? "").trim();
  if (!name || !SLUG_RE.test(slug)) throw new Error("Suggestion needs a name and a valid slug before approval");
  const ts = now();
  const str = (k: string) => (typeof data[k] === "string" && data[k] ? (data[k] as string) : null);

  if (type === "category") {
    if (!(await slugIsFree("categories", slug))) throw new Error("A category with this slug already exists");
    await adminDb.create("categories", { name, slug, description: str("description"), icon: str("icon"), image: null, display_order: 0, is_active: true, created_at: ts, updated_at: ts });
  } else if (type === "subcategory") {
    if (!(await slugIsFree("subcategories", slug))) throw new Error("A subcategory with this slug already exists");
    await adminDb.create("subcategories", { name, slug, category_id: str("category_id"), description: str("description"), display_order: 0, is_active: true, created_at: ts, updated_at: ts });
  } else if (["destination", "food", "festival"].includes(type)) {
    if (!(await slugIsFree("destinations", slug))) throw new Error("A destination with this slug already exists");
    await adminDb.create("destinations", {
      name, slug, district_id: str("district_id"), category_id: str("category_id"),
      // Explicit content type: dishes are "food", everything else a destination.
      content_type: type === "food" ? "food" : "destination",
      short_description: str("short_description"), description: str("description"),
      // Approved suggestions start as DRAFT: an admin must add coordinates/images before publishing.
      status: "draft", featured: false, verified: false, tags: [], tips: [], things_to_do: [], ingredients: [],
      rating: 0, review_count: 0, view_count: 0, created_at: ts, updated_at: ts,
    });
  } else {
    console.warn(`Unhandled suggestion type: ${type}`);
  }
}

// ---------------------------------------------------------------------------
// Admins (Super Admin only)
// ---------------------------------------------------------------------------

export async function promoteToAdminAction(formData: FormData): Promise<void> {
  const superAdmin = await requireSuperAdmin();
  let userId = text(formData, "user_id");
  if (!userId) {
    // Add by email: the account must already exist (they signed up).
    const email = text(formData, "email").toLowerCase();
    const [u] = email ? await adminDb.list("users", { where: [["email", "==", email]], select: ["email"], limit: 1 }) : [];
    if (!u) back("/admin/admins", "No account with that email. Ask them to sign up first.");
    userId = u.id;
  }
  const auth = await authorizeOn(superAdmin.id, true, userId, "promote_admin");
  if (!auth.ok) {
    await audit(superAdmin.id, "denied:promote_admin", "roles", userId, { reason: auth.reason });
    back("/admin/admins", auth.reason);
  }
  await changeRole(userId, { role: "admin", promoted_by: superAdmin.id, promoted_at: now() });
  await audit(superAdmin.id, "user:promoted_admin", "roles", userId);
  await createNotification({
    userId, type: "role_changed", title: "You've been promoted to Admin",
    message: "Congratulations! You now have administrator privileges.", link: "/admin",
  });
  revalidatePath("/admin/admins");
  revalidatePath("/admin/users");
}

export async function removeAdminAction(formData: FormData): Promise<void> {
  const superAdmin = await requireSuperAdmin();
  const userId = text(formData, "user_id");
  const auth = await authorizeOn(superAdmin.id, true, userId, "remove_admin");
  if (!auth.ok) {
    await audit(superAdmin.id, "denied:remove_admin", "roles", userId, { reason: auth.reason });
    back("/admin/admins", auth.reason);
  }
  await changeRole(userId, { role: "user" });
  await audit(superAdmin.id, "user:removed_admin", "roles", userId);
  await createNotification({
    userId, type: "role_changed", title: "Admin privileges removed",
    message: "Your administrator privileges have been removed.", link: "/account",
  });
  revalidatePath("/admin/admins");
  revalidatePath("/admin/users");
}
