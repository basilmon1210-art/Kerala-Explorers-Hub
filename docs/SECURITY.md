# Security review and operations

## Findings addressed

| Finding in the attached project | Change in this release |
|---|---|
| Supabase keys could switch private accounts, roles and content to incomplete tables | Deleted the general routing branch. Firestore remains the only authority for non-chat state. |
| No active Firestore rules file and the proposal exposed grant notes and chat history | Default deny on all writes and private reads. The server maps only public badge fields. Legacy chats are inaccessible to clients. |
| Firebase session signatures alone did not check disabled accounts or revocation | Verify RS256, issuer, audience and expiration, then check Firebase account state with a one-minute per-isolate cache of validSince. Session creation requires recent sign-in. Production depends on Identity Toolkit access. |
| Inactive staff could pass the middleware role check | Middleware now requires an active role. Admin actions still perform independent checks. Keep the verified owner address and role grants under review. |
| A Firebase token could continue reading chat after moderation | An active Firestore role and matching cookie are required for renewal. The SQL helper checks the exact project, token role, subject, expiry, a short read lease and block status. UID-only access rows store expiry and block time. |
| Chat IDs could collide, imports regenerated IDs and pagination skipped ties | Unique sorted pair, opaque new ID, original IDs on import, composite message key and timestamp plus ID cursors. The importer rejects unexpected changes. |
| Private file redirects could be cached and sessions could reuse channels | No-store responses, explicit conversation and message lookup, private image bucket, restrictive storage policy, 60-second signed URLs and per-account cleanup. |
| Cleanup depended on a legacy trigger | A recent sign-in and confirmation create a durable, resumable job. The Worker coordinates Firebase, Drive and Supabase. |

## Boundaries to verify

- Service-account Firestore calls bypass rules. Public projections are enumerated in src/lib/firebase/public-fields.ts. Direct userProfiles reads are denied. Follow the live comparison checklist in HARDENING.md.
- Server route checks use Firebase UID and server session. Supabase receives the Firebase token through accessToken. No client sign-up or Supabase profile table. A custom role of authenticated is not an admin grant. Existing conflicting role claims stop provisioning. Coordinate any other custom-claims writers because Firebase updates replace the claims map.
- Signed URLs are bearer capabilities until they expire. A participant may save or share a file. Chat uses access controls and transport protection, not end-to-end encryption. The trusted server can read data. A compromised service key bypasses RLS. Use separate projects and rotate leaked credentials. Never store admin keys in NEXT_PUBLIC variables. Never use local emulator or test endpoint overrides in production.
- Browser-side resizing strips metadata on successful re-encoding. File size and magic bytes are checked again on the server. Signature checks do not completely decode files or scan for malware. GitHub and Drive publication create publicly visible assets. Story uploads are link-readable even before publication. Losing Drive permission can leave prior public links in the owner's Drive. The owner may need to unshare them manually. Existing private chat references are trusted only after checking their sender and ownership before import.
- The Worker invalidates public data locally after writes and optionally across isolates using KEH_CACHE. KV is eventually consistent. Taxonomy TTL is two hours, destination cards 30 minutes, other cached results ten minutes. Only catalogue data can be served stale during outages, for up to 24 hours if no newer invalidation is known. Without KV, other isolates can retain published content until TTL. Do not store secrets or private records in catalogue documents. Purge externally cached content separately if urgent. Isolate-local API burst limits are not global quotas. Offset pagination can incur skipped-document reads. Some small collections and filtered lists still load in full.
- Read leases are per UID for up to 15 minutes. Normal in-app suspension or ban blocks Supabase before Firestore is updated. Restoration updates Firestore before unblocking chat. If either service fails, compare roles/{uid} and chat_access and repair any stricter block before reopening. A direct console role change, expired browser session, offline client or disabled chat flag can leave an existing read lease until expiry. A sign-out invalidates the UID lease across devices when the request succeeds. Another device may need to reopen Messages. Revocation does not erase already rendered content.
- Realtime publishes inserts and updates, never delete keys. Reopening a conversation refreshes history. A reconnect refreshes the latest 30 messages. Reopen the thread to recover from a longer disconnection. The conversation picker pages up to 1,000 threads. Typing updates stop showing after five seconds. The database retains the last typing expiry for each participant. Performance on physical devices, production network conditions and large histories still needs measurement.
- The included CSP is report-only. Review real sign-in, image, Drive and map requests before enforcing it. Production logs should not collect bearer tokens, URLs containing secrets or message bodies. Review existing logs and alert on repeated authentication, cleanup, quota and storage failures.

## Account deletion and recovery

The owner signs in again, opens their own profile and types DELETE. Staff must first transfer privileges. The Worker verifies the account and requires authentication within five minutes. It creates deletionJobs/{uid} and locks the role in one Firestore commit. Do not delete the Firebase user manually. Direct console deletion bypasses the coordinated workflow.

1. Stage 0 blocks chat, removes owned private objects in bounded batches, clears sent messages, typing data, receipts and empty threads. Other users retain their own messages. A minimal blocked UID and identifiers in surviving threads may remain. Archived sender records are removed during confirmed cleanup. Surviving messages remain sealed. Never reimport deleted content.
2. Stage 1 removes Drive link sharing where access remains, stops the push channel, revokes the token and deletes the connection. Files remain in the user's own Drive.
3. Later stages anonymize published stories and replace comment text while preserving reply structure. Drafts, likes, notifications, badge grants, submitted reports, suggestions, business submissions, requests, favourites and photo metadata are removed. Administrative audit and moderation history remain. Finally Firebase Auth and the three account documents are removed. A minimal completed job prevents UID reprovisioning. Review free text in retained history, backup retention and platform-specific obligations separately.
4. HTTP 202 means cleanup is pending. Deploy the bundled maintenance Worker as described in HARDENING.md. For a manual retry send one of the following bodies using the shared secret.

```sh
curl --fail-with-body -X POST "$SITE_URL/api/account/delete" \
  -H "x-cron-secret: $CRON_SECRET" -H 'Content-Type: application/json' \
  --data '{"next":true}'
# Targeted retry body
# {"resume":"FIREBASE_UID"}
```

A 503 requires inspection of the recorded stage, configured chat project, storage ownership, Drive authorization and Firebase permissions. Keep the same chat URL and credentials configured during maintenance. After a failure reconcile objects with message paths and any in-flight actions. An ambiguous upload timeout can leave an orphan, so review references before removal. There is no distributed transaction across these providers. Check the final state of all stores and the completed job before closing a deletion request.
