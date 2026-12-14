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
  searchParams: Promise<{ status?: string;after?:string;before?:string }>;
}

export default async function AdminArticlesPage({ searchParams }: PageProps) {
  await requireRole("admin");
  const { status,after,before } = await searchParams;
  const url=(direction:string,row:{id:string;created_at?:any})=>"/admin/articles?"+new URLSearchParams({status:status??"",[direction]:JSON.stringify([row.created_at,row.id])});
  const dir=before?"asc":"desc";
  const cursor=after||before;
  const ranked=await adminDb.list("articles",{where:[["featured","==",true]],select:["title","featured_order","status"]});
  ranked.sort((a,b)=>(a.featured_order??Infinity)-(b.featured_order??Infinity)||a.id.localeCompare(b.id));
  const raw = await adminDb.list<Record<string, any>>("articles", {
    orderBy:[["created_at",dir],["__name__",dir]],startAfter:cursor?JSON.parse(cursor):undefined,limit:51,
    select: ["title", "slug", "status", "featured", "featured_order", "author_id", "created_at", "published_at", "views"],
    ...(status && ["draft", "pending", "published", "rejected", "archived"].includes(status) ? { where: [["status", "==", status]] } : {}),
  });
  const visible=raw.slice(0,50);
  if(before)visible.reverse();
  const articles=await withPerson(visible,"author_id","author");
  return (
    <div>
      <PageTitle title="Articles & featured stories" subtitle="Approve community stories, archive old ones, and choose which published stories are featured on the homepage" />

      <div className="mb-4 flex flex-wrap gap-2 text-sm">
        {["", "pending", "published", "draft", "archived", "rejected"].map((s) => (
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

      <details className="mb-4 rounded-xl bg-white/5 p-4"><summary>Order Featured Stories</summary>
      {ranked.map((a,i)=><form className="flex items-center gap-3 py-2" key={a.id} action={toggleArticleFeaturedAction}>
        <input type="hidden" name="id" value={a.id}/><input type="hidden" name="featured" value="true"/>
        <span className="flex-1">{i+1}. {a.title}</span>
        {[-1,1].map(step=><button key={step} className={actionBtn} disabled={a.status!=="published"||i+step<0||i+step>=ranked.length} name="featured_order" value={i+step+1} aria-label={`Move ${a.title} ${step<0?"up":"down"}`}>{step<0?"Move up":"Move down"}</button>)}
      </form>)}</details>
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
                      {a.status === "published" && (
                        <form action={setArticleStatusAction}>
                          <input type="hidden" name="id" value={a.id} />
                          <input type="hidden" name="status" value="archived" />
                          <button type="submit" className={actionBtn}>Archive</button>
                        </form>
                      )}
                      {a.status !== "rejected" && a.status !== "archived" && (
                        <form action={setArticleStatusAction}>
                          <input type="hidden" name="id" value={a.id} />
                          <input type="hidden" name="status" value="rejected" />
                          <button type="submit" className={dangerBtn}>Reject</button>
                        </form>
                      )}
                      {a.featured && <form action={toggleArticleFeaturedAction}>
                        <input type="hidden" name="id" value={a.id}/>
                        <input type="hidden" name="featured" value="true"/>
                        <input aria-label="Homepage position" type="number" min="1" max="9999" required name="featured_order" defaultValue={a.featured_order ?? ""} className="w-16 rounded bg-black/30 p-1"/>
                        <button className={actionBtn}>Save order</button>
                      </form>}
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
      <nav className="flex gap-4 p-3">{visible.length>0&&(after||before&&raw.length>50)&&<a href={url("before",visible[0])}>Previous</a>}{visible.length>0&&(before||raw.length>50)&&<a href={url("after",visible[visible.length-1])}>Next</a>}</nav>
    </div>
  );
}
