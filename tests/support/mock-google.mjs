// TEST TOOLING ONLY — a tiny in-memory stand-in for Google OAuth + Drive v3, used by tests/e2e.mjs.
// It models only what the app calls. It is NOT a conformance test of the real Google APIs.
import http from "node:http";

export function createMockGoogle() {
  const files = new Map(); // id -> {id,mime,size,bytes,trashed,ownedByMe,parents,public}
  const changes = [];
  const revokedRefresh = new Set();
  const state = { atValid: true, nextId: 1, tokens: new Map(), refreshIssued: [], calls: [], pageToken: 1, watch: [], stops: 0, revokes: 0, scopeToGrant: "https://www.googleapis.com/auth/drive.file" };
  const AT = "at-1";

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, "http://x");
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const raw = Buffer.concat(chunks);
    const json = (code, body) => { res.writeHead(code, { "Content-Type": "application/json" }); res.end(JSON.stringify(body)); };
    state.calls.push(`${req.method} ${url.pathname}`);

    // ---- OAuth ----
    if (url.pathname === "/token") {
      const p = new URLSearchParams(raw.toString());
      if (p.get("grant_type") === "authorization_code") {
        if (p.get("code") !== "good-code" || !p.get("code_verifier")) return json(400, { error: "invalid_grant" });
        const rt = `rt-secret-${state.nextId++}`;
        state.refreshIssued.push(rt);
        state.atValid = true;
        return json(200, { access_token: AT, refresh_token: rt, scope: state.scopeToGrant, expires_in: 3600 });
      }
      if (p.get("grant_type") === "refresh_token") {
        if (!state.refreshIssued.includes(p.get("refresh_token")) || revokedRefresh.has(p.get("refresh_token"))) return json(400, { error: "invalid_grant" });
        state.atValid = true;
        return json(200, { access_token: AT, expires_in: 3600 });
      }
    }
    if (url.pathname === "/revoke") {
      state.revokes++;
      revokedRefresh.add(new URLSearchParams(raw.toString()).get("token"));
      return json(200, {});
    }
    if (url.pathname === "/authorize") return json(200, { page: "consent" });

    // ---- Drive (Bearer required) ----
    if (!state.atValid || (req.headers.authorization ?? "") !== `Bearer ${AT}`) return json(401, { error: { message: "unauthenticated" } });
    const m = url.pathname.match(/^\/drive\/v3\/files\/([^/]+)(\/permissions(?:\/(.+))?)?$/);

    if (url.pathname === "/drive/v3/about") return json(200, { user: { emailAddress: "contrib@gmail.test", permissionId: "perm-1" } });
    if (url.pathname === "/drive/v3/files" && req.method === "POST") {
      const b = JSON.parse(raw.toString());
      const id = `folder-${state.nextId++}`;
      files.set(id, { id, folder: true, trashed: false, ownedByMe: true, name: b.name });
      return json(200, { id });
    }
    if (url.pathname === "/upload/drive/v3/files" && req.method === "POST") {
      const boundary = req.headers["content-type"].match(/boundary=(.+)$/)[1];
      const body = raw.toString("latin1");
      const parts = body.split(`--${boundary}`).filter((p) => p.trim() && p.trim() !== "--");
      const meta = JSON.parse(parts[0].split("\r\n\r\n")[1].replace(/\r\n$/, ""));
      const mime = /Content-Type: ([^\r\n]+)/.exec(parts[1])[1];
      const start = body.indexOf("\r\n\r\n", body.indexOf(parts[1])) + 4;
      const end = body.lastIndexOf(`\r\n--${boundary}--`);
      const bytes = Buffer.from(body.slice(start, end), "latin1");
      const id = `file-${state.nextId++}`;
      files.set(id, { id, mime, size: bytes.length, bytes, trashed: false, ownedByMe: true, parents: meta.parents, name: meta.name, public: false });
      return json(200, { id, mimeType: mime, size: String(bytes.length), ownedByMe: true, trashed: false });
    }
    if (m && !m[2] && req.method === "GET") {
      const f = files.get(decodeURIComponent(m[1]));
      if (!f) return json(404, { error: { message: "File not found" } });
      if (url.searchParams.get("alt") === "media") { res.writeHead(200, { "Content-Type": f.mime }); return res.end(f.bytes); }
      return json(200, { id: f.id, trashed: f.trashed, explicitlyTrashed: f.trashed, ownedByMe: f.ownedByMe });
    }
    if (m && m[2] && req.method === "POST") {
      const f = files.get(decodeURIComponent(m[1]));
      if (!f) return json(404, {});
      f.public = true;
      return json(200, { id: "anyoneWithLink" });
    }
    if (m && m[2] && req.method === "DELETE") {
      const f = files.get(decodeURIComponent(m[1]));
      if (!f) return json(404, {});
      f.public = false;
      res.writeHead(204); return res.end();
    }
    if (url.pathname === "/drive/v3/changes/startPageToken") return json(200, { startPageToken: String(state.pageToken) });
    if (url.pathname === "/drive/v3/changes" && req.method === "GET") {
      const from = Number(url.searchParams.get("pageToken"));
      const list = changes.filter((c) => c.seq >= from).map(({ seq, ...c }) => c);
      state.pageToken = Math.max(state.pageToken, changes.length ? changes[changes.length - 1].seq + 1 : state.pageToken);
      return json(200, { changes: list, newStartPageToken: String(state.pageToken) });
    }
    if (url.pathname === "/drive/v3/changes/watch" && req.method === "POST") {
      const b = JSON.parse(raw.toString());
      state.watch.push(b);
      return json(200, { resourceId: "res-1", expiration: b.expiration });
    }
    if (url.pathname === "/drive/v3/channels/stop") { state.stops++; res.writeHead(204); return res.end(); }
    return json(404, { error: { message: `mock-google: unhandled ${req.method} ${url.pathname}` } });
  });

  return {
    server, state, files,
    listen: (port) => new Promise((r) => server.listen(port, "127.0.0.1", r)),
    close: () => new Promise((r) => server.close(r)),
    /** User permanently deletes the file in Drive. */
    deleteFile(id) { files.delete(id); changes.push({ seq: state.pageToken, fileId: id, removed: true }); state.pageToken++; },
    /** User moves the file to Trash. */
    trashFile(id, push = true) { files.get(id).trashed = true; if (push) { changes.push({ seq: state.pageToken, fileId: id, file: { trashed: true } }); state.pageToken++; } },
    /** User removes the app's access at myaccount.google.com. */
    revokeAccess() { for (const rt of state.refreshIssued) revokedRefresh.add(rt); state.atValid = false; },
    fileList: () => [...files.values()].filter((f) => !f.folder),
  };
}
