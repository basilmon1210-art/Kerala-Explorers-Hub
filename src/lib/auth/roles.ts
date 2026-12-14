/**
 * Server-configurable super admin email override (optional bootstrap mechanism).
 * Never hardcoded to avoid privilege escalation vulnerabilities.
 */
const getSuperAdminEmail = (): string | undefined => {
  if (typeof process !== "undefined" && process.env) {
    return process.env.SUPER_ADMIN_EMAIL;
  }
  return undefined;
};

/**
 * Applies the Super Admin override to a profile.
 * If user is super_admin in DB or matches server-configured SUPER_ADMIN_EMAIL, ensures admin role.
 *
 * @param profile - The profile object from the database
 * @param userEmail - The authenticated user's email
 * @returns The profile with Super Admin override applied if appropriate
 */
export function applySuperAdminOverride<T extends { role?: string; status?: string; is_super_admin?: boolean }>(
  profile: T,
  userEmail: string | undefined
): T;
export function applySuperAdminOverride<T extends { role?: string; status?: string; is_super_admin?: boolean }>(
  profile: T | null,
  userEmail: string | undefined
): T | null;
export function applySuperAdminOverride<T extends { role?: string; status?: string; is_super_admin?: boolean }>(
  profile: T | null,
  userEmail: string | undefined
): T | null {
  if (!profile) {
    return null;
  }

  const superAdminEmail = getSuperAdminEmail();
  const isEnvSuperAdmin = !!superAdminEmail && !!userEmail && userEmail.toLowerCase() === superAdminEmail.toLowerCase();
  // Super Administrator power requires the VERIFIED email to match trusted server configuration
  // (SUPER_ADMIN_EMAIL). A stored flag alone is never enough: if the designated email changes, the
  // old holder loses power immediately. (The flag still PROTECTS the account from modification.)
  const isDbSuperAdmin = profile.is_super_admin === true && isEnvSuperAdmin;

  if (isEnvSuperAdmin || isDbSuperAdmin) {
    return {
      ...profile,
      role: "admin",
      is_super_admin: true,
      status: "active",
    };
  }

  // Not the designated account: a stored flag confers no power in the session.
  return profile.is_super_admin ? { ...profile, is_super_admin: false } : profile;
}

/**
 * Gets the effective role for a user, applying Super Admin override.
 *
 * @param profile - The profile object from the database
 * @param userEmail - The authenticated user's email
 * @returns The effective role (with Super Admin override applied)
 */
export function getEffectiveRole(
  profile: { role?: string; is_super_admin?: boolean } | null,
  userEmail: string | undefined
): string {
  const superAdminEmail = getSuperAdminEmail();
  if (superAdminEmail && userEmail && userEmail.toLowerCase() === superAdminEmail.toLowerCase()) {
    return "admin";
  }
  return profile?.role || "user";
}

