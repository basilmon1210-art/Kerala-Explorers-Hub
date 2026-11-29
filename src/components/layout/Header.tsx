import HeaderClient from "./HeaderClient";

const NAV_LINKS = [
  { href: "/categories", label: "Discover" },
  { href: "/destinations", label: "Destinations" },
  { href: "/districts", label: "Districts" },
  { href: "/stories", label: "Stories" },
] as const;

/**
 * PERFORMANCE: this used to be `async` and call getSessionProfile() — which
 * reads cookies and makes sequential database requests. Reading cookies
 * in the shared layout forced EVERY public page to render dynamically on
 * every request, which silently disabled the `revalidate = 3600` caching
 * declared on each page.
 *
 * The header is now a plain static shell. The signed-in state (name, admin
 * menu) is resolved in the browser by HeaderClient, so the layout — and
 * therefore every page — can be cached and served instantly.
 */
export default function Header() {
  return <HeaderClient navLinks={NAV_LINKS} />;
}
