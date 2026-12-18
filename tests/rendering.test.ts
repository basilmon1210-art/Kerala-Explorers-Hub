import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

test("public read fallbacks and sitemap propagate Next control-flow exceptions", async (t) => {
  // Resolve the project's Next aliases under Node's native TypeScript test runner.
  const hooks = registerHooks({
    resolve(specifier, ctx, next) {
      if (specifier.startsWith("@/")) {
        return next(new URL("../src/" + specifier.slice(2) + ".ts", import.meta.url).href, ctx);
      }
      return next(specifier === "next/navigation" ? "next/navigation.js" : specifier, ctx);
    },
  });
  t.after(() => hooks.deregister());
  // This test file runs in its own process. No Google calls or secrets are needed.
  process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID = "test";
  process.env.NEXT_PUBLIC_FIREBASE_API_KEY = "fixture";
  process.env.FIRESTORE_EMULATOR_HOST = "127.0.0.1:8099";
  const { fetchDistricts, fetchCategories, fetchSubcategoriesByCategory } = await import("../src/services/taxonomyService.ts");
  const { fetchPublishedCards } = await import("../src/services/destinationService.ts");
  const { fetchStories, fetchStoryBySlug } = await import("../src/services/storyService.ts");
  const { fetchHomeEvents } = await import("../src/services/eventService.ts");
  const { default: sitemap } = await import("../src/app/sitemap.ts");
  const signal = Object.assign(new Error("test signal"), { digest: "DYNAMIC_SERVER_USAGE" });
  const { publicDb } = await import("../src/lib/firebase/firestore.ts");
  t.mock.method(publicDb, "list", async () => { throw signal; });
  for (const read of [
    fetchDistricts, fetchCategories, () => fetchSubcategoriesByCategory("test"),
    fetchPublishedCards, fetchStories, () => fetchStoryBySlug("test"), fetchHomeEvents, sitemap,
  ]) {
    await assert.rejects(read(), (e) => e === signal);
  }
});
