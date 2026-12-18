import { unstable_rethrow } from "next/navigation";
import { adminDb,invalidateCollections,type Doc } from "@/lib/firebase/firestore";
import { isFirebaseConfigured } from "@/lib/firebase/config";
import { hasServiceAccount } from "@/lib/firebase/runtime";
import { contributorError } from "@/lib/auth/guards";
import { badgesForUsers } from "@/lib/badges/lookup";
import { isWithinEditWindow } from "@/lib/comments/window";
import type { Comment, CommentReportReason } from "@/types/entities";

/**
 * Comment logic (server only). Browsers reach it through /api/comments, which
 * verifies the Firebase session and passes the VERIFIED user id in — the
 * client never decides who it is. Reads bypass the data cache so new
 * comments show immediately.
 */

const MAX_LEN = 2000;
const IN_CHUNK = 30; // Firestore `in` limit


type Row = Doc<Record<string, any>>;

const chunk = <T,>(arr: T[], n: number) =>
  Array.from({ length: Math.ceil(arr.length / n) }, (_, i) => arr.slice(i * n, i * n + n));

async function attachMeta(rows: Row[], currentUserId?: string | null): Promise<Comment[]> {
  if (!rows.length) return [];
  const ids = rows.map((r) => r.id);
  const [profiles, badgeMap, replyRows, liked] = await Promise.all([
    adminDb.getMany<Record<string, any>>("userProfiles", rows.map((r) => r.user_id)),
    badgesForUsers(rows.map((r) => r.user_id), adminDb),
    Promise.all(
      chunk(ids, IN_CHUNK).map((c) =>
        adminDb.list("comments", { where: [["parent_comment_id", "in", c], ["status", "==", "active"]], select: ["parent_comment_id"] }),
      ),
    ),
    currentUserId ? adminDb.getMany("comment_likes", ids.map((id) => `${id}_${currentUserId}`)) : Promise.resolve([]),
  ]);
  const profileById = new Map(profiles.map((p) => [p.id, p]));
  const replies = new Map<string, number>();
  for (const r of replyRows.flat()) {
    const p = (r as Row).parent_comment_id as string;
    replies.set(p, (replies.get(p) ?? 0) + 1);
  }
  const likedIds = new Set((liked as Row[]).map((l) => l.comment_id as string));
  return rows.map((r) => {
    const p = profileById.get(r.user_id);
    return {
      id: r.id,
      destination_id: r.destination_id ?? null,
      article_id: r.article_id ?? null,
      user_id: r.user_id,
      parent_comment_id: r.parent_comment_id ?? null,
      comment: r.comment,
      status: r.status,
      likes: r.likes ?? 0,
      created_at: r.created_at,
      updated_at: r.updated_at ?? r.created_at,
      edited_at: r.edited_at ?? null,
      profile: p ? { id: p.id, full_name: p.full_name ?? null, username: p.username ?? null, avatar_url: p.avatar_url ?? null, badges: badgeMap.get(r.user_id) ?? [] } : null,
      likes_count: r.likes ?? 0,
      replies_count: replies.get(r.id) ?? 0,
      user_has_liked: likedIds.has(r.id),
    } as Comment;
  });
}

export async function fetchDestinationComments({
  destinationId, articleId, sort = "newest", cursor,page = 1, limit = 10, currentUserId,
}: {
  destinationId?: string; articleId?: string; sort?: "top" | "newest"; cursor?:string;page?: number; limit?: number; currentUserId?: string | null;
}): Promise<{ comments: Comment[];nextCursor?:string; totalCount: number; error?: string }> {
  if (!isFirebaseConfigured || !hasServiceAccount()) return { comments: [], totalCount: 0 };
  try {
    const target: [string, "==", unknown] = articleId ? ["article_id", "==", articleId] : ["destination_id", "==", destinationId];
    const where:import("@/lib/firebase/firestore").Where[]=[target,["status","==","active"],["parent_comment_id","==",null]];
    const [rows,totalCount]=await Promise.all([
      adminDb.list("comments",{where,orderBy:sort==="top"?[["likes","desc"],["created_at","desc"],["__name__","desc"]]:[["created_at","desc"],["__name__","desc"]],limit,startAfter:cursor?JSON.parse(cursor):undefined,offset:cursor?0:(Math.min(page,500)-1)*limit}),
      adminDb.count("comments",{where})
    ]);
    const last=rows.at(-1);return {comments:await attachMeta(rows,currentUserId),totalCount,nextCursor:last?JSON.stringify([...(sort==="top"?[last.likes]:[]),last.created_at,last.id]):undefined};
  } catch (err) {
    unstable_rethrow(err);
    console.error("Error fetching comments:", err);
    return { comments: [], totalCount: 0, error: "Failed to load comments." };
  }
}

export async function fetchCommentReplies({ parentCommentId, currentUserId }: { parentCommentId: string; currentUserId?: string | null }): Promise<Comment[]> {
  if (!isFirebaseConfigured || !hasServiceAccount()) return [];
  try {
    const rows = await adminDb.list<Record<string, any>>("comments", { where: [["parent_comment_id", "==", parentCommentId], ["status", "==", "active"]] });
    rows.sort((a, b) => (a.created_at as string).localeCompare(b.created_at as string));
    return await attachMeta(rows, currentUserId);
  } catch (err) {
    unstable_rethrow(err);
    console.error("Error fetching comment replies:", err);
    return [];
  }
}

export async function refreshCommentCount(id?:string|null){
  if(!id)return;
  try{
    const count=await adminDb.count("comments",{where:[["article_id","==",id],["status","==","active"]]});
    await adminDb.update("articles",id,{comment_count:count});
    await invalidateCollections(["articles"]);
  } catch (err) {
    unstable_rethrow(err);
    console.warn("Story count refresh failed");
  }
}

export async function postComment(
  userId: string,
  { destinationId, articleId, commentText, parentCommentId = null }: {
    destinationId?: string; articleId?: string; commentText: string; parentCommentId?: string | null;
  },
): Promise<{ comment: Comment | null; error: string | null }> {
  const text = commentText.trim();
  if (!text) return { comment: null, error: "Comment content cannot be empty." };
  if (text.length > MAX_LEN) return { comment: null, error: `Comments are limited to ${MAX_LEN} characters.` };
  if (!!destinationId === !!articleId) return { comment: null, error: "Invalid comment target." };

  try {
    const blocked = await contributorError(userId);
    if (blocked) return { comment: null, error: blocked };

    const target = destinationId
      ? await adminDb.get("destinations", destinationId)
      : await adminDb.get("articles", articleId as string);
    if (!target || target.status!=="published") return { comment: null, error: "Comment target not found." };
    if (destinationId && (target as Record<string, unknown>).content_type === "food") {
      return { comment: null, error: "Comments are only available on tourist destinations, not food dishes." };
    }

    if (parentCommentId) {
      const parent = await adminDb.get<Record<string, any>>("comments", parentCommentId);
      if (!parent || parent.status!=="active" || parent.parent_comment_id) return { comment: null, error: "You can only reply to top-level comments." };
      if ((parent.destination_id ?? null) !== (destinationId ?? null) || (parent.article_id ?? null) !== (articleId ?? null)) {
        return { comment: null, error: "Invalid reply target." };
      }
    }

    const now = new Date().toISOString();
    const row = {
      destination_id: destinationId ?? null, article_id: articleId ?? null, parent_comment_id: parentCommentId,
      user_id: userId, comment: text, status: "active", likes: 0, created_at: now, updated_at: now, edited_at: null,
    };
    const id = await adminDb.create("comments", row);
    await refreshCommentCount(articleId);
    const [comment] = await attachMeta([{ id, ...row }], userId);
    return { comment, error: null };
  } catch (err) {
    unstable_rethrow(err);
    console.error("Failed to post comment:", err);
    return { comment: null, error: "Failed to post comment." };
  }
}

/**
 * Who may change a comment:
 *  - staff (admin/moderator, active): delete at any time (moderation);
 *  - the author: only while ACTIVE (not suspended/banned) and within 24 h of the ORIGINAL created_at.
 * Time is measured on the server from the stored, immutable created_at.
 */
async function canModify(userId: string, commentId: string, staffMayAct: boolean) {
  const c = await adminDb.get<Record<string, any>>("comments", commentId);
  if (!c) return { ok: false as const, error: "Comment not found." };
  const role = await adminDb.get<Record<string, any>>("roles", userId);
  const staff = role?.status === "active" && (role.role === "admin" || role.role === "moderator" || role.is_super_admin === true);
  if (staff && staffMayAct) return { ok: true as const, c };
  if (c.user_id !== userId) return { ok: false as const, error: "You can only change your own comments." };
  const blocked = await contributorError(userId);
  if (blocked) return { ok: false as const, error: blocked };
  if (!isWithinEditWindow(c.created_at)) return { ok: false as const, error: "Comments can only be edited or deleted within 24 hours of posting." };
  return { ok: true as const, c };
}

export async function updateCommentText(userId: string, { commentId, newText }: { commentId: string; newText: string }) {
  const text = newText.trim();
  if (!text) return { success: false, error: "Comment cannot be empty." };
  if (text.length > MAX_LEN) return { success: false, error: `Comments are limited to ${MAX_LEN} characters.` };
  try {
    // Editing is owner-only (staff moderate via status, not by rewriting words).
    const check = await canModify(userId, commentId, false);
    if (!check.ok) return { success: false, error: check.error };
    const now = new Date().toISOString();
    await adminDb.update("comments", commentId, { comment: text, edited_at: now, updated_at: now });
    return { success: true, error: null };
  } catch (err) {
    unstable_rethrow(err);
    console.error("Failed to update comment:", err);
    return { success: false, error: "Failed to update comment." };
  }
}

/** Deletes a comment plus its replies, likes and reports. */
export async function deleteCommentCascade(commentId: string): Promise<void> {
  const source=await adminDb.get("comments",commentId);
  const replies = await adminDb.list("comments", { where: [["parent_comment_id", "==", commentId]], select: ["status"] });
  const ids = [commentId, ...replies.map((r) => r.id)];
  const [likes, reports] = await Promise.all([
    Promise.all(ids.map((id) => adminDb.list("comment_likes", { where: [["comment_id", "==", id]], select: ["comment_id"] }))),
    Promise.all(ids.map((id) => adminDb.list("reports", { where: [["comment_id", "==", id]], select: ["comment_id"] }))),
  ]);
  const ops = [
    ...ids.map((id) => ({ op: "delete" as const, col: "comments", id })),
    ...likes.flat().map((d) => ({ op: "delete" as const, col: "comment_likes", id: d.id })),
    ...reports.flat().map((d) => ({ op: "delete" as const, col: "reports", id: d.id })),
  ];
  for (const part of chunk(ops, 400)) await adminDb.batch(part);
  await refreshCommentCount(source?.article_id);
}

export async function deleteCommentItem(userId: string, commentId: string) {
  try {
    const check = await canModify(userId, commentId, true);
    if (!check.ok) return { success: false, error: check.error };
    await deleteCommentCascade(commentId);
    return { success: true, error: null };
  } catch (err) {
    unstable_rethrow(err);
    console.error("Failed to delete comment:", err);
    return { success: false, error: "Failed to delete comment." };
  }
}

export async function toggleCommentLike(userId: string, commentId: string) {
  try {
    const blocked = await contributorError(userId);
    if (blocked) return { userHasLiked: false, newCount: 0, error: blocked };
    const comment = await adminDb.get("comments", commentId);
    if (!comment) return { userHasLiked: false, newCount: 0, error: "Comment not found." };
    const likeId = `${commentId}_${userId}`;
    const existing = await adminDb.get("comment_likes", likeId);
    if (existing) await adminDb.delete("comment_likes", likeId);
    else await adminDb.set("comment_likes", likeId, { comment_id: commentId, user_id: userId, created_at: new Date().toISOString() });
    const newCount = await adminDb.count("comment_likes", { where: [["comment_id", "==", commentId]] });
    await adminDb.update("comments", commentId, { likes: newCount });
    return { userHasLiked: !existing, newCount, error: null };
  } catch (err) {
    unstable_rethrow(err);
    console.error("Failed to toggle like:", err);
    return { userHasLiked: false, newCount: 0, error: "Failed to update like." };
  }
}

const REASONS: CommentReportReason[] = ["spam", "harassment", "hate_speech", "inappropriate", "misinformation", "scam", "other"];

export async function reportCommentItem(userId: string, { commentId, reason, details }: { commentId: string; reason: CommentReportReason; details?: string }) {
  if (!REASONS.includes(reason)) return { success: false, error: "Invalid report reason." };
  try {
    const blocked = await contributorError(userId);
    if (blocked) return { success: false, error: blocked };
    if (!(await adminDb.get("comments", commentId))) return { success: false, error: "Comment not found." };
    // Deterministic id => one report per user per comment.
    await adminDb.create("reports", {
      target_type: "comment", comment_id: commentId, reported_by: userId, reason, details: details?.trim().slice(0, 1000) || null,
      status: "open", reviewed_by: null, reviewed_at: null, created_at: new Date().toISOString(),
    }, `${commentId}_${userId}`);
    return { success: true, error: null };
  } catch (err) {
    unstable_rethrow(err);
    if ((err as { status?: number }).status === 409) return { success: false, error: "You have already reported this comment." };
    console.error("Failed to report comment:", err);
    return { success: false, error: "Failed to report comment." };
  }
}
