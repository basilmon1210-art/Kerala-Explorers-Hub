import Link from "next/link";
import { requireRole } from "@/lib/auth";
import LogoutButton from "@/components/admin/LogoutButton";
import ToastContainer from "@/components/admin/Toast";
import AdminMobileNav from "@/components/admin/AdminMobileNav";

const NAV = [
  { href: "/admin", label: "Dashboard", icon: "▦" },
  { href: "/admin/users", label: "Users", icon: "👥" },
  { href: "/admin/admins", label: "Admins", icon: "🛡" },
  { href: "/admin/suggestions", label: "Suggestions", icon: "💡" },
  { href: "/admin/folders", label: "Content Folders", icon: "📁" },
  { href: "/admin/destinations", label: "Destinations", icon: "📍" },
  { href: "/admin/events", label: "Events", icon: "🎉" },
  { href: "/admin/categories", label: "Categories", icon: "🗂" },
  { href: "/admin/subcategories", label: "Subcategories", icon: "🏷" },
  { href: "/admin/districts", label: "Districts", icon: "🗺" },
  { href: "/admin/badges", label: "User Badges", icon: "🏅" },
  { href: "/admin/hotels", label: "Hotels", icon: "🏨" },
  { href: "/admin/restaurants", label: "Restaurants", icon: "🍽" },
  { href: "/admin/business-submissions", label: "Business Submissions", icon: "🏪" },
  { href: "/admin/articles", label: "Articles & Featured Stories", icon: "📝" },
  { href: "/admin/photos", label: "Community Photos", icon: "🖼" },
  { href: "/admin/comments", label: "Comments", icon: "💬" },
  { href: "/admin/requests", label: "Requests", icon: "📥" },
  { href: "/admin/settings", label: "Settings", icon: "⚙" },
  { href: "/admin/audit-logs", label: "Audit Logs", icon: "🧾" },
] as const;

/**
 * Admin shell — dark glassmorphism. requireRole('admin') runs here AND in
 * every page/server action; middleware already blocked non-admins earlier.
 */
export default async function AdminLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const profile = await requireRole("admin");

  return (
    <div className="flex min-h-screen bg-[#1a1a1a] text-white">
      {/* Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-60 flex-col border-r border-white/5 bg-[#252525] backdrop-blur-xl lg:flex">
        <div className="px-5 py-6">
          <Link href="/admin" className="font-display text-lg font-semibold">
            Kerala <span className="text-purple-400">Admin</span>
          </Link>
        </div>
        <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 pb-4">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="flex items-center gap-3 rounded-xl px-3 py-2 text-sm text-white/60 transition-colors hover:bg-white/5 hover:text-white"
            >
              <span aria-hidden className="w-5 text-center">{item.icon}</span>
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="border-t border-white/5 p-4">
          <p className="truncate text-sm font-medium">{profile.full_name ?? profile.email}</p>
          <p className="text-xs uppercase tracking-wide text-purple-400/70">{profile.role}</p>
          <div className="mt-3"><LogoutButton className="w-full rounded-xl border border-white/10 px-3 py-1.5 text-xs font-medium text-white/70 transition-colors hover:bg-white/5" /></div>
        </div>
      </aside>

      {/* Main */}
      <div className="flex min-h-screen min-w-0 flex-1 flex-col lg:pl-60">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-white/5 bg-[#1a1a1a]/90 px-4 backdrop-blur lg:px-8">
          <div className="flex items-center gap-3 lg:hidden">
            <AdminMobileNav items={NAV} />
            <p className="font-display text-sm text-white/50">Kerala Admin</p>
          </div>
          <div className="hidden lg:block" />
          <div className="flex items-center gap-3 text-sm">
            <Link href="/" className="text-white/50 transition-colors hover:text-purple-400">
              View site ↗
            </Link>
          </div>
        </header>
        <main className="min-w-0 flex-1 px-4 py-6 lg:px-8">{children}</main>
      </div>
      <ToastContainer />
    </div>
  );
}
