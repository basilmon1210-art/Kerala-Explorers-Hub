import type { Metadata } from "next";
import Link from "next/link";
import AuthShell from "@/components/auth/AuthShell";
import { SignUpForm } from "@/components/auth/AuthForms";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Sign Up" };

export default function SignUpPage() {
  return (
    <AuthShell title="Create your account" subtitle="Join the Kerala Explorer community">
      <SignUpForm />

      <p className="mt-6 text-center text-sm text-white/60">
        Already have an account?{" "}
        <Link href="/login" className="text-sand hover:text-white">
          Sign in
        </Link>
      </p>
    </AuthShell>
  );
}
