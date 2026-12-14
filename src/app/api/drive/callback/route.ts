import { NextResponse, type NextRequest } from "next/server";
import {contributorError} from "@/lib/auth/guards";
import { getSessionUser } from "@/lib/auth";
import { adminDb } from "@/lib/firebase/firestore";
import { encryptSecret } from "@/lib/drive/crypto";
import { DRIVE_SCOPE, FLOW_COOKIE, verifyFlow } from "@/lib/drive/oauth";
import { exchangeCode, fetchAbout, driveConfigured } from "@/lib/drive/api";
import { ensureChannel, processChanges } from "@/lib/drive/sync";
import { siteUrl, withParam } from "@/lib/site";

/** OAuth redirect target. Validates state + PKCE + user binding, then stores the ENCRYPTED refresh token. */
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const flow = await verifyFlow(req.cookies.get(FLOW_COOKIE)?.value);
  const user = await getSessionUser();
  const clear = (res: NextResponse) => {
    res.cookies.set(FLOW_COOKIE, "", { path: "/api/drive", maxAge: 0 });
    return res;
  };
  const back = (path: string, status: string) => clear(NextResponse.redirect(new URL(withParam(path, "drive", status), req.url)));

  // CSRF / session-binding: the signed cookie, the `state` param and the signed-in user must all agree.
  if (!flow || !user || flow.uid !== user.uid || !sp.get("state") || sp.get("state") !== flow.state || !driveConfigured()) {
    return back(flow?.next ?? "/", "error");
  }
  if(await contributorError(user.uid))return back(flow.next,"error");
  if (sp.get("error")) return back(flow.next, "denied");
  const code = sp.get("code");
  if (!code) return back(flow.next, "error");

  try {
    const tok = await exchangeCode({ code, verifier: flow.verifier, redirectUri: `${siteUrl(req.nextUrl.origin)}/api/drive/callback` });
    // The user may untick the Drive checkbox on the consent screen: insist on the scope we need.
    if (!tok.scope?.split(" ").includes(DRIVE_SCOPE)) return back(flow.next, "scope");
    if (!tok.refresh_token) return back(flow.next, "error");

    const about = await fetchAbout(tok.access_token);
    const prev = await adminDb.get<Record<string, any>>("driveConnections", user.uid);
    await adminDb.set("driveConnections", user.uid, {
      status: "connected",
      refresh_token_enc: await encryptSecret(tok.refresh_token),
      scope: DRIVE_SCOPE,
      google_email: about.email,
      google_permission_id: about.permissionId,
      folder_id: prev?.folder_id ?? null,
      connected_at: new Date().toISOString(),
      last_checked_at: null,
      changes_page_token: null,
      channel: null,
    });
    // Baseline for the Changes API + push channel (best-effort; the scheduled job is the safety net).
    await processChanges(user.uid).catch(() => {});
    await ensureChannel(user.uid, siteUrl(req.nextUrl.origin)).catch(() => {});
    return back(flow.next, "connected");
  } catch (err) {
    console.error("[DRIVE] callback failed:", err instanceof Error ? err.message : err);
    return back(flow.next, "error");
  }
}
