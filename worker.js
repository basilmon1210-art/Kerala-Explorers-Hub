// OpenNext still handles normal traffic. Only a real scheduled invocation receives
// this object in its request-scoped bindings. A public header cannot create it.
import app from "./.open-next/worker.js";
export * from "./.open-next/worker.js";
export default {
  fetch: app.fetch,
  async scheduled(controller, env, ctx) {
    if (controller.cron !== "30 0 * * *") return;
    const request = new Request(new URL("/api/maintenance/events", env.SITE_URL), { method: "POST" });
    const response = await app.fetch(request, { ...env, KEH_EVENT_TRIGGER: { time: controller.scheduledTime } }, ctx);
    await response.body?.cancel();
    if (!response.ok) throw Error("Scheduled events returned " + response.status);
  },
};
