# Community photos — Google Drive architecture

**Principle:** each photo stays in the contributor's *own* Google Drive. Firebase stores metadata only.
Nothing is copied to Firebase Storage, Firestore, Cloudflare R2 or any image host.

## Data model
`destinationPhotos/{id}` — `destination_id`, `owner_uid`, `drive_file_id`, `caption`, `mime_type`, `size_bytes`,
`status` (`pending|approved|rejected|unavailable`), `availability` (`available|trashed|deleted|no_access|revoked|unknown`),
`submitted_at`, `reviewed_at`, `reviewed_by`, `rejection_reason`, `removed_by_admin`, `status_before_unavailable`.

`driveConnections/{uid}` — **server-only** (Security Rules deny every client): `status`, `refresh_token_enc`
(AES-256-GCM, key `DRIVE_TOKEN_ENCRYPTION_KEY`), `scope`, `google_email`, `folder_id`, `changes_page_token`, `channel`.

## Flow
1. **Upload Your Photo** (Photos tab). Signed-out → `/login?next=/destinations/<slug>#photos`, then straight back.
2. **Connect Google Drive** explains why and what is requested, then `GET /api/drive/connect` starts OAuth
   (authorization-code + PKCE S256). Scope: **`https://www.googleapis.com/auth/drive.file` only** (files this app creates).
3. State, PKCE verifier, user id and return path are sealed in a signed, 10-minute, `httpOnly` cookie. The callback requires
   cookie + `state` + the signed-in user to agree (CSRF / session binding), insists the Drive scope was actually granted,
   then stores the **encrypted** refresh token. Return paths are restricted to `/destinations/<slug>` (no open redirect).
4. The user picks a photo (preview, optional caption). `POST /api/destination-photos` checks session, active status,
   connection, size (≤ 5 MB), **magic bytes** (JPEG/PNG/WebP — the browser's MIME type is ignored) and a limit of 5 pending
   photos, then streams the bytes **once** to the user's Drive (folder "Kerala Explorers Hub"), verifies `ownedByMe`, and
   writes the metadata row. The server keeps no copy.
5. **Moderation** (`/admin/photos`, or `/moderator`): staff preview the photo through `/api/admin/photos/:id/preview`
   (streamed with the owner's token; `private, no-store`). **Approve** re-checks the file in Drive, then sets
   *anyone-with-the-link → reader* on that one file. **Reject** / **Remove from site** un-share it. No moderation action
   ever deletes or edits the Drive file.
6. **Display:** the gallery loads `https://drive.google.com/thumbnail?id=<fileId>&sz=w…` straight from Drive. Visitors never
   receive an OAuth credential. If Drive stops serving an image the browser hides it at once (`onError`).

### Privacy trade-off (be aware)
A private Drive file cannot be shown publicly, so approval makes *that file* viewable by anyone who has its link
(not discoverable/searchable). The consent text says so. Rejecting, removing, deleting in Drive or disconnecting turns it off.

## Disconnect & revocation
* **Disconnect** (`POST /api/drive/disconnect`): un-shares their approved photos, marks every photo `unavailable`
  (`revoked`), stops the push channel, revokes the token at Google, deletes our connection document. Files stay in their Drive.
* **User revokes access at myaccount.google.com:** the next API call fails (`invalid_grant`) → connection `revoked`,
  token wiped, all their photos unpublished, upload asks them to reconnect.

## Delete synchronisation — what actually happens
| Layer | Mechanism | Typical latency |
|---|---|---|
| Push | `changes.watch` → `POST /api/drive/webhook` → `changes.list` from the saved page token | seconds–minutes **if** Google delivers |
| Poll | scheduled Cloud Function `driveReconcile` (hourly) → `POST /api/drive/reconcile` → `files.get` for every live photo; also renews push channels | **≤ ~1 hour** |
| Browser | gallery `<img onError>` hides a file Drive stops serving | immediate for visitors who load it |

* **Not instantaneous.** Google gives no delivery guarantee for push notifications and needs a verified HTTPS domain; the
  hourly job is the safety net, so the worst-case delay is about an hour. Pages are re-rendered by tag invalidation as soon as
  the status changes, but Google's own thumbnail cache and visitors' browser caches can keep an already-loaded image briefly.
* Detected states: trashed, permanently deleted / not visible to the app, no access, revoked authorisation.
  Transient errors (5xx/network) never unpublish a photo.
* A file restored from Trash returns to **pending** (needs re-approval), it does not silently go public again.
* Webhook calls are accepted only with a channel token we signed for that user *and* the channel id we currently have registered.

## Google Cloud configuration you must do
1. Create/choose a Google Cloud project → **APIs & Services → Library → enable "Google Drive API"**.
2. **OAuth consent screen:** External; app name, support email; add scope **`.../auth/drive.file`** (non-sensitive, no
   verification review needed for this scope, but you still need a privacy policy URL — the site has `/privacy`);
   add your Google account(s) as *test users* until you publish the app.
3. **Credentials → Create OAuth client ID → Web application.** Authorized redirect URI: `https://YOUR-DOMAIN/api/drive/callback`
   (and `http://localhost:3000/api/drive/callback` for local dev). Copy the client id/secret.
4. Secrets: `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`, `DRIVE_TOKEN_ENCRYPTION_KEY` (`openssl rand -base64 32`),
   `CRON_SECRET` (random 16+ chars), `SITE_URL`. Back up the encryption key — losing it means every user must reconnect.
5. **Push notifications (optional):** verify your domain in Google Search Console and add it under *APIs & Services →
   Domain verification*. Without this, `changes.watch` is refused; the app logs it and relies on the hourly job.
6. Deploy the function: `firebase functions:secrets:set CRON_SECRET` then `firebase deploy --only functions`.

## Not covered
* Google Picker (choosing an *existing* Drive file) is not used: with `drive.file` the app can only see files it created, so
  the flow uploads a chosen local photo through the Drive API instead.
* Real Google OAuth/Drive were **not** called from the authoring environment; the flow was verified against a mock that
  implements only the endpoints the app uses (see tests/support/mock-google.mjs).
