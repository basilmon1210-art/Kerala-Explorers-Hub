import Link from "next/link";

const COLUMNS = [
  {
    title: "Explore",
    links: [
      { href: "/categories", label: "Discover" },
      { href: "/destinations", label: "Destinations" },
      { href: "/districts", label: "Districts" },
      { href: "/search", label: "Search" },
    ],
  },
  {
    title: "Community",
    links: [
      { href: "/stories", label: "Stories" },
      { href: "/stories/write", label: "Write a story" },
    ],
  },
  {
    title: "Legal",
    links: [
      { href: "/privacy", label: "Privacy Policy" },
      { href: "/terms", label: "Terms of Service" },
      { href: "/cookies", label: "Cookie Policy" },
      { href: "/photo-credits", label: "Photo credits" },
    ],
  },
] as const;

export default function Footer() {
  return (
    <footer className="mt-20 bg-coffee text-sand-light/80">
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
        <div className="grid grid-cols-2 gap-10 md:grid-cols-4">
          <div className="col-span-2 md:col-span-1">
            <p className="font-display text-lg font-semibold text-white">
              Kerala Explorer Hub
            </p>
            <p className="mt-3 max-w-xs text-sm leading-relaxed opacity-70">
              Discover God&apos;s Own Country — from rolling green tea gardens
              and misty hills to serene backwaters, culture and hidden gems.
            </p>
          </div>
          {COLUMNS.map((col) => (
            <nav key={col.title} aria-label={col.title} className="text-sm">
              <p className="font-semibold text-white">{col.title}</p>
              <ul className="mt-3 space-y-2">
                {col.links.map((l) => (
                  <li key={l.label}>
                    <Link
                      href={l.href}
                      prefetch={l.href === "/photo-credits" ? false : undefined}
                      className="opacity-70 transition-opacity hover:opacity-100"
                    >
                      {l.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
        <p className="mt-12 border-t border-white/10 pt-6 text-center text-xs opacity-50">
          © {new Date().getFullYear()} Kerala Explorer Hub. All rights reserved.
        </p>
      </div>
    </footer>
  );
}
