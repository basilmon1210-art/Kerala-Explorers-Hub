import {limited} from "@/lib/limit";
import { NextResponse, type NextRequest } from "next/server";
import { getSessionUser } from "@/lib/auth";
import * as server from "@/services/commentServer";
import type { CommentReportReason } from "@/types/entities";

const noStore = { "Cache-Control": "no-store" };
const str = (v: unknown) => (typeof v === "string" && v.length <= 2100 ? v : undefined);
const id = (v: unknown) => (typeof v === "string" && /^[A-Za-z0-9_-]{1,80}$/.test(v) ? v : undefined);

/** GET ?kind=list|replies — public read; viewer id (for "liked" state) comes from the session. */
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const user = await getSessionUser();
  const currentUserId = user?.uid ?? null;
  if (sp.get("kind") === "replies") {
    const parentCommentId = id(sp.get("parent"));
    if (!parentCommentId) return NextResponse.json({ error: "Bad request" }, { status: 400 });
    return NextResponse.json(await server.fetchCommentReplies({ parentCommentId, currentUserId }), { headers: noStore });
  }
  const destinationId = id(sp.get("destination"));
  const articleId = id(sp.get("article"));
  if (!destinationId && !articleId) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  const data = await server.fetchDestinationComments({
    destinationId, articleId, currentUserId,
    sort: sp.get("sort") === "top" ? "top" : "newest",
    cursor:sp.get("cursor")?.slice(0,2000),page: Math.max(1, Number(sp.get("page")) || 1),
    limit: Math.min(50, Math.max(1, Number(sp.get("limit")) || 10)),
  });
  return NextResponse.json(data, { headers: noStore });
}

/** POST { op, ... } — every write requires a verified session. */
export async function POST(req: NextRequest) {
  const origin = req.headers.get("origin");
  if (origin && origin !== req.nextUrl.origin) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const user = await getSessionUser();
  const b = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!b) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  if (!user) return NextResponse.json({ error: "You must be signed in." }, { status: 401, headers: noStore });

  if(limited("comments:"+user.uid,40))return NextResponse.json({error:"Try again shortly."},{status:429});
  switch (b.op) {
    case "post":
      return NextResponse.json(
        await server.postComment(user.uid, {
          destinationId: id(b.destinationId), articleId: id(b.articleId),
          commentText: str(b.commentText) ?? "", parentCommentId: id(b.parentCommentId) ?? null,
        }), { headers: noStore });
    case "update":
      return NextResponse.json(await server.updateCommentText(user.uid, { commentId: id(b.commentId) ?? "", newText: str(b.newText) ?? "" }), { headers: noStore });
    case "delete":
      return NextResponse.json(await server.deleteCommentItem(user.uid, id(b.commentId) ?? ""), { headers: noStore });
    case "like":
      return NextResponse.json(await server.toggleCommentLike(user.uid, id(b.commentId) ?? ""), { headers: noStore });
    case "report":
      return NextResponse.json(
        await server.reportCommentItem(user.uid, {
          commentId: id(b.commentId) ?? "", reason: b.reason as CommentReportReason, details: str(b.details),
        }), { headers: noStore });
    default:
      return NextResponse.json({ error: "Unknown operation" }, { status: 400 });
  }
}
