"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AUTH_EVENT } from "@/lib/auth/events";
import { clearSessionHint, hasSessionHint } from "@/lib/auth/hint";
import SearchAutocomplete from "@/components/common/SearchAutocomplete";

interface HeaderClientProps {
  navLinks: readonly { href: string; label: string }[];
}

// Survives client-side navigations (module scope), so we never refetch the
// profile just because the user clicked to another page.
let cachedProfile: { userId: string; profile: any } | null = null;

export default function HeaderClient({ navLinks }: HeaderClientProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  // undefined = still resolving (render nothing in the auth slot, no flicker)
  // null      = signed out
  const [profile, setProfile] = useState<any | null | undefined>(
    cachedProfile?.profile,
  );

  useEffect(() => {
    let cancelled = false;

    // The SERVER decides who is signed in and what role they hold; the header
    // only displays the answer (it is never used for authorisation).
    async function load() {
      // Anonymous visitors make no auth request at all.
      if (!hasSessionHint()) {
        cachedProfile = null;
        if (!cancelled) setProfile(null);
        return;
      }
      try {
        const res = await fetch("/api/auth/me", { cache: "no-store" });
        const { user } = (await res.json()) as { user: any | null };
        if (cancelled) return;
        cachedProfile = user ? { userId: user.id, profile: user } : null;
        if (!user) clearSessionHint(); // stale hint (expired/rejected session)
        setProfile(user);
      } catch {
        if (!cancelled) setProfile(null);
      }
    }

    if (cachedProfile) setProfile(cachedProfile.profile);
    else void load();
    const onChange = () => void load();
    window.addEventListener(AUTH_EVENT, onChange);
    return () => {
      cancelled = true;
      window.removeEventListener(AUTH_EVENT, onChange);
    };
  }, []);

  // Check for admin role, moderator role, or super admin flag
  const isAdmin =
    profile?.role === "admin" ||
    profile?.role === "moderator" ||
    profile?.is_super_admin === true;

  return (
    <header className="sticky top-0 z-50 border-b border-muted-border bg-coconut-white/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-4 sm:px-6">
        {/* Mobile Menu Button */}
        <button
          onClick={() => setMenuOpen(!menuOpen)}
          className="rounded-lg p-2 text-deep-charcoal transition-colors hover:bg-muted-border md:hidden"
          aria-label="Menu"
          aria-expanded={menuOpen}
        >
          <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            {menuOpen ? (
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            ) : (
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
            )}
          </svg>
        </button>

        <Link
          href="/"
          className="font-display text-lg font-semibold tracking-tight text-deep-charcoal"
        >
          Kerala Explorer Hub
        </Link>

        <nav aria-label="Primary" className="hidden items-center gap-6 md:flex">
          {navLinks.map(({ href, label }) => (
            <Link
              key={href}
              href={href}
              className="text-sm text-text-muted transition-colors hover:text-kerala-green"
            >
              {label}
            </Link>
          ))}
          {profile && (
            <Link href="/messages" className="text-sm text-text-muted transition-colors hover:text-kerala-green">
              Messages
            </Link>
          )}
        </nav>

        <div className="ml-auto hidden flex-1 justify-end lg:flex">
          <SearchAutocomplete />
        </div>

        <div className="ml-auto flex items-center gap-3 lg:ml-0">
          {profile === undefined ? (
            <div aria-hidden className="h-8 w-28" />
          ) : profile ? (
            <>
              <span className="hidden text-sm text-deep-charcoal sm:block">
                {profile.full_name ?? profile.email}
              </span>
              <button
                type="button"
                onClick={async () => {
                  cachedProfile = null;
                  // Firebase auth is only loaded when someone actually logs out.
                  const { signOutEverywhere } = await import("@/components/auth/AuthForms");
                  await signOutEverywhere();
                }}
                className="rounded-full border border-muted-border px-4 py-1.5 text-sm font-medium text-deep-charcoal transition-colors hover:bg-muted-border"
              >
                Logout
              </button>
            </>
          ) : (
            <>
              <Link
                href="/login"
                className="hidden text-sm text-text-muted transition-colors hover:text-kerala-green sm:block"
              >
                Login
              </Link>
              <Link
                href="/signup"
                className="rounded-full bg-kerala-green px-4 py-1.5 text-sm font-medium text-coconut-white transition-colors hover:bg-kerala-green-light"
              >
                Sign Up
              </Link>
            </>
          )}
        </div>
      </div>

      {/* Mobile Menu */}
      {menuOpen && (
        <div className="border-t border-muted-border bg-coconut-white md:hidden">
          <div className="px-4 py-4 space-y-2">
            {navLinks.map(({ href, label }) => (
              <Link
                key={href}
                href={href}
                onClick={() => setMenuOpen(false)}
                className="block rounded-lg px-3 py-2 text-sm text-deep-charcoal transition-colors hover:bg-muted-border"
              >
                {label}
              </Link>
            ))}
            {profile && (
              <Link
                href="/messages"
                onClick={() => setMenuOpen(false)}
                className="block rounded-lg px-3 py-2 text-sm text-deep-charcoal transition-colors hover:bg-muted-border"
              >
                Messages
              </Link>
            )}
            {isAdmin && (
              <>
                <div className="my-2 border-t border-muted-border" />
                <Link
                  href="/admin"
                  onClick={() => setMenuOpen(false)}
                  className="block rounded-lg px-3 py-2 text-sm text-deep-charcoal transition-colors hover:bg-muted-border"
                >
                  Admin Dashboard
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
