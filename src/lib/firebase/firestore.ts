
const publicInFlight = new Map<string, Promise<Response>>();

async function makePublicCacheKey(
  method: string,
  url: string,
  body: unknown,
): Promise<string> {
  const input = `${method}:${url}:${JSON.stringify(body ?? null)}`;
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(input),
  );

  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

async function call(
  mode: Mode,
  method: "GET" | "POST",
  path: string,
  body: unknown,
  tags: string[],
): Promise<Response> {
  const url = `${baseUrl()}${path}`;

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };

  if (mode === "admin") {
    headers.Authorization = `Bearer ${
      process.env.FIRESTORE_EMULATOR_HOST
        ? "owner"
        : await getAccessToken()
    }`;
  }

  const init: RequestInit = {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
  };

  // Public reads use Cloudflare's Worker Cache API instead of
  // relying on Next.js caching for Firestore POST requests.
  if (mode === "public" && !process.env.FIRESTORE_EMULATOR_HOST) {
    const key = await makePublicCacheKey(method, url, body);
    const cacheRequest = new Request(
      `https://keh-public-cache.invalid/${key}`,
    );

    const workerCache = (globalThis as any).caches?.default as
      | Cache
      | undefined;

    if (workerCache) {
      try {
        const cached = await workerCache.match(cacheRequest);
        if (cached) return cached;
      } catch {
        // Continue with Firestore if cache lookup fails.
      }
    }

    let pending = publicInFlight.get(key);

    if (!pending) {
      pending = (async () => {
        const response = await fetch(url, init);

        // Never cache errors, especially Firestore 429 responses.
        if (response.ok && workerCache) {
          try {
            const cacheHeaders = new Headers(response.headers);
            cacheHeaders.delete("Set-Cookie");
            cacheHeaders.set(
              "Cache-Control",
              `public, max-age=${PUBLIC_REVALIDATE_SECONDS}`,
            );

            await workerCache.put(
              cacheRequest,
              new Response(response.clone().body, {
                status: response.status,
                statusText: response.statusText,
                headers: cacheHeaders,
              }),
            );
          } catch {
            // A cache failure must not break the Firestore request.
          }
        }

        return response;
      })().finally(() => {
        publicInFlight.delete(key);
      });

      publicInFlight.set(key, pending);
    }

    return (await pending).clone();
  }

  // Admin requests are never cached.
  void tags;
  return fetch(url, init);
}
