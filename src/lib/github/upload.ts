import { extFor, sniffImage, type PhotoMime } from "../drive/image.ts";

/**
 * Category / subcategory / destination images are committed to the project's GitHub repository through the Contents API.
 * Server only: the token never reaches the browser. The browser never chooses a path — only one of four `kind`s — so
 * path traversal is impossible by construction (directory = fixed table, file name = generated from [a-z0-9-] + sniffed extension).
 */
export const UPLOAD_DIRS = {
  site: "public/uploads/site",
  category: "public/uploads/categories",
  subcategory: "public/uploads/subcategories",
  destination: "public/uploads/destinations",
} as const;
export type UploadKind = keyof typeof UPLOAD_DIRS;
export const isUploadKind = (v: unknown): v is UploadKind => typeof v === "string" && Object.hasOwn(UPLOAD_DIRS, v);

/** Hard cap per file (the browser compresses far below this). */
export const MAX_GITHUB_IMAGE_BYTES = 2.5 * 1024 * 1024;

export interface GithubConfig { token: string; owner: string; repo: string; branch: string; skipCi: boolean; assetBase: string | null; apiBase: string }

const OWNER_RE = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;
const REPO_RE = /^[A-Za-z0-9._-]{1,100}$/;
const BRANCH_RE = /^(?!.*\.\.)(?!\/)(?!.*\/$)[A-Za-z0-9._\/-]{1,100}$/;

type Env = Record<string, string | undefined>;

export class GithubUploadError extends Error {
  status: number;
  /** Message is safe to show to the administrator. */
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
    this.name = "GithubUploadError";
  }
}

/** null = not configured (the UI then says so, instead of failing mysteriously). Throws only for malformed values. */
export function githubConfig(env: Env = process.env): GithubConfig | null {
  const token = env.GITHUB_TOKEN?.trim();
  const owner = env.GITHUB_OWNER?.trim();
  const repo = env.GITHUB_REPOSITORY?.trim();
  if (!token || !owner || !repo) return null;
  const branch = env.GITHUB_BRANCH?.trim() || "main";
  if (!OWNER_RE.test(owner) || !REPO_RE.test(repo) || repo === "." || repo === ".." || !BRANCH_RE.test(branch)) throw new GithubUploadError(500, "GitHub upload settings are invalid (GITHUB_OWNER / GITHUB_REPOSITORY / GITHUB_BRANCH).");
  const base = env.GITHUB_ASSET_BASE_URL?.trim().replace(/\/+$/, "") || null;
  if (base && !/^https:\/\/[^\s/]+(\/[^\s]*)?$/.test(base)) throw new GithubUploadError(500, "GITHUB_ASSET_BASE_URL must be an https:// URL.");
  // GitHub Enterprise users can point this elsewhere; plain http is accepted only for a local test server.
  const apiBase = (env.GITHUB_API_URL?.trim() || "https://api.github.com").replace(/\/+$/, "");
  if (!/^(https:\/\/[^\s/]+|http:\/\/(127\.0\.0\.1|localhost)(:\d+)?)(\/[^\s]*)?$/.test(apiBase)) throw new GithubUploadError(500, "GITHUB_API_URL must be an https:// URL.");
  return { token, owner, repo, branch, skipCi: env.GITHUB_SKIP_CI?.trim().toLowerCase() !== "false", assetBase: base, apiBase };
}

/**
 * Public URL of a committed file. Default: raw.githubusercontent.com (valid the moment the commit lands, no redeploy needed;
 * requires a PUBLIC repository). With GITHUB_ASSET_BASE_URL (e.g. your site) the URL is `<base>/uploads/...` instead,
 * which only works after Cloudflare has deployed that commit.
 */
export function assetUrl(cfg: GithubConfig, path: string): string {
  if (cfg.assetBase) return `${cfg.assetBase}/${path.replace(/^public\//, "")}`;
  return `https://raw.githubusercontent.com/${cfg.owner}/${cfg.repo}/${cfg.branch}/${path}`;
}

const toBase64 = (bytes: Uint8Array): string => {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
};
const fileName = (ext: string) => `${Date.now().toString(36)}-${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}.${ext}`;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export interface Uploaded { path: string; url: string; mime: PhotoMime }

/** Validates the bytes (magic numbers, size) and commits them. Retries transient failures; never overwrites an existing file. */
export async function uploadImageToGithub(
  kind: UploadKind,
  bytes: Uint8Array,
  cfg: GithubConfig,
  opts: { fetchImpl?: typeof fetch; retryDelayMs?: number } = {},
): Promise<Uploaded> {
  const doFetch = opts.fetchImpl ?? fetch;
  const delay = opts.retryDelayMs ?? 400;
  if (bytes.length === 0) throw new GithubUploadError(400, "That file is empty.");
  if (bytes.length > MAX_GITHUB_IMAGE_BYTES) throw new GithubUploadError(413, "Image is too large (max 2.5 MB after compression).");
  const mime = sniffImage(bytes);
  if (!mime) throw new GithubUploadError(415, "Only JPEG, PNG or WebP images are allowed.");
  const content = toBase64(bytes);

  let lastStatus = 0;
  for (let attempt = 0, nameTries = 0; attempt < 4; attempt++) {
    const path = `${UPLOAD_DIRS[kind]}/${fileName(extFor(mime))}`;
    let res: Response;
    try {
      res = await doFetch(`${cfg.apiBase}/repos/${cfg.owner}/${cfg.repo}/contents/${path.split("/").map(encodeURIComponent).join("/")}`, {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${cfg.token}`,
          Accept: "application/vnd.github+json",
          "X-GitHub-Api-Version": "2022-11-28",
          "User-Agent": "kerala-explorers-hub",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ message: `Add ${kind} image${cfg.skipCi ? " [skip ci]" : ""}`, content, branch: cfg.branch }),
        signal: AbortSignal.timeout(25_000),
      });
    } catch {
      lastStatus = 504;
      if (attempt < 3) { await sleep(delay * 2 ** attempt); continue; }
      throw new GithubUploadError(504, "GitHub did not respond. Please try again.");
    }
    if (res.status === 201 || res.status === 200) return { path, url: assetUrl(cfg, path), mime };
    lastStatus = res.status;
    if (res.status === 401) throw new GithubUploadError(502, "GitHub rejected the token. Check GITHUB_TOKEN (it may be expired or revoked).");
    if (res.status === 403 || res.status === 429) {
      const retry = Number(res.headers.get("retry-after") ?? 0);
      const reset = Number(res.headers.get("x-ratelimit-reset") ?? 0);
      const limited = res.headers.get("x-ratelimit-remaining") === "0" || retry > 0 || res.status === 429;
      if (limited) {
        const wait = retry || (reset ? Math.max(1, reset - Math.floor(Date.now() / 1000)) : 60);
        throw new GithubUploadError(429, `GitHub rate limit reached. Try again in about ${Math.ceil(wait / 60)} minute(s).`);
      }
      throw new GithubUploadError(502, "GitHub refused the upload: the token needs “Contents: Read and write” on this repository.");
    }
    if (res.status === 404) throw new GithubUploadError(502, "GitHub repository or branch not found, or the token has no access to it. Check GITHUB_OWNER, GITHUB_REPOSITORY, GITHUB_BRANCH.");
    if (res.status === 422 && nameTries++ < 1) continue; // name collision (practically impossible): pick another name once
    if (res.status === 409 || res.status >= 500) {
      // concurrent commits on the same branch or a GitHub hiccup: the path is unique, so retrying cannot overwrite anything
      if (attempt < 3) { await sleep(delay * 2 ** attempt + Math.random() * 100); continue; }
    }
    break;
  }
  throw new GithubUploadError(502, `GitHub could not store the image (HTTP ${lastStatus}). Please try again.`);
}
