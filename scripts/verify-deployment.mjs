// Read-only production check. HTTP 200 on an earlier release must not pass.
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const origin = JSON.parse(readFileSync(new URL("../wrangler.jsonc", import.meta.url), "utf8")).vars.SITE_URL;
const expected = process.argv[2] || "events-20261219";
assert.match(expected, /^(?:[0-9a-f]{40}|events-20261219)$/);
const failures = [];
for (const path of ["/", "/districts", "/categories", "/destinations", "/stories", "/sitemap.xml", "/login"]) {
  try {
    const response = await fetch(new URL(path, origin), {
      redirect: "manual",
      cache: "no-store",
      signal: AbortSignal.timeout(18000),
    });
    const body = await response.text(),
      marker = response.headers.get("x-keh-release");
    console.log(path, response.status, marker ?? "no release marker");
    assert.equal(response.status, 200);
    assert.ok(response.headers.has("cf-ray"), "Cloudflare edge missing");
    assert.ok(
      !/Dynamic server usage|DYNAMIC_SERVER_USAGE|Firebase service account is not configured|NEXT_HTTP_ERROR_FALLBACK/.test(
        body,
      ),
      "Rendering error",
    );
    if (path === "/")
      for (const name of ["districts", "categories", "destinations"])
        assert.ok(body.includes('href="/' + name + "/"), "No " + name + " links");
    if (path === "/sitemap.xml")
      assert.ok(
        body.includes("<urlset") && body.includes("/destinations/") && body.includes("/districts/"),
        "Missing sitemap entries",
      );
    if (path !== "/sitemap.xml" && marker !== expected) failures.push(path + " release not confirmed");
  } catch (error) {
    failures.push(path + " " + error.message.slice(0, 100));
  }
}
if (failures.length) {
  console.error(failures.join("\n"));
  process.exitCode = 1;
} else console.log("Production routes match", expected);
