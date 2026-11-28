/** Public origin of the site (used for OAuth redirect URIs and webhook addresses). */
export function siteUrl(reqOrigin?: string): string {
  return (process.env.SITE_URL || reqOrigin || "http://localhost:3000").replace(/\/$/, "");
}

/** Adds ?param=value before the #hash of a local path. */
export function withParam(path: string, k: string, v: string): string {
  const [base, hash] = path.split("#");
  return `${base}${base.includes("?") ? "&" : "?"}${k}=${v}${hash ? `#${hash}` : ""}`;
}
