/**
 * A NON-secret presence hint (`__keh_s=1`) set next to the httpOnly session cookie, so the
 * browser knows whether asking the server "who am I?" can possibly return a user.
 * Anonymous visitors (the vast majority) then make ZERO auth requests. The hint is never
 * trusted for authorisation — the server still verifies the real cookie on every request.
 */
export const SESSION_HINT_COOKIE = "__keh_s";

export function hasSessionHint(): boolean {
  return typeof document !== "undefined" && document.cookie.split("; ").includes(`${SESSION_HINT_COOKIE}=1`);
}

export function clearSessionHint(): void {
  if (typeof document !== "undefined") document.cookie = `${SESSION_HINT_COOKIE}=; Max-Age=0; Path=/; SameSite=Lax`;
}
