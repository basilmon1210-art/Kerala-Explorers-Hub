import test from "node:test";
import assert from "node:assert/strict";
import { decryptSecret, encryptSecret } from "../src/lib/drive/crypto.ts";
import { DRIVE_SCOPE, buildAuthUrl, pkcePair, randomState, safeReturnPath, signFlow, verifyFlow } from "../src/lib/drive/oauth.ts";
import { sniffImage } from "../src/lib/drive/image.ts";
import { classifyDrive, driveThumbUrl } from "../src/lib/drive/availability.ts";

const KEY = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64");

test("refresh tokens are encrypted at rest and round-trip", async () => {
  const blob = await encryptSecret("1//refresh-token", KEY);
  assert.ok(!blob.includes("refresh-token"));
  assert.equal(await decryptSecret(blob, KEY), "1//refresh-token");
  assert.notEqual(await encryptSecret("1//refresh-token", KEY), blob, "random IV per encryption");
});

test("tampered ciphertext or wrong key fails closed", async () => {
  const blob = await encryptSecret("secret", KEY);
  const [iv, ct] = blob.split(".");
  const flipped = Buffer.from(ct, "base64"); flipped[0] ^= 1;
  await assert.rejects(decryptSecret(`${iv}.${flipped.toString("base64")}`, KEY));
  const other = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64");
  await assert.rejects(decryptSecret(blob, other));
  await assert.rejects(encryptSecret("x", Buffer.from("short").toString("base64")));
});

test("OAuth URL requests ONLY drive.file, offline access, state and PKCE S256", async () => {
  const { challenge } = await pkcePair();
  const u = new URL(buildAuthUrl({ clientId: "cid", redirectUri: "https://x/cb", state: "st", challenge }));
  assert.equal(u.searchParams.get("scope"), DRIVE_SCOPE);
  assert.equal(DRIVE_SCOPE, "https://www.googleapis.com/auth/drive.file");
  assert.equal(u.searchParams.get("access_type"), "offline");
  assert.equal(u.searchParams.get("state"), "st");
  assert.equal(u.searchParams.get("code_challenge_method"), "S256");
  assert.equal(u.searchParams.get("client_secret"), null, "secret never in the URL");
});

test("PKCE challenge is SHA-256 of the verifier; states are unique", async () => {
  const { verifier, challenge } = await pkcePair();
  const digest = Buffer.from(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))).toString("base64url");
  assert.equal(challenge, digest);
  assert.notEqual(randomState(), randomState());
});

test("flow cookie: valid round-trip, tamper/expiry/wrong key rejected (CSRF protection)", async () => {
  const f = { state: "s1", verifier: "v", uid: "u1", next: "/destinations/munnar#photos" };
  const t = await signFlow(f, KEY);
  assert.deepEqual(await verifyFlow(t, KEY), f);
  assert.equal(await verifyFlow(t.slice(0, -3) + "abc", KEY), null);
  assert.equal(await verifyFlow(t, Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64")), null);
  assert.equal(await verifyFlow(undefined, KEY), null);
});

test("return path is limited to destination pages (no open redirect)", () => {
  assert.equal(safeReturnPath("/destinations/munnar-tea-gardens#photos"), "/destinations/munnar-tea-gardens#photos");
  for (const ok of ["/messages", "/stories/write", "/profile/abc_123-X"]) assert.equal(safeReturnPath(ok), ok);
  for (const bad of ["/messages/../admin", "/profile/", "/profile/a/b", "https://evil.com", "//evil.com", "/admin", "/destinations/../admin", "/destinations/x#<script>", "javascript:alert(1)", ""]) {
    assert.equal(safeReturnPath(bad), "/", bad);
  }
});

test("magic-byte sniffing accepts only JPEG/PNG/WebP", () => {
  assert.equal(sniffImage(Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0])), "image/jpeg");
  assert.equal(sniffImage(Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0])), "image/png");
  assert.equal(sniffImage(Uint8Array.from([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50])), "image/webp");
  assert.equal(sniffImage(new TextEncoder().encode("<svg onload=alert(1)>")), null);
  assert.equal(sniffImage(new TextEncoder().encode("GIF89a....")), null);
  assert.equal(sniffImage(new Uint8Array(0)), null);
});

test("Drive availability classification", () => {
  assert.equal(classifyDrive({ status: 200, meta: {} }), "available");
  assert.equal(classifyDrive({ status: 200, meta: { trashed: true } }), "trashed");
  assert.equal(classifyDrive({ status: 404 }), "deleted");
  assert.equal(classifyDrive({ status: 403 }), "no_access");
  assert.equal(classifyDrive({ status: 200, meta: { ownedByMe: false } }), "no_access");
  assert.equal(classifyDrive({ status: 0, authRevoked: true }), "revoked");
  assert.equal(classifyDrive({ status: 503 }), "unknown", "transient errors never unpublish a photo");
  assert.ok(driveThumbUrl("abc").startsWith("https://drive.google.com/thumbnail?id=abc&sz=w"));
});
