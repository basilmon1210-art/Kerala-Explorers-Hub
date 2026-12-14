import type { Comment, CommentReportReason } from "@/types/entities";

/**
 * Browser-side comment API. Every call goes through /api/comments, where the
 * server verifies the Firebase session and enforces ownership / time-window /
 * validation rules (see services/commentServer.ts).
 */

export { isWithinEditWindow } from "@/lib/comments/window";

async function post<T>(body: Record<string, unknown>, fallback: T): Promise<T> {
  try {
    const res = await fetch("/api/comments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = (await res.json()) as T & { error?: string };
    if (!res.ok && !("error" in data)) return fallback;
    return data;
  } catch {
    return fallback;
  }
}

export async function fetchDestinationComments({
  destinationId, articleId, sort = "newest", cursor,page = 1, limit = 10,
}: {
  destinationId?: string; articleId?: string; sort?: "top" | "newest"; cursor?:string;page?: number; limit?: number; currentUserId?: string | null;
}): Promise<{ comments: Comment[];nextCursor?:string; totalCount: number; error?: string }> {
  const qs = new URLSearchParams({ sort, page: String(page), limit: String(limit) });
  if(cursor)qs.set("cursor",cursor); if (articleId) qs.set("article", articleId);
  else if (destinationId) qs.set("destination", destinationId);
  try {
    const res = await fetch(`/api/comments?${qs}`, { cache: "no-store" });
    if (!res.ok) throw new Error(String(res.status));
    return await res.json();
  } catch {
    return { comments: [], totalCount: 0, error: "Failed to load comments." };
  }
}

export async function fetchCommentReplies({ parentCommentId }: { parentCommentId: string; currentUserId?: string | null }): Promise<Comment[]> {
  try {
    const res = await fetch(`/api/comments?kind=replies&parent=${encodeURIComponent(parentCommentId)}`, { cache: "no-store" });
    return res.ok ? await res.json() : [];
  } catch {
    return [];
  }
}

export const postComment = (p: { destinationId?: string; articleId?: string; commentText: string; parentCommentId?: string | null }) =>
  post<{ comment: Comment | null; error: string | null }>({ op: "post", ...p }, { comment: null, error: "Failed to post comment." });

export const updateCommentText = (p: { commentId: string; newText: string }) =>
  post<{ success: boolean; error: string | null }>({ op: "update", ...p }, { success: false, error: "Failed to update comment." });

export const deleteCommentItem = (commentId: string) =>
  post<{ success: boolean; error: string | null }>({ op: "delete", commentId }, { success: false, error: "Failed to delete comment." });

export const toggleCommentLike = (commentId: string) =>
  post<{ userHasLiked: boolean; newCount: number; error: string | null }>({ op: "like", commentId }, { userHasLiked: false, newCount: 0, error: "Failed to update like." });

export const reportCommentItem = (p: { commentId: string; reason: CommentReportReason; details?: string }) =>
  post<{ success: boolean; error: string | null }>({ op: "report", ...p }, { success: false, error: "Failed to report comment." });
