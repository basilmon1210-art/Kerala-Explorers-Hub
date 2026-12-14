import test from "node:test";
import assert from "node:assert/strict";
import { GithubUploadError, UPLOAD_DIRS, assetUrl, githubConfig, isUploadKind, uploadImageToGithub, type GithubConfig } from "../src/lib/github/upload.ts";

const cfg: GithubConfig = { token: "ghp_SECRET_TOKEN", owner: "acme", repo: "site", branch: "main", skipCi: true, assetBase: null, apiBase: "https://api.github.com" };
const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);
const JPG = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const WEBP = Uint8Array.from([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 1]);

type Call = { url: string; init: RequestInit };
const fakeFetch = (responses: Array<Response | Error>) => {
  const calls: Call[] = [];
  const f = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    const r = responses[Math.min(calls.length - 1, responses.length - 1)];
    if (r instanceof Error) throw r;
    return r.clone();
  }) as unknown as typeof fetch;
  return { f, calls };
};
const created = () => new Response(JSON.stringify({ content: {} }), { status: 201 });
const opts = (f: typeof fetch) => ({ fetchImpl: f, retryDelayMs: 1 });

test("success: commits to the fixed directory with a generated name, token only in the header", async () => {
  const { f, calls } = fakeFetch([created()]);
  const out = await uploadImageToGithub("category", PNG, cfg, opts(f));
  assert.equal(calls.length, 1);
  const c = calls[0];
  assert.match(c.url, /^https:\/\/api\.github\.com\/repos\/acme\/site\/contents\/public\/uploads\/categories\/[a-z0-9-]+\.png$/);
  assert.equal(c.init.method, "PUT");
  assert.equal((c.init.headers as Record<string, string>).Authorization, "Bearer ghp_SECRET_TOKEN");
  const body = JSON.parse(String(c.init.body));
  assert.equal(body.branch, "main");
  assert.match(body.message, /\[skip ci\]/);
  assert.equal(Buffer.from(body.content, "base64").equals(Buffer.from(PNG)), true);
  assert.ok(!c.url.includes("SECRET") && !JSON.stringify(body).includes("SECRET") && !JSON.stringify(out).includes("SECRET"));
  assert.equal(out.url, `https://raw.githubusercontent.com/acme/site/main/${out.path}`);
});

test("each kind goes to its own folder; extension comes from the real bytes", async () => {
  for (const [kind, bytes, ext] of [["category", PNG, "png"], ["subcategory", JPG, "jpg"], ["destination", WEBP, "webp"]] as const) {
    const out = await uploadImageToGithub(kind, bytes, cfg, opts(fakeFetch([created()]).f));
    assert.ok(out.path.startsWith(`${UPLOAD_DIRS[kind]}/`) && out.path.endsWith(`.${ext}`), out.path);
  }
  const { f } = fakeFetch([created()]);
  assert.notEqual((await uploadImageToGithub("destination", PNG, cfg, opts(f))).path, (await uploadImageToGithub("destination", PNG, cfg, opts(f))).path);
});

test("validation happens before any network call (empty, oversized, SVG/GIF/PDF/HTML)", async () => {
  const { f, calls } = fakeFetch([created()]);
  const bad: Array<[Uint8Array, number]> = [
    [new Uint8Array(0), 400], [new Uint8Array(3 * 1024 * 1024).fill(0xff), 413],
    [new TextEncoder().encode("<svg xmlns='http://www.w3.org/2000/svg'><script>alert(1)</script></svg>"), 415],
    [new TextEncoder().encode("GIF89a....."), 415], [new TextEncoder().encode("%PDF-1.7"), 415], [new TextEncoder().encode("<html><script>x</script></html>"), 415],
  ];
  for (const [bytes, status] of bad) await assert.rejects(() => uploadImageToGithub("category", bytes, cfg, opts(f)), (e: unknown) => e instanceof GithubUploadError && e.status === status);
  assert.equal(calls.length, 0);
});

test("the caller cannot choose a path: only fixed kinds exist", () => {
  for (const ok of ["category", "subcategory", "destination", "site"]) assert.equal(isUploadKind(ok), true);
  for (const bad of ["../../src", "categories/../../x", "public/uploads", "", "constructor", "__proto__", null, undefined, 3]) assert.equal(isUploadKind(bad), false, String(bad));
});

test("config: missing => null; malformed owner/repo/branch/base are refused; asset URL modes", () => {
  assert.equal(githubConfig({}), null);
  assert.equal(githubConfig({ GITHUB_TOKEN: "t", GITHUB_OWNER: "o" }), null);
  const base = { GITHUB_TOKEN: "t", GITHUB_OWNER: "acme", GITHUB_REPOSITORY: "site" };
  const ok = githubConfig(base)!;
  assert.deepEqual([ok.branch, ok.skipCi, ok.assetBase, ok.apiBase], ["main", true, null, "https://api.github.com"]);
  for (const bad of [{ GITHUB_OWNER: "a/b" }, { GITHUB_OWNER: "-x" }, { GITHUB_REPOSITORY: ".." }, { GITHUB_REPOSITORY: "a/b" }, { GITHUB_BRANCH: "../main" }, { GITHUB_BRANCH: "/main" }, { GITHUB_ASSET_BASE_URL: "http://x.test" }, { GITHUB_API_URL: "http://evil.example" }]) {
    assert.throws(() => githubConfig({ ...base, ...bad }), GithubUploadError, JSON.stringify(bad));
  }
  assert.equal(githubConfig({ ...base, GITHUB_SKIP_CI: "false" })!.skipCi, false);
  assert.equal(assetUrl(cfg, "public/uploads/categories/a.png"), "https://raw.githubusercontent.com/acme/site/main/public/uploads/categories/a.png");
  assert.equal(assetUrl({ ...cfg, assetBase: "https://keh.example" }, "public/uploads/categories/a.png"), "https://keh.example/uploads/categories/a.png");
});

test("GitHub errors: 401 token, 403 permission vs rate limit, 429, 404 — no retry storms, messages never leak the token", async () => {
  const run = (r: Response) => uploadImageToGithub("category", PNG, cfg, opts(fakeFetch([r]).f));
  await assert.rejects(() => run(new Response("{}", { status: 401 })), /rejected the token/);
  await assert.rejects(() => run(new Response("{}", { status: 403 })), /Contents: Read and write/);
  await assert.rejects(() => run(new Response("{}", { status: 403, headers: { "x-ratelimit-remaining": "0", "x-ratelimit-reset": String(Math.floor(Date.now() / 1000) + 600) } })), (e: unknown) => e instanceof GithubUploadError && e.status === 429);
  await assert.rejects(() => run(new Response("{}", { status: 429, headers: { "retry-after": "120" } })), /2 minute/);
  await assert.rejects(() => run(new Response("{}", { status: 404 })), /repository or branch not found/i);
  for (const status of [401, 403, 404, 409, 429, 500]) try { await run(new Response("{}", { status })); } catch (e) { assert.ok(!String((e as Error).message).includes("SECRET")); }
});

test("409 / 5xx retried with a NEW unique path then succeed; persistent failure stops after 4; network errors -> 504; 422 picks another name once", async () => {
  const a = fakeFetch([new Response("{}", { status: 409 }), new Response("{}", { status: 502 }), created()]);
  await uploadImageToGithub("destination", PNG, cfg, opts(a.f));
  assert.equal(a.calls.length, 3); assert.equal(new Set(a.calls.map((c) => c.url)).size, 3);
  const b = fakeFetch([new Response("{}", { status: 500 })]);
  await assert.rejects(() => uploadImageToGithub("category", PNG, cfg, opts(b.f)), /HTTP 500/); assert.equal(b.calls.length, 4);
  const c = fakeFetch([new Error("boom")]);
  await assert.rejects(() => uploadImageToGithub("category", PNG, cfg, opts(c.f)), (e: unknown) => e instanceof GithubUploadError && e.status === 504); assert.equal(c.calls.length, 4);
  const d = fakeFetch([new Response("{}", { status: 422 }), created()]);
  await uploadImageToGithub("category", PNG, cfg, opts(d.f)); assert.equal(d.calls.length, 2); assert.notEqual(d.calls[0].url, d.calls[1].url);
});
