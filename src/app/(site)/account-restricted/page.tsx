import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { getContributorState, restrictionMessage } from "@/lib/auth/guards";

export const metadata: Metadata = { title: "Account restricted", robots: { index: false } };

export default async function AccountRestrictedPage() {
  const user = await requireUser("/account-restricted");
  const state = await getContributorState(user.uid);
  return (
    <div className="mx-auto max-w-xl px-4 py-20 text-center">
      <h1 className="font-display text-2xl font-semibold text-kerala-green">
        {state.status === "active" ? "Your account is in good standing" : "Account restricted"}
      </h1>
      <p className="mt-4 text-sm leading-relaxed text-ink-soft">
        {state.status === "active" ? "You can contribute normally." : restrictionMessage(state)}
      </p>
      {state.reason && state.status !== "active" && (
        <p className="mt-3 rounded-2xl bg-card-beige shadow-card px-4 py-3 text-sm text-ink">Reason: {state.reason}</p>
      )}
      <Link href="/" className="mt-8 inline-block rounded-full bg-kerala-green px-6 py-2.5 text-sm font-semibold text-white">
        Back to home
      </Link>
    </div>
  );
}
