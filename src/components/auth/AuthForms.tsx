"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  GoogleAuthProvider,
  confirmPasswordReset,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from "@firebase/auth";
import { getClientAuth } from "@/lib/firebase/client";
import { authButton, authInput } from "@/components/auth/AuthShell";
import { AUTH_EVENT } from "@/lib/auth/events";

const errorBox =
  "mb-4 rounded-xl border border-red-400/30 bg-red-500/10 px-4 py-2.5 text-sm text-red-300";
const okBox = "mb-4 rounded-xl border border-sand/30 bg-sand/10 px-4 py-2.5 text-sm text-sand";
const googleBtn =
  "w-full rounded-xl border border-white/15 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-white/10 disabled:opacity-60";


function safeNext(next?: string | null): string | null {
  return next && next.startsWith("/") && !next.startsWith("//") && !next.includes("://") ? next : null;
}

function friendly(err: unknown): string {
  const code = (err as { code?: string })?.code ?? "";
  if (code.includes("invalid-credential") || code.includes("wrong-password") || code.includes("user-not-found"))
    return "Incorrect email or password";
  if (code.includes("email-already-in-use")) return "An account with this email already exists";
  if (code.includes("weak-password")) return "Password must be at least 8 characters";
  if (code.includes("too-many-requests")) return "Too many attempts. Please try again later";
  if (code.includes("popup-closed") || code.includes("cancelled-popup")) return "";
  if (code.includes("network")) return "Network error. Check your connection";
  return err instanceof Error && !code ? err.message : "Something went wrong. Please try again";
}

/** Exchange the Firebase ID token for the server session cookie. */
async function startServerSession(user: User): Promise<string> {
  const idToken = await user.getIdToken(true);
  const res = await fetch("/api/auth/session", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ idToken }),
  });
  const data = (await res.json().catch(() => ({}))) as { next?: string; error?: string };
  if (!res.ok) {
    await signOut(getClientAuth());
    throw new Error(data.error ?? "Sign-in failed");
  }
  window.dispatchEvent(new Event(AUTH_EVENT));
  return data.next ?? "/";
}

export async function signOutEverywhere(): Promise<void> {
  try {
    await signOut(getClientAuth());
  } finally {
    await fetch("/api/auth/session", { method: "DELETE" }).catch(() => {});
    window.dispatchEvent(new Event(AUTH_EVENT));
    window.location.assign("/");
  }
}

function useAuthFlow(next?: string | null) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function run(task: () => Promise<User>) {
    setError(null);
    setBusy(true);
    try {
      const dest = await startServerSession(await task());
      router.replace(safeNext(next) ?? dest);
      router.refresh();
    } catch (err) {
      const msg = friendly(err);
      if (msg) setError(msg);
      setBusy(false);
    }
  }
  return { error, busy, run, setError };
}

function GoogleButton({ flow }: { flow: ReturnType<typeof useAuthFlow> }) {
  return (
    <button
      type="button"
      disabled={flow.busy}
      className={googleBtn}
      onClick={() =>
        flow.run(async () => (await signInWithPopup(getClientAuth(), new GoogleAuthProvider())).user)
      }
    >
      Continue with Google
    </button>
  );
}

export function SignInForm({ next, message }: { next?: string | null; message?: string | null }) {
  const flow = useAuthFlow(next);
  return (
    <>
      {flow.error && <p className={errorBox}>{flow.error}</p>}
      {message && !flow.error && <p className={okBox}>{message}</p>}
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          void flow.run(
            async () =>
              (
                await signInWithEmailAndPassword(
                  getClientAuth(),
                  String(f.get("email")).trim(),
                  String(f.get("password")),
                )
              ).user,
          );
        }}
      >
        <input name="email" type="email" required placeholder="Email" className={authInput} />
        <input name="password" type="password" required placeholder="Password" className={authInput} />
        <button type="submit" disabled={flow.busy} className={authButton}>
          {flow.busy ? "Signing in…" : "Sign In"}
        </button>
      </form>
      <div className="mt-3">
        <GoogleButton flow={flow} />
      </div>
    </>
  );
}

export function SignUpForm() {
  const flow = useAuthFlow();
  return (
    <>
      {flow.error && <p className={errorBox}>{flow.error}</p>}
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const password = String(f.get("password"));
          if (password.length < 8) return flow.setError("Password must be at least 8 characters");
          void flow.run(async () => {
            const { user } = await createUserWithEmailAndPassword(
              getClientAuth(),
              String(f.get("email")).trim(),
              password,
            );
            const name = String(f.get("full_name") ?? "").trim();
            if (name) await updateProfile(user, { displayName: name });
            await sendEmailVerification(user).catch(() => {});
            return user;
          });
        }}
      >
        <input name="full_name" type="text" placeholder="Full name" className={authInput} />
        <input name="email" type="email" required placeholder="Email" className={authInput} />
        <input
          name="password"
          type="password"
          required
          minLength={8}
          placeholder="Password (8+ characters)"
          className={authInput}
        />
        <button type="submit" disabled={flow.busy} className={authButton}>
          {flow.busy ? "Creating account…" : "Create Account"}
        </button>
      </form>
      <div className="mt-3">
        <GoogleButton flow={flow} />
      </div>
    </>
  );
}

export function ForgotPasswordForm() {
  const [state, setState] = useState<{ error?: string; message?: string }>({});
  const [busy, setBusy] = useState(false);
  return (
    <>
      {state.error && <p className={errorBox}>{state.error}</p>}
      {state.message && <p className={okBox}>{state.message}</p>}
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          const email = String(new FormData(e.currentTarget).get("email")).trim();
          try {
            await sendPasswordResetEmail(getClientAuth(), email, {
              url: `${window.location.origin}/login`,
            });
          } catch (err) {
            // Do not reveal whether the account exists.
            if ((err as { code?: string }).code?.includes("too-many")) {
              setState({ error: "Too many attempts. Please try again later" });
              setBusy(false);
              return;
            }
          }
          setState({ message: "If that email exists, a reset link was sent" });
          setBusy(false);
        }}
      >
        <input name="email" type="email" required placeholder="Email" className={authInput} />
        <button type="submit" disabled={busy} className={authButton}>
          Send reset link
        </button>
      </form>
    </>
  );
}

/** Completes a reset started from the emailed link (`?oobCode=`). */
export function ResetPasswordForm({ oobCode }: { oobCode?: string | null }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  if (!oobCode) {
    return <p className={errorBox}>This reset link is missing or invalid. Request a new one.</p>;
  }
  return (
    <>
      {error && <p className={errorBox}>{error}</p>}
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          const password = String(new FormData(e.currentTarget).get("password"));
          if (password.length < 8) return setError("Password must be at least 8 characters");
          try {
            await confirmPasswordReset(getClientAuth(), oobCode, password);
            router.replace("/login?message=Password+updated.+Sign+in");
          } catch {
            setError("This reset link has expired or was already used");
          }
        }}
      >
        <input
          name="password"
          type="password"
          required
          minLength={8}
          placeholder="New password (8+ characters)"
          className={authInput}
        />
        <button type="submit" className={authButton}>
          Update password
        </button>
      </form>
    </>
  );
}
