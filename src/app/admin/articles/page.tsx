import { requireRole } from "@/lib/auth";
import { adminDb } from "@/lib/firebase/firestore";
import { withPerson } from "@/lib/db/joins";
import {
  Badge,
  GlassCard,
  PageTitle,
  actionBtn,
  dangerBtn,
  tableClass,
  tdClass,
  thClass,
} from "@/components/admin/ui";
import { setArticleStatusAction, toggleArticleFeaturedAction } from "../actions";

export const dynamic = "force-dynamic";

interface PageProps {
  searchParams: Promise<{ status?: string }>;
}

export default async function AdminArticlesPage({ searchParams }: PageProps) {
  await requireRole("admin");
  const { status } = await searchParams;

  const raw = await adminDb.list<Record<string, any>>("articles", {
    select: ["title", "slug", "status", "featured", "author_id", "created_at", "published_at", "views"],
    ...(status && ["draft", "pending", "published", "rejected"].includes(status) ? { where: [["status", "==", status]] } : {}),
  });
  raw.sort((a, b) => String(b.created_at ?? "").localeCompare(String(a.created_at ?? "")));
  const articles = await withPerson(raw.slice(0, 50), "author_id", "author");

  return (
    <div>
      <PageTitle title="Articles" subtitle="Community stories awaiting review" />

      <div className="mb-4 flex gap-2 text-sm">
        {["", "pending", "published", "draft", "rejected"].map((s) => (
          <a
            key={s || "all"}
            href={s ? `/admin/articles?status=${s}` : "/admin/articles"}
            className={`rounded-full px-3 py-1.5 transition-colors ${
              (status ?? "") === s ? "bg-spice text-white" : "bg-white/10 text-white/70 hover:bg-white/20"
            }`}
          >
            {s || "All"}
          </a>
        ))}
      </div>

      <GlassCard className="overflow-x-auto p-0">
        <table className={tableClass}>
          <thead>
            <tr>
              <th className={thClass}>Title</th>
              <th className={thClass}>Author</th>
              <th className={thClass}>Status</th>
              <th className={thClass}>Views</th>
              <th className={thClass}>Created</th>
              <th className={thClass}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {articles.length === 0 && (
              <tr>
                <td colSpan={6} className={`${tdClass} py-8 text-center text-white/40`}>
                  No articles yet.
                </td>
              </tr>
            )}
            {articles.map((a) => {
              const author = a.author as unknown as { full_name: string | null; email: string | null } | null;
              return (
                <tr key={a.id} className="hover:bg-white/5">
                  <td className={tdClass}>
                    <span className="font-medium text-white">{a.title}</span>
                    {a.featured && <Badge tone="sand">Featured</Badge>}
                  </td>
                  <td className={tdClass}>{author?.full_name ?? author?.email ?? "—"}</td>
                  <td className={tdClass}>
                    <Badge
                      tone={
                        a.status === "published" ? "green"
                        : a.status === "pending" ? "orange"
                        : a.status === "rejected" ? "red"
                        : "neutral"
                      }
                    >
                      {a.status}
                    </Badge>
                  </td>
                  <td className={tdClass}>{a.views}</td>
                  <td className={tdClass}>{new Date(a.created_at).toLocaleDateString()}</td>
                  <td className={tdClass}>
                    <div className="flex flex-wrap gap-1.5">
                      {a.status !== "published" && (
                        <form action={setArticleStatusAction}>
                          <input type="hidden" name="id" value={a.id} />
                          <input type="hidden" name="status" value="published" />
                          <button type="submit" className={actionBtn}>Approve</button>
                        </form>
                      )}
                      {a.status !== "rejected" && (
                        <form action={setArticleStatusAction}>
                          <input type="hidden" name="id" value={a.id} />
                          <input type="hidden" name="status" value="rejected" />
                          <button type="submit" className={dangerBtn}>Reject</button>
                        </form>
                      )}
                      <form action={toggleArticleFeaturedAction}>
                        <input type="hidden" name="id" value={a.id} />
                        <input type="hidden" name="featured" value={String(!a.featured)} />
                        <button type="submit" className={actionBtn}>
                          {a.featured ? "Unfeature" : "Feature"}
                        </button>
                      </form>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </GlassCard>
    </div>
  );
}
