# Deployment checklist (Firebase + Cloudflare Workers via OpenNext)

Next.js App Router with server actions, middleware, ISR and `revalidateTag` cannot be a static Cloudflare Pages
export, so this uses **`@opennextjs/cloudflare`** (Workers). Nothing here has been deployed from the authoring
environment — treat every step below as to-be-verified.

## 1 · Firebase (console)
1. Create a project; enable **Authentication → Email/Password and Google**; add your domain(s) to *Authorized domains*.
2. Create **Firestore** (production mode) and **Storage**.
3. Project settings → *Your apps* → add a Web app → copy the `NEXT_PUBLIC_FIREBASE_*` values.
4. Project settings → *Service accounts* → **Generate new private key**. Treat it as a password; never commit it.
5. `firebase deploy --only firestore:rules,firestore:indexes,storage` (rules/indexes live in `firebase/`). Wait for the indexes to finish building.
6. Cloud Functions need the **Blaze plan**: `firebase functions:secrets:set REVALIDATE_SECRET` and `firebase functions:secrets:set CRON_SECRET`, set `SITE_URL`
   (`functions/.env`: `SITE_URL=https://your-domain`), then `firebase deploy --only functions`.
7. Seed the catalogue: export the three `FIREBASE_*` variables, `npm run seed`.
8. Optional password-reset links: Authentication → Templates → customise action URL to `https://your-domain/reset-password`.

## 2 · Cloudflare
```bash
wrangler login
wrangler r2 bucket create kerala-explorers-hub-opennext-cache
wrangler d1 create kerala-explorers-hub-tags        # paste database_id into wrangler.jsonc
```
Fill the public `vars` in `wrangler.jsonc` (including `SITE_URL` and `GOOGLE_OAUTH_CLIENT_ID`), then set secrets. Google Drive setup: `docs/GOOGLE_DRIVE.md`.
```bash
wrangler secret put FIREBASE_CLIENT_EMAIL
wrangler secret put FIREBASE_PRIVATE_KEY      # paste the key including BEGIN/END lines
wrangler secret put SUPER_ADMIN_EMAIL        # Basilmon1210@proton.me — see docs/SUPER_ADMIN.md
wrangler secret put GOOGLE_OAUTH_CLIENT_SECRET
wrangler secret put DRIVE_TOKEN_ENCRYPTION_KEY   # openssl rand -base64 32 (back it up!)
wrangler secret put CRON_SECRET
wrangler secret put REVALIDATE_SECRET         # same value as the Cloud Functions secret
npm run cf:deploy
```
`NEXT_PUBLIC_*` values are inlined **at build time**, so they must also be present in the environment that runs
`npm run cf:build` (Workers Builds / CI), not only in `wrangler.jsonc`.
Local preview: copy `.dev.vars.example` → `.dev.vars`, then `npm run cf:preview`.

## 3 · First login
Sign up with the email in `SUPER_ADMIN_EMAIL`, **verify the email**, sign in → you are Super Admin and see `/admin`.

## 4 · Hardening to finish
* `Content-Security-Policy-Report-Only` is sent in production (see `next.config.ts`). Browse the site (sign-in, Google
  popup, map, uploads), fix anything reported in the console, then rename the header to `Content-Security-Policy`.
* Add Cloudflare **rate limiting** on `/api/views`, `/api/comments`, `/api/auth/session`.
* Session cookies are verified by signature/expiry; a disabled account is blocked by the `roles/{uid}.status` check,
  but a revoked Firebase session is not detected until the cookie expires (5 days).

## Local development
```bash
cp .env.example .env.local   # fill values
npm install && npm run dev
npm test                     # unit tests (geo, codec, entry fee, seed)
npm run test:e2e             # production build vs. an in-memory Firestore stand-in
```
