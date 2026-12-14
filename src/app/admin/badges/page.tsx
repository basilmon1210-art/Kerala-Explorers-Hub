import { requireRole } from "@/lib/auth";
import { adminDb } from "@/lib/firebase/firestore";
import { personBriefs } from "@/lib/db/joins";
import { Badge, ErrorBanner, Field, GlassCard, PageTitle, actionBtn, dangerBtn, inputClass, primaryBtn } from "@/components/admin/ui";
import { assignBadgeAction, deleteBadgeAction, installDefaultBadgesAction, installExtraBadgesAction, revokeBadgeAction, saveBadgeAction } from "../badge-actions";

export const dynamic = "force-dynamic";

interface BadgeDoc { id: string; name: string; slug: string; description: string; icon: string; color: string; kind: "manual" | "auto"; rule: { type: string; threshold: number } | null; is_active: boolean; display_order: number; is_tick?: boolean; is_public?: boolean }

function BadgeForm({ b }: { b?: BadgeDoc }) {
  return (
    <form action={saveBadgeAction} className="grid gap-3 md:grid-cols-2">
      {b && <input type="hidden" name="id" value={b.id} />}
      <Field label="Name" name="name" defaultValue={b?.name} required />
      <Field label="Slug" name="slug" defaultValue={b?.slug} placeholder="auto from name" />
      <Field label="Icon (emoji)" name="icon" defaultValue={b?.icon} />
      <label className="flex flex-col gap-1">
        <span className="text-xs font-medium uppercase tracking-wide text-white/50">Colour</span>
        <select name="color" defaultValue={b?.color ?? "green"} className={inputClass}>
          {["green", "spice", "sand", "blue"].map((c) => <option key={c}>{c}</option>)}
        </select>
      </label>
      <div className="md:col-span-2"><Field label="Description (shown on hover)" name="description" defaultValue={b?.description} textarea /></div>
      <label className="flex flex-col gap-1">
        <span className="text-xs font-medium uppercase tracking-wide text-white/50">How it is earned</span>
        <select name="kind" defaultValue={b?.kind ?? "manual"} className={inputClass}>
          <option value="manual">Manually verified by an administrator</option>
          <option value="auto">Automatically from approved contributions</option>
        </select>
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1">
          <span className="text-xs font-medium uppercase tracking-wide text-white/50">Auto rule</span>
          <select name="rule_type" defaultValue={b?.rule?.type ?? "contributions"} className={inputClass}>
            <option value="approved_photos">Approved photos</option>
            <option value="published_stories">Published stories</option>
            <option value="contributions">Photos + stories</option>
          </select>
        </label>
        <Field label="Threshold" name="threshold" type="number" defaultValue={b?.rule?.threshold ?? ""} />
      </div>
      <Field label="Priority / display order (lower shows first)" name="display_order" type="number" defaultValue={b?.display_order ?? 0} />
      <div className="flex flex-col gap-2 self-end text-sm text-white/80">
        <label className="flex items-center gap-2"><input type="checkbox" name="is_active" defaultChecked={b ? b.is_active : true} className="accent-spice" /> Active</label>
        <label className="flex items-center gap-2"><input type="checkbox" name="is_public" defaultChecked={b ? b.is_public !== false : true} className="accent-spice" /> Visible on the site</label>
        <label className="flex items-center gap-2"><input type="checkbox" name="is_tick" defaultChecked={b?.is_tick === true} className="accent-spice" /> Show as the blue verification tick</label>
      </div>
      <div className="md:col-span-2"><button type="submit" className={primaryBtn}>{b ? "Save badge" : "Create badge"}</button></div>
    </form>
  );
}

export default async function AdminBadgesPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  await requireRole("admin");
  const { error } = await searchParams;
  const [badges, grants] = await Promise.all([
    adminDb.list<BadgeDoc>("badges"),
    adminDb.list<{ badge_id: string; user_id: string; revoked?: boolean }>("userBadges", { select: ["badge_id", "user_id", "revoked"] }),
  ]);
  const holdersOf = new Map<string, string[]>();
  for (const g of grants) if (!g.revoked) holdersOf.set(g.badge_id, [...(holdersOf.get(g.badge_id) ?? []), g.user_id]);
  const people = await personBriefs([...holdersOf.values()].flatMap((ids) => ids.slice(0, 50)));
  badges.sort((a, b) => a.display_order - b.display_order);
  const holders = new Map<string, number>();
  for (const g of grants) if (!g.revoked) holders.set(g.badge_id, (holders.get(g.badge_id) ?? 0) + 1);

  return (
    <div>
      <PageTitle title="Badges" subtitle="Manual badges are verified by you; automatic badges are earned from approved contributions. Users can never grant themselves a badge." />
      <ErrorBanner message={error} />

      {badges.length === 0 && (
        <GlassCard className="mb-6">
          <p className="text-sm text-white/70">No badges yet. Install the six starting badges (Certified Local, Verified Explorer, Experienced Traveller, Trusted Contributor, Photography Contributor, Community Expert).</p>
          <form action={installDefaultBadgesAction} className="mt-3"><button className={primaryBtn}>Install default badges</button></form>
        </GlassCard>
      )}

      {!badges.some((b) => b.is_tick) && (
        <GlassCard className="mb-6">
          <p className="text-sm text-white/70">No blue verification tick yet. Install the example badges (Verified Account tick, Official Kerala Explorer, Featured Contributor, Travel Blogger, Community Member, Early Supporter) — all editable afterwards.</p>
          <form action={installExtraBadgesAction} className="mt-3"><button className={primaryBtn}>Install example badges</button></form>
        </GlassCard>
      )}

      <GlassCard className="mb-6">
        <details><summary className="cursor-pointer text-sm font-semibold text-white">＋ New badge</summary><div className="mt-4"><BadgeForm /></div></details>
      </GlassCard>

      <GlassCard className="mb-6">
        <h2 className="mb-3 text-sm font-semibold text-white">Assign a badge</h2>
        <form action={assignBadgeAction} className="grid gap-3 md:grid-cols-4">
          <Field label="User email" name="email" type="email" required />
          <label className="flex flex-col gap-1">
            <span className="text-xs font-medium uppercase tracking-wide text-white/50">Badge</span>
            <select name="badge_id" required className={inputClass}>{badges.filter((b) => b.is_active).map((b) => <option key={b.id} value={b.id}>{b.icon} {b.name}</option>)}</select>
          </label>
          <Field label="Verification note" name="note" placeholder="How was this verified?" help="Required for manually verified badges" />
          <div className="self-end"><button className={primaryBtn}>Assign</button></div>
        </form>
      </GlassCard>

      <div className="space-y-3">
        {badges.map((b) => (
          <GlassCard key={b.id}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-medium text-white">{b.icon} {b.name} <span className="ml-2 text-xs text-white/40">{b.slug}</span></p>
                <p className="mt-1 text-sm text-white/60">{b.description}</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <Badge tone={b.kind === "manual" ? "orange" : "green"}>{b.kind === "manual" ? "manual" : `auto: ${b.rule?.type} ≥ ${b.rule?.threshold}`}</Badge>
                  <Badge tone={b.is_active ? "green" : "red"}>{b.is_active ? "active" : "inactive"}</Badge>
                  <Badge tone="orange">{holders.get(b.id) ?? 0} holders</Badge>
                  {b.is_tick && <Badge tone="sand">blue tick</Badge>}
                  {b.is_public === false && <Badge tone="neutral">hidden</Badge>}
                </div>
              </div>
              <div className="flex flex-wrap items-start gap-2">
              <details>
                <summary className={`${actionBtn} inline-block cursor-pointer`}>Holders ({holders.get(b.id) ?? 0})</summary>
                <ul className="mt-3 w-[min(30rem,80vw)] space-y-1.5 text-sm">
                  {(holdersOf.get(b.id) ?? []).slice(0, 50).map((uid) => {
                    const p = people.get(uid);
                    return (
                      <li key={uid} className="flex items-center justify-between gap-3 rounded-lg bg-white/5 px-3 py-1.5">
                        <span className="truncate text-white/80">{p?.full_name ?? p?.username ?? uid} <span className="text-white/40">{p?.email}</span></span>
                        <form action={revokeBadgeAction}>
                          <input type="hidden" name="user_id" value={uid} />
                          <input type="hidden" name="badge_id" value={b.id} />
                          <input type="hidden" name="return_to" value="/admin/badges" />
                          <button className={dangerBtn}>{b.is_tick ? "Revoke verification" : "Revoke"}</button>
                        </form>
                      </li>
                    );
                  })}
                  {!(holdersOf.get(b.id)?.length) && <li className="text-white/40">No holders.</li>}
                </ul>
              </details>
              <details>
                <summary className={`${actionBtn} inline-block cursor-pointer`}>Edit</summary>
                <div className="mt-3 w-[min(44rem,80vw)]">
                  <BadgeForm b={b} />
                  <form action={deleteBadgeAction} className="mt-3"><input type="hidden" name="id" value={b.id} /><button className={dangerBtn}>Delete badge (removes all assignments)</button></form>
                </div>
              </details>
              </div>
            </div>
          </GlassCard>
        ))}
      </div>
    </div>
  );
}
