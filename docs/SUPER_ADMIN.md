# Super Administrator

Designated account: **Basilmon1210@proton.me** (configured as `SUPER_ADMIN_EMAIL`, server-side only).

## How the role is granted (no frontend email checks)
1. Sign up with Firebase Authentication using that email and **verify it** (Firebase sends a verification link).
2. On sign-in the server verifies the session cookie, and only if `email_verified` is true **and** the email equals
   `SUPER_ADMIN_EMAIL` (case-insensitive) does it treat the account as Super Administrator, persisting
   `roles/{uid} = { role: "admin", is_super_admin: true }` so Firestore/Storage rules agree.
3. A stored `is_super_admin` flag alone is never enough: power requires the verified email to match the trusted
   server configuration (fail-closed if `SUPER_ADMIN_EMAIL` is unset). An *unverified* email matching the address gets nothing.

## One-time setup
```bash
wrangler secret put SUPER_ADMIN_EMAIL     # Basilmon1210@proton.me
# then sign up + verify the email + sign in once
```
If the account is not provisioned yet, nothing else is needed — the first verified sign-in provisions it.

## Protection (enforced on the server by `src/lib/auth/policy.ts`)
No one — ordinary administrators, other admins, or the Super Administrator themself — can suspend, ban, restore, demote or
otherwise modify the protected account through the app. Only the Super Administrator can add/remove administrators, manage
administrator accounts or lift a ban. Denied attempts are written to `audit_logs` (`denied:*`).
Changing the designated email later: the old account keeps its *protection* but loses *power*; clear its
`is_super_admin` field manually in the Firebase console if you want to remove the protection too.
