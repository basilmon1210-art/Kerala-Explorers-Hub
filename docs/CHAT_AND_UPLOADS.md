# Chat and photo uploads

## Audit result
* **Chat did not exist** in the project (no pages, API, collections, rules or links). It was implemented.
* Existing uploads: admin images + story images → Firebase Storage (`imageService.ts`); community destination photos →
  the contributor's Google Drive (`lib/drive`, unchanged). Profile photos had no upload UI; chat images did not exist.
* The archive has **no `firebase/` folder** (`firestore.rules`, `storage.rules`, `firestore.indexes.json` are referenced
  by `firebase.json` but missing). Your deployed rules were therefore NOT touched. Merge the snippets below into them.

## Chat design
* `conversations/{uidA_uidB}` (sorted uids): `participants`, `members{uid:{name,avatar}}`, `last_message`, `unread{uid:n}`,
  `last_read{uid:iso}`, `created_at`, `updated_at`; subcollection `messages`: `sender_id`, `text`, `image_url`, `created_at`.
* **Writes** only via `POST /api/chat` (server, service account): checks session, suspended/banned senders, unavailable
  recipients, 2 000-char limit, and that image URLs point to the sender's own Storage folder for that conversation.
* **Reads / real-time** in the browser with the Firestore web SDK (lazy-loaded, never on the server), limited to the two
  participants by rules. Newest 30 messages are live; "Load older messages" pages back 30 at a time.
* UI: `/messages` (list + thread, responsive, unread badges, last-message preview, Sent/Seen, image preview/progress/retry).
  Entry points: header "Messages" link (signed-in) and "Message" button on `/profile/[id]`.
* Name/avatar snapshots live on the conversation, so the list needs no extra reads. Free-tier note: each snapshot-listener
  document delivery counts as a read; the 30-message window and 50-conversation cap keep this bounded.

## Required rules (merge into your existing rules in the Firebase console)
**Firestore**
```
match /conversations/{cid} {
  allow read: if request.auth != null && request.auth.uid in resource.data.participants;
  allow write: if false;
  match /messages/{mid} {
    allow read: if request.auth != null
      && request.auth.uid in get(/databases/$(database)/documents/conversations/$(cid)).data.participants;
    allow write: if false;
  }
}
```
**Storage** (new paths; keep your existing `story-images` / `media` rules)
```
match /avatars/{uid}/{file} {
  allow read: if true;
  allow write: if request.auth != null && request.auth.uid == uid
    && request.resource.size < 5 * 1024 * 1024 && request.resource.contentType.matches('image/(jpeg|png|webp)');
}
match /chat-images/{cid}/{uid}/{file} {
  allow read: if request.auth != null
    && request.auth.uid in firestore.get(/databases/(default)/documents/conversations/$(cid)).data.participants;
  allow write: if request.auth != null && request.auth.uid == uid
    && request.auth.uid in firestore.get(/databases/(default)/documents/conversations/$(cid)).data.participants
    && request.resource.size < 5 * 1024 * 1024 && request.resource.contentType.matches('image/(jpeg|png|webp)');
}
```
No composite index is needed (the conversation list uses one `array-contains` filter and sorts in the browser).
Chat images are served with Firebase download-token URLs (unguessable, shared only inside the conversation).

## Firebase Storage prerequisite
All Firebase-hosted uploads (admin images, story images, chat photos, profile photos) need Firebase Storage enabled on
`kerala-explorers-hub`. Google now requires the **Blaze (pay-as-you-go) plan** to create a new default Storage bucket;
if your bucket does not exist yet, uploads fail with a clear "photo storage is not enabled" message and nothing else
breaks. Blaze has a free monthly allowance but needs a card, which conflicts with your no-card rule - decide before enabling.
Check in Firebase console → Build → Storage.

## Not verified
No Firebase credentials were available, so real-time chat, Storage uploads and rules were **not** exercised against your
project. Type-checking and the production/OpenNext builds pass; test chat, avatar and admin uploads once after deploying.
