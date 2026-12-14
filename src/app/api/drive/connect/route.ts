import { NextResponse, type NextRequest } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { contributorError } from "@/lib/auth/guards";
import { driveConfigured, AUTH_URL_OVERRIDE } from "@/lib/drive/api";
import { FLOW_COOKIE, FLOW_COOKIE_MAX_AGE, buildAuthUrl, pkcePair, randomState, safeReturnPath, signFlow } from "@/lib/drive/oauth";
import { siteUrl, withParam } from "@/lib/site";

/**
 * GET ?next=/destinations/<slug>#photos — starts Google OAuth (authorization-code + PKCE).
 * Requires a signed-in, ACTIVE user. The state, PKCE verifier, user id and return path are
 * sealed into a short-lived signed httpOnly cookie, so the callback can prove the response
 * belongs to this browser and this user (CSRF / login-fixation protection).
 */
export async function GET(req: NextRequest) {
  const next = safeReturnPath(req.nextUrl.searchParams.get("next"));
  const user = await getSessionUser();
  if (!user) return NextResponse.redirect(new URL(`/login?next=${encodeURIComponent(next)}`, req.url));
  if (await contributorError(user.uid)) return NextResponse.redirect(new URL("/account-restricted", req.url));
  if (!driveConfigured()) return NextResponse.redirect(new URL(withParam(next, "drive", "unconfigured"), req.url));

  const { verifier, challenge } = await pkcePair();
  const state = randomState();
  let url = buildAuthUrl({
    clientId: process.env.GOOGLE_OAUTH_CLIENT_ID!,
    redirectUri: `${siteUrl(req.nextUrl.origin)}/api/drive/callback`,
    state, challenge, loginHint: user.email,
  });
  const override = AUTH_URL_OVERRIDE();
  if (override) url = url.replace("https://accounts.google.com/o/oauth2/v2/auth", override);

  const res = NextResponse.redirect(url);
  res.cookies.set(FLOW_COOKIE, await signFlow({ state, verifier, uid: user.uid, next }), {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/api/drive", maxAge: FLOW_COOKIE_MAX_AGE,
  });
  return res;
}
