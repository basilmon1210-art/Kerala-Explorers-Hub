import test from "node:test";
import assert from "node:assert/strict";
import { applySuperAdminOverride, getEffectiveRole } from "../src/lib/auth/roles.ts";

const SUPER_EMAIL = "Basilmon1210@proton.me";
const withEnv = (v: string | undefined, fn: () => void) => {
  const prev = process.env.SUPER_ADMIN_EMAIL;
  if (v === undefined) delete process.env.SUPER_ADMIN_EMAIL; else process.env.SUPER_ADMIN_EMAIL = v;
  try { fn(); } finally { if (prev === undefined) delete process.env.SUPER_ADMIN_EMAIL; else process.env.SUPER_ADMIN_EMAIL = prev; }
};
const user = { role: "user", status: "active", is_super_admin: false };

test("the designated VERIFIED email becomes Super Administrator (case-insensitive)", () => {
  withEnv(SUPER_EMAIL, () => {
    const p = applySuperAdminOverride({ ...user }, "basilmon1210@PROTON.me");
    assert.equal(p.is_super_admin, true); assert.equal(p.role, "admin"); assert.equal(p.status, "active");
  });
});

test("any other email is NOT super admin — even with a forged DB flag in the profile", () => {
  withEnv(SUPER_EMAIL, () => {
    assert.equal(applySuperAdminOverride({ ...user }, "someone@else.com").is_super_admin, false);
    assert.equal(applySuperAdminOverride({ ...user, is_super_admin: true }, "someone@else.com").is_super_admin, false);
    assert.equal(getEffectiveRole({ role: "user", is_super_admin: true }, "someone@else.com"), "user");
  });
});

test("no trusted configuration => nobody is super admin (fail closed)", () => {
  withEnv(undefined, () => {
    assert.equal(applySuperAdminOverride({ ...user }, SUPER_EMAIL).is_super_admin, false);
    assert.equal(applySuperAdminOverride({ ...user, is_super_admin: true }, SUPER_EMAIL).is_super_admin, false);
  });
});

test("missing email (unverified emails are passed as undefined by the server) grants nothing", () => {
  withEnv(SUPER_EMAIL, () => {
    assert.equal(applySuperAdminOverride({ ...user }, undefined).is_super_admin, false);
    assert.equal(applySuperAdminOverride({ ...user }, "").is_super_admin, false);
  });
});
