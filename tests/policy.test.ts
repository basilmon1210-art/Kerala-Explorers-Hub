import test from "node:test";
import assert from "node:assert/strict";
import { authorizeAdminAction, effectiveStatus, type Account, type AdminAction } from "../src/lib/auth/policy.ts";
import { isWithinEditWindow } from "../src/lib/comments/window.ts";

const acct = (id: string, role: Account["role"], extra: Partial<Account> = {}): Account => ({
  id, role, status: "active", is_super_admin: false, ...extra,
});
const SUPER = acct("super", "admin", { is_super_admin: true });
const ADMIN = acct("admin", "admin");
const ADMIN2 = acct("admin2", "admin");
const MOD = acct("mod", "moderator");
const USER = acct("user", "user");
const ALL: AdminAction[] = ["suspend", "ban", "restore", "set_role_moderator", "set_role_user", "promote_admin", "remove_admin"];

test("an ordinary administrator can NEVER act on the Super Administrator (every action)", () => {
  for (const a of ALL) {
    const d = authorizeAdminAction(ADMIN, SUPER, a);
    assert.equal(d.ok, false, `admin must not ${a} the super admin`);
  }
});

test("not even another Super-flagged actor id-collision or the super admin itself can touch the protected account", () => {
  for (const a of ALL) assert.equal(authorizeAdminAction(SUPER, SUPER, a).ok, false, a);
  // A *different* actor flagged super also may not demote/ban the protected account.
  const OTHER_SUPER = acct("super2", "admin", { is_super_admin: true });
  for (const a of ALL) assert.equal(authorizeAdminAction(OTHER_SUPER, SUPER, a).ok, false, a);
});

test("moderators and users can never perform admin actions", () => {
  for (const a of ALL) {
    assert.equal(authorizeAdminAction(MOD, USER, a).ok, false);
    assert.equal(authorizeAdminAction(USER, USER, a).ok, false);
  }
});

test("a suspended administrator loses admin powers", () => {
  const sus = acct("a3", "admin", { status: "suspended" });
  assert.equal(authorizeAdminAction(sus, USER, "suspend").ok, false);
});

test("ordinary admin cannot add/remove administrators or touch other admins", () => {
  assert.equal(authorizeAdminAction(ADMIN, USER, "promote_admin").ok, false);
  assert.equal(authorizeAdminAction(ADMIN, ADMIN2, "remove_admin").ok, false);
  assert.equal(authorizeAdminAction(ADMIN, ADMIN2, "suspend").ok, false);
  assert.equal(authorizeAdminAction(ADMIN, ADMIN2, "set_role_user").ok, false);
});

test("ordinary admin CAN moderate regular users", () => {
  assert.equal(authorizeAdminAction(ADMIN, USER, "suspend").ok, true);
  assert.equal(authorizeAdminAction(ADMIN, USER, "ban").ok, true);
  assert.equal(authorizeAdminAction(ADMIN, USER, "set_role_moderator").ok, true);
  assert.equal(authorizeAdminAction(ADMIN, acct("s", "user", { status: "suspended" }), "restore").ok, true);
});

test("only the Super Administrator can lift a ban", () => {
  const banned = acct("b", "user", { status: "banned" });
  assert.equal(authorizeAdminAction(ADMIN, banned, "restore").ok, false);
  assert.equal(authorizeAdminAction(SUPER, banned, "restore").ok, true);
});

test("Super Administrator can add and remove administrators", () => {
  assert.equal(authorizeAdminAction(SUPER, USER, "promote_admin").ok, true);
  assert.equal(authorizeAdminAction(SUPER, ADMIN, "remove_admin").ok, true);
  assert.equal(authorizeAdminAction(SUPER, USER, "remove_admin").ok, false); // not an admin
  assert.equal(authorizeAdminAction(SUPER, ADMIN, "promote_admin").ok, false); // already admin
});

test("nobody can change their own account", () => {
  for (const a of ALL) assert.equal(authorizeAdminAction(ADMIN, ADMIN, a).ok, false);
});

test("suspension expiry lapses automatically; bans never do", () => {
  const now = Date.parse("2026-06-01T00:00:00Z");
  assert.equal(effectiveStatus({ status: "suspended", suspended_until: "2026-05-31T00:00:00Z" }, now), "active");
  assert.equal(effectiveStatus({ status: "suspended", suspended_until: "2026-06-02T00:00:00Z" }, now), "suspended");
  assert.equal(effectiveStatus({ status: "suspended", suspended_until: null }, now), "suspended");
  assert.equal(effectiveStatus({ status: "banned", suspended_until: "2020-01-01T00:00:00Z" }, now), "banned");
  assert.equal(effectiveStatus(null, now), "active");
});

test("24-hour comment window: boundary, expiry, future dates", () => {
  const created = "2026-01-01T00:00:00.000Z";
  const t = Date.parse(created);
  assert.equal(isWithinEditWindow(created, t + 23 * 3600e3 + 59 * 60e3), true);
  assert.equal(isWithinEditWindow(created, t + 24 * 3600e3), true);
  assert.equal(isWithinEditWindow(created, t + 24 * 3600e3 + 1), false);
  assert.equal(isWithinEditWindow(created, t - 1000), false);
  assert.equal(isWithinEditWindow("garbage", t), false);
});

import { DEFAULT_BADGES, qualifyingBadges } from "../src/lib/badges/defaults.ts";

test("exactly the six required badges exist; Certified Local/Verified Explorer/Community Expert are manual-only", () => {
  assert.deepEqual(DEFAULT_BADGES.map((b) => b.name), [
    "Certified Local", "Verified Explorer", "Experienced Traveller", "Trusted Contributor", "Photography Contributor", "Community Expert",
  ]);
  for (const n of ["Certified Local", "Verified Explorer", "Community Expert"]) {
    const b = DEFAULT_BADGES.find((x) => x.name === n)!;
    assert.equal(b.kind, "manual"); assert.equal(b.rule, null);
  }
});

test("auto badges are earned only from APPROVED contributions, never manual badges", () => {
  const defs = DEFAULT_BADGES.map((b, i) => ({ id: `b${i}`, kind: b.kind, is_active: true, rule: b.rule }));
  const none = qualifyingBadges(defs, { approved_photos: 0, published_stories: 0 });
  assert.deepEqual(none, []);
  const photog = qualifyingBadges(defs, { approved_photos: 3, published_stories: 0 });
  assert.ok(photog.includes("b4") && !photog.includes("b0") && !photog.includes("b1") && !photog.includes("b5"));
  const lots = qualifyingBadges(defs, { approved_photos: 10, published_stories: 6 });
  assert.ok(lots.includes("b2") && lots.includes("b3") && lots.includes("b4"));
  // deactivated badges are never awarded
  assert.deepEqual(qualifyingBadges(defs.map((d) => ({ ...d, is_active: false })), { approved_photos: 99, published_stories: 99 }), []);
});
