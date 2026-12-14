# Chat-only cutover

## Before any writes

1. Inventory production data and take a protected backup. Confirm that Firestore still holds the latest versions of every non-chat collection. If the earlier app ever ran in Supabase mode, compare record counts and recent edits before releasing. Resolve discrepancies separately. Do not seed production or overwrite existing data.
2. Inspect the original chat shape. The importer reads only `conversations/{cid}` and `conversations/{cid}/messages/{mid}` via paginated Firestore REST. It does not discover alternative collection names. Check active and deleted Firebase UIDs, blocked accounts, historical sender ownership of Drive IDs, missing parents and unique participant pairs. Stop if chats have already been written independently to another target.
3. Use the dedicated schema and third-party Firebase integration in DEPLOYMENT.md. Freeze legacy chat writes at every server and client. Rules alone cannot stop an old service account. Keep non-chat features online. Avoid account deletion or role changes during the snapshot. Require an empty target or an exact partial import. Keep the Worker chat switch off.
4. On a trusted workstation use Node 24 and npm ci. Store FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY, NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY and KEH_CHAT_ENABLED=false in a private .env.local. A read-only Firestore service account suffices for this step. Remove emulator hosts, SUPABASE_URL overrides and unrelated credentials from the shell. Verify the project ID and target hostname independently.

## Run

The following commands assume a POSIX shell. On PowerShell set the confirmation variable with `$env:KEH_CONFIRM_IMPORT="kerala-explorers-hub"` before apply. Never send credentials or user messages in logs.

```sh
node --env-file=.env.local scripts/migrate-chat.mjs --dry-run
KEH_CONFIRM_IMPORT=kerala-explorers-hub node --env-file=.env.local scripts/migrate-chat.mjs --apply
node --env-file=.env.local scripts/migrate-chat.mjs --verify
```

- Dry run lists and validates source chats only. If there are zero conversations, skip apply. Verify the target is empty, then test access using a separate staging fixture.
- Apply checks all three tables for drift before writing, inserts missing rows in batches of 100 and reads back every mapped field. No source writes, automatic deletes, upserts over conflicts or dual writes. Existing matching rows make interrupted imports resumable. Verification repeats a read-only comparison. It checks key sets, contents, counts, participant relationships and read state. The script holds the snapshot in workstation memory. Run it outside the Worker.
- Source IDs remain text, with the message key scoped by conversation. Two-person threads use the original conversation ID and a unique sorted UID pair. New threads use a UUID. Supported IDs contain letters, digits, underscore or hyphen up to 300 characters, Firebase UIDs up to 128. Unsupported or duplicate pairs, missing message timestamps, unrecognised attachment/receipt fields and malformed data stop the run. Correct the mapping on a copy and rerun the tests. Never truncate text or regenerate source IDs.
- Mapped conversation fields are participants, created_at, updated_at, last_message, unread[uid] and last_read[uid]. Missing conversation dates fall back to message dates or the other conversation date. Missing unread falls back to messages after the receipt or zero if neither exists. Review missing receipt data before proceeding. Message fields are sender_id, text, created_at, image_file_id and image_mime. Dates retain up to six fractional digits. Drive files stay in place and require a working sender connection. Additional custom fields outside this mapping are not archived in SQL. Preserve the Firestore backup.

## Permission gate

Use a restricted staging Worker with the intended Firebase integration and chat enabled. Use three controlled accounts A, B and C. Never make the preview public. On an isolated test database, create an A/B thread with text, matching timestamps and one image. For a populated import, use consenting test accounts that already have a thread. Do not create unrelated rows in the import target before verification.

1. Open Messages as A and unrelated C to obtain fresh claims and leases. For the read-only check provide their current Firebase ID tokens through a protected process environment as KEH_TEST_MEMBER and KEH_TEST_OUTSIDER. Set KEH_TEST_CONVERSATION to the A/B thread ID. The script also needs the public Supabase URL and publishable key. Run `node --env-file=.env.local scripts/verify-chat-access.mjs`. It checks valid active leases, membership, message and conversation visibility and denial to C and anonymous callers. Clear the temporary tokens. Repeat with B.
2. Verify that only A and B can retrieve the attachment, expiry prevents new retrieval with the old URL and the bucket does not have public access. Test in a clean browser context. Check legacy Drive references too. Confirm Realtime reconnect, typing expiry, unread counts, read receipts, long history, account switching and suspension/restore. Inspect the Firestore role and Firebase token claims independently.
3. Repeat source and destination verification after the freeze. Any mismatch, permission failure or inaccessible required attachment blocks release. The switch is an operator decision, never an automatic script side effect.

## Release and rollback

Set KEH_CHAT_ENABLED to the string true in Worker vars and deploy the release build. Test with A/B, then monitor failures. Do not remove legacy chats. To contain a failure disable messaging, stop new writes and keep the database intact. Previously issued leases can last up to 15 minutes and signed links up to 60 seconds. In an incident restrict Data API access independently. Before any rollback to an old Firestore chat client, reconcile new Supabase-only messages and receipts and restore the appropriate client rules. This ZIP does not reverse-sync or offer a second chat backend.
