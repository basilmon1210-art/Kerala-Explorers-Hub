import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { publicDb } from "@/lib/firebase/firestore";
import { isFirebaseConfigured } from "@/lib/firebase/config";
import { badgesForUsers } from "@/lib/badges/lookup";
import UserBadges from "@/components/common/UserBadges";
import OwnAvatarUpload from "@/components/common/OwnAvatarUpload";
import Link from "next/link";

export const metadata: Metadata = { title: "Contributor profile", robots: { index: false } };
export const dynamic = "force-dynamic";

/** Public contributor profile: display name, badges and approved-contribution counts only. */
export default async function ProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isFirebaseConfigured || !/^[A-Za-z0-9_-]{1,128}$/.test(id)) notFound();
  const [profile, badgeMap, photos, stories] = await Promise.all([
    publicDb.get<Record<string, any>>("userProfiles", id),
    badgesForUsers([id]),
    publicDb.count("destinationPhotos", { where: [["owner_uid", "==", id], ["status", "==", "approved"]] }),
    publicDb.count("articles", { where: [["author_id", "==", id], ["status", "==", "published"]] }),
  ]);
  if (!profile) notFound();
  const badges = badgeMap.get(id) ?? [];
  const name = profile.full_name || profile.username || "Community member";
  return (
    <div className="mx-auto max-w-2xl px-4 py-16 text-center">
      {profile.avatar_url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={profile.avatar_url} alt="" className="mx-auto mb-4 h-24 w-24 rounded-full object-cover" referrerPolicy="no-referrer" />
      )}
      <h1 className="font-display text-3xl font-semibold text-kerala-green">{name}</h1>
      <OwnAvatarUpload profileId={id} current={profile.avatar_url ?? null} />
      <p className="mt-4"><Link href={`/messages?to=${id}`} className="inline-block rounded-full border border-kerala-green px-4 py-1.5 text-sm font-medium text-kerala-green hover:bg-kerala-green hover:text-white">Message</Link></p>
      <p className="mt-3"><UserBadges badges={badges} max={6} /></p>
      {profile.bio && <p className="mt-4 text-sm leading-relaxed text-ink-soft">{profile.bio}</p>}
      <dl className="mt-8 grid grid-cols-2 gap-4 text-sm">
        <div className="rounded-2xl bg-card-beige shadow-card p-5"><dt className="text-ink-soft">Published stories</dt><dd className="mt-1 font-display text-2xl font-bold text-kerala-green">{stories}</dd></div>
        <div className="rounded-2xl bg-card-beige shadow-card p-5"><dt className="text-ink-soft">Approved photos</dt><dd className="mt-1 font-display text-2xl font-bold text-kerala-green">{photos}</dd></div>
      </dl>
    </div>
  );
}
