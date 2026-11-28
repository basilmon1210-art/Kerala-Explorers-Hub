import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import AuthShell from "@/components/auth/AuthShell";
import { getSessionProfile, homeForRole } from "@/lib/auth";
import { SignInForm } from "@/components/auth/AuthForms";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Login" };

interface PageProps {
  searchParams: Promise<{ error?: string; message?: string; next?: string }>;
}

export default async function LoginPage({ searchParams }: PageProps) {
  const { error, message, next } = await searchParams;

  // Already signed in → send to role home.
  const session = await getSessionProfile();
  if (session) redirect(homeForRole(session.profile.role));

  return (
    <AuthShell title="Welcome back" subtitle="Sign in to continue exploring">
      {error && (
        <p className="mb-4 rounded-xl border border-red-400/30 bg-red-500/10 px-4 py-2.5 text-sm text-red-300">
          {error}
        </p>
      )}
      <SignInForm next={next} message={message} />

      <div className="mt-6 flex items-center justify-between text-sm">
        <Link href="/forgot-password" className="text-white/60 hover:text-sand">
          Forgot password?
        </Link>
        <Link href="/signup" className="text-sand hover:text-white">
          Create account
        </Link>
      </div>
    </AuthShell>
  );
}
