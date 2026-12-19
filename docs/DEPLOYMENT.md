# Configuration and Cloudflare deployment

## Firebase

1. Keep the existing Firebase project `kerala-explorers-hub`, its registered web app, default Firestore database and Firebase UIDs. Keep Email/Password and Google enabled under Authentication → Sign-in method. Under Authentication → Settings → Authorized domains add `kerala-explorers-hub.kehub.workers.dev`, the staging hostname and localhost if needed. Do not change the existing Firebase authDomain without configuring a Firebase Auth proxy.
2. Copy the web SDK values under Project settings → General → Your apps into the matching NEXT_PUBLIC_FIREBASE variables in the **build environment**. FIREBASE_PROJECT_ID and NEXT_PUBLIC_FIREBASE_PROJECT_ID must match. Set NEXT_PUBLIC_SITE_URL and SITE_URL to the full HTTPS origin without a trailing slash. Keep the verified owner email in SUPER_ADMIN_EMAIL. Confirm the stored roles of previous owners separately.
3. Enable Cloud Firestore and Identity Toolkit APIs. The server service account needs datastore entity reads and writes, Firebase Auth get/update/delete users and session creation. The standard starting roles are Cloud Datastore User and Firebase Authentication Admin. Restrict these to this project and use custom permissions where available. Use its client_email and private_key as Worker secrets. Preserve PEM header and footer, with real line breaks or literal backslash-n sequences. Never use a public variable or commit the JSON. Keep existing keys if valid.
4. Export or securely back up current data and copy the live rules and index definitions. Review the public fields described in SECURITY.md. Merge any extra live rules required by other clients and all existing indexes into the supplied files. With the Firebase CLI authenticated, run the following from the project root. Decline any prompt to remove existing indexes. Wait until all new indexes are ready. Rules restrict old client chat, so apply those at the write freeze, after checking other clients.

```sh
firebase deploy --project kerala-explorers-hub --only firestore:indexes
firebase deploy --project kerala-explorers-hub --only firestore:rules
```

The Firebase Storage deny-all file is for unused storage only. Do not deploy it over a used bucket. Do not run a blanket Firebase deployment. The Worker handles provisioning and comment counts. Existing deployed Cloud Functions are unaffected by this ZIP. Review any live overlapping triggers separately.

## Supabase

1. Create an empty project reserved for KEH chat. Keep the Data API enabled for public schema. Do not connect the earlier full-schema database. If it contains unique records, stop and reconcile those separately first. This release never copies from it or removes tables.
2. In the Supabase Authentication dashboard open Third-Party Auth, add Firebase, enter the Firebase project ID exactly as above and save. No Supabase users, email provider or Firebase service key are required in Supabase. If testing with a different Firebase project, change **both** the audience and securetoken issuer literals in the first SQL file before applying it there.
3. In SQL Editor execute each file once in filename order, first `supabase/migrations/202612140001_chat.sql` , `202612140002_account_cleanup.sql` and finally `202612140003_delivery.sql`. For an existing hybrid project with 001 and 002 installed apply only 003. See HARDENING.md for cron deployment and rollback. The first transaction intentionally stops on an existing table, bucket or nonempty Realtime publication. It changes the dedicated publication to INSERT and UPDATE only. The second defines a restricted cleanup routine. Installing it does not run it.
4. Confirm the private chat-images bucket, 3 MiB maximum, JPEG/PNG/WebP allowlist, and Realtime publication for conversations, conversation_members, messages and chat_typing. Leave chat_access unpublished. Disable public bucket access and do not grant browser writes.
5. Use the project HTTPS URL without a trailing slash and the publishable API key as NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY. Store the matching secret API key as SUPABASE_SECRET_KEY in the Worker only. Do not set a different SUPABASE_URL override. Check that users have no conflicting Firebase custom role claim. The Worker merges role=authenticated on first chat access and the browser refreshes its Firebase ID token. Staff privileges still come from Firestore.

## Images

- Create a fine-grained GitHub token limited to the target repository with Contents read/write. Configure GITHUB_OWNER, GITHUB_REPOSITORY (name only), GITHUB_BRANCH and GITHUB_SKIP_CI in wrangler.jsonc vars. Store GITHUB_TOKEN as a secret. Default raw URLs require a public repository. A dedicated public media repository reduces the scope of the token. Uploads go under public/uploads. For a custom GITHUB_ASSET_BASE_URL serve that public directory and make sure CI actually publishes new files. Test one category in staging.
- In Google Cloud enable Drive API. Configure OAuth consent, add the drive.file scope, add test users if required and create a Web application OAuth client. Register the exact redirect `https://kerala-explorers-hub.kehub.workers.dev/api/drive/callback` and the equivalent staging or localhost URL. Set GOOGLE_OAUTH_CLIENT_ID in Worker vars and GOOGLE_OAUTH_CLIENT_SECRET as a secret. Preserve the existing DRIVE_TOKEN_ENCRYPTION_KEY or stored refresh tokens cannot be decrypted. For a new installation generate a 32-byte base64 key with `openssl rand -base64 32`. Generate an independent CRON_SECRET the same way.
- Google sends changes to /api/drive/webhook. A trusted scheduler can POST to /api/drive/reconcile with x-cron-secret for reconciliation and channel renewal. The current reconciliation routine caps each invocation at 200 connections. Monitor subrequest limits and partition before growing beyond that. OAuth revocation can prevent the app from removing prior Google sharing permissions. Owners can remove link sharing in Drive.

## Cloudflare Workers

See [Daily Kerala events](EVENTS.md) for the main Worker's daily trigger, optional private R2 binding, source permissions and release checks.

1. Keep wrangler.jsonc's existing Worker name, origin, nodejs_compat, static assets and image bindings. Check its public values before deploy. Add the public Supabase URL/key and GitHub settings to vars. Set the same NEXT_PUBLIC values in Workers Builds or the shell before building. Wrangler runtime vars alone do not populate a client bundle. Set KEH_CHAT_ENABLED to the string false until cutover. Never set emulator variables in production.
2. Optionally create a KV namespace in Workers KV and add a top-level `"kv_namespaces": [{"binding":"KEH_CACHE","id":"YOUR_NAMESPACE_ID"}]` to wrangler.jsonc. Use separate namespaces per environment. Without KV, caching is per Worker isolate. Do not add a cache-everything rule for private pages, cookies or API responses.
3. Run `npx wrangler login` and `npx wrangler whoami` and verify the account. Set secrets on the correct existing Worker with `npx wrangler secret put NAME` once for each server-only value in .dev.vars.example. Existing matching secrets can stay. Never paste secrets into build logs. For staging use a different Worker name, vars, keys and KV. Avoid using the production config for staging.
4. With Node 24 and build variables exported, run the following. Local tests create a fixture build, so rebuild for release. Never deploy a test bundle.

```sh
npm ci
npm run typecheck
npm test
npm run test:integration
npm run test:e2e
npm run cf:build
npx wrangler deploy --dry-run
```

5. After checking the staging site and cutover gates, deploy the release build with `npm run cf:deploy`. Check the homepage, taxonomy, login, admin protection, photo ownership and two-account messaging. Monitor Firestore reads, Worker CPU/subrequests, Supabase storage, database and Realtime usage. Free quotas and availability depend on the actual accounts and traffic. No paid plan is assumed. Keep the previous Worker version and a backup of the configuration for rollback.

References include [Firebase sessions](https://firebase.google.com/docs/auth/admin/manage-cookies), [Supabase Firebase integration](https://supabase.com/docs/guides/auth/third-party/firebase-auth), [Realtime](https://supabase.com/docs/guides/realtime/postgres-changes) and [Workers limits](https://developers.cloudflare.com/workers/platform/limits/).
