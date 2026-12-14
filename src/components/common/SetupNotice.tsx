import { isFirebaseConfigured } from "@/lib/firebase/config";

/**
 * Shown on public pages when Firebase env vars are missing.
 * The app never falls back to mock data — connect a real project instead.
 */
export default function SetupNotice() {
  if (isFirebaseConfigured) return null;
  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <div className="rounded-3xl border border-spice/30 bg-sand-light/50 p-8 text-center">
        <h2 className="font-display text-xl font-semibold text-kerala-green">
          Connect your Firebase project
        </h2>
        <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-ink-soft">
          No database is configured yet, so there&apos;s nothing to show. Add the{" "}
          <code className="rounded bg-white px-1.5 py-0.5 text-xs">NEXT_PUBLIC_FIREBASE_*</code> variables to{" "}
          <code className="rounded bg-white px-1.5 py-0.5 text-xs">.env.local</code>, deploy the rules in{" "}
          <code className="rounded bg-white px-1.5 py-0.5 text-xs">firebase/</code>, and restart the dev server. See{" "}
          <code className="rounded bg-white px-1.5 py-0.5 text-xs">docs/FIREBASE.md</code>.
        </p>
      </div>
    </div>
  );
}
