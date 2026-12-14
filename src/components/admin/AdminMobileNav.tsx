"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

/** Admin navigation below the `lg` breakpoint, where the sidebar is hidden. Closes itself after you pick a page. */
export default function AdminMobileNav({ items }: { items: ReadonlyArray<{ href: string; label: string; icon: string }> }) {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div className="lg:hidden">
      <button type="button" aria-expanded={open} aria-controls="admin-mobile-nav" onClick={() => setOpen((o) => !o)} className="flex h-9 items-center gap-2 rounded-lg border border-white/10 px-3 text-sm text-white/80 hover:bg-white/5">
        <span aria-hidden>☰</span> Menu
      </button>
      {open && (
        <nav id="admin-mobile-nav" aria-label="Admin" className="absolute inset-x-0 top-14 z-40 max-h-[calc(100vh-3.5rem)] overflow-y-auto border-b border-white/10 bg-[#252525] p-3 shadow-xl">
          <ul className="grid gap-0.5 sm:grid-cols-2">
            {items.map((item) => (
              <li key={item.href}>
                <Link href={item.href} className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-white/80 hover:bg-white/5 hover:text-white">
                  <span aria-hidden className="w-5 text-center">{item.icon}</span>
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </div>
  );
}
