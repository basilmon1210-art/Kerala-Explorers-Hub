import Link from "next/link";
import { actionBtn, inputClass } from "@/components/admin/ui";

export function Breadcrumbs({ trail }: { trail: Array<{ label: string; href?: string }> }) {
  return (
    <nav aria-label="Breadcrumb" className="mb-4 flex flex-wrap items-center gap-1.5 text-sm text-white/50">
      {trail.map((t, i) => (
        <span key={t.label} className="flex items-center gap-1.5">
          {i > 0 && <span aria-hidden>›</span>}
          {t.href ? <Link href={t.href} className="hover:text-white">{t.label}</Link> : <span className="text-white">{t.label}</span>}
        </span>
      ))}
    </nav>
  );
}

/** GET form: search + sort. Server-rendered, no JavaScript. */
export function Toolbar({ q, sort, sorts, placeholder, extra }: { q?: string; sort?: string; sorts: Array<[string, string]>; placeholder: string; extra?: React.ReactNode }) {
  return (
    <form method="get" className="mb-5 flex flex-wrap items-center gap-2">
      <input type="search" name="q" defaultValue={q} placeholder={placeholder} aria-label={placeholder} className={`${inputClass} w-full sm:w-64`} />
      {extra}
      <select name="sort" defaultValue={sort ?? sorts[0][0]} aria-label="Sort by" className={inputClass}>
        {sorts.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
      <button className={actionBtn}>Apply</button>
    </form>
  );
}

/** A folder: the whole card opens it; edit/delete live in separate controls below (no nested interactive elements). */
export function FolderCard({ href, icon, image, title, description, chips, muted, children }: {
  href: string; icon?: string | null; image?: string | null; title: string; description?: string | null; chips: string[]; muted?: boolean; children?: React.ReactNode;
}) {
  return (
    <div className={`flex flex-col rounded-2xl border border-white/5 bg-[#252525] transition-colors hover:border-purple-400/30 ${muted ? "opacity-60" : ""}`}>
      <Link href={href} className="group flex-1 p-4 outline-none focus-visible:ring-2 focus-visible:ring-purple-400/60 rounded-t-2xl">
        <div className="flex items-start gap-3">
          <div className="relative grid h-12 w-14 shrink-0 place-items-center overflow-hidden rounded-lg rounded-tl-none bg-purple-500/15 text-2xl before:absolute before:-top-1 before:left-0 before:h-1.5 before:w-6 before:rounded-t before:bg-purple-500/30">
            {image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={image} alt="" loading="lazy" className="h-full w-full object-cover" />
            ) : (
              <span aria-hidden>{icon || "📁"}</span>
            )}
          </div>
          <div className="min-w-0">
            <h3 className="truncate font-medium text-white group-hover:text-purple-300">{title}</h3>
            {description && <p className="mt-0.5 line-clamp-2 text-xs text-white/50">{description}</p>}
          </div>
        </div>
        <p className="mt-3 flex flex-wrap gap-1.5">
          {chips.map((c) => <span key={c} className="rounded-full bg-white/5 px-2 py-0.5 text-[11px] text-white/60">{c}</span>)}
        </p>
      </Link>
      {children && <div className="border-t border-white/5 px-4 py-2.5">{children}</div>}
    </div>
  );
}

/** The big "+" tile. Opens the creation form in place (native <details>: no JS, keyboard accessible). */
export function AddTile({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <details className="group rounded-2xl border-2 border-dashed border-white/10 open:col-span-full open:border-purple-400/40 open:bg-[#252525] open:p-5">
      <summary className="flex min-h-[7.5rem] cursor-pointer list-none flex-col items-center justify-center gap-1 rounded-2xl text-white/50 transition-colors hover:text-white group-open:min-h-0 group-open:flex-row group-open:justify-start group-open:gap-2 group-open:pb-4 group-open:text-white [&::-webkit-details-marker]:hidden">
        <span aria-hidden className="text-3xl leading-none group-open:text-xl">＋</span>
        <span className="text-sm font-medium">{label}</span>
      </summary>
      {children}
    </details>
  );
}
