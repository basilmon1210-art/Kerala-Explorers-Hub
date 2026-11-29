import type { PublicBadge } from "@/lib/badges/lookup";

const TONE: Record<string, string> = {
  green: "bg-kerala-green/10 text-kerala-green",
  spice: "bg-spice/10 text-spice",
  sand: "bg-sand-light text-ink",
  blue: "bg-ink/10 text-ink",
};

/** Compact badge chips shown beside a username (comments, photos, stories, profiles). */
export default function UserBadges({ badges, max = 3 }: { badges?: PublicBadge[] | null; max?: number }) {
  if (!badges?.length) return null;
  const shown = badges.slice(0, max);
  return (
    <span className="inline-flex flex-wrap items-center gap-1 align-middle">
      {shown.map((b) => (
        <span
          key={b.id}
          title={`${b.name} — ${b.description}`}
          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold leading-none ${TONE[b.color] ?? TONE.green}`}
        >
          <span aria-hidden>{b.icon}</span>
          {b.name}
        </span>
      ))}
      {badges.length > max && <span className="text-[11px] text-ink-soft">+{badges.length - max}</span>}
    </span>
  );
}
