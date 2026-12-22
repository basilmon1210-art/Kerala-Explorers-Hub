// Behavioural test of the "What's New in Kerala" carousel: the real component, bundled with esbuild, rendered with React in jsdom,
// with fake timers. It cannot judge looks or real touch gestures (needs a browser), but it proves the logic: one autoplay timer,
// 6 s cadence, pausing, reduced motion, empty / single / many events, wrap-around and cleanup.
import test, { mock } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { JSDOM } from "jsdom";
import { createRequire } from "node:module";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const require = createRequire(import.meta.url);
// Bundle INSIDE the project so `react` resolves to the same copy the test uses (two Reacts would break hooks).
const base = new URL("../node_modules/.keh-test/", import.meta.url).pathname;
mkdirSync(base, { recursive: true });
const dir = mkdtempSync(join(base, "carousel-"));
const stub = join(dir, "image.js");
writeFileSync(stub, 'import { createElement } from "react"; export default function Image(p) { const { fill, priority, ...r } = p; return createElement("img", { ...r, "data-fill": fill ? "1" : undefined }); }');
const out = join(dir, "carousel.cjs");
await build({
  entryPoints: [new URL("../src/components/common/EventsCarousel.tsx", import.meta.url).pathname],
  outfile: out, bundle: true, format: "cjs", platform: "node", jsx: "automatic", logLevel: "silent",
  external: ["react", "react-dom", "react/jsx-runtime"],
  alias: { "@": new URL("../src", import.meta.url).pathname },
  plugins: [{ name: "stub-next-image", setup: (b) => b.onResolve({ filter: /^next\/image$/ }, () => ({ path: stub })) }],
});

const dom = new JSDOM('<!doctype html><div id="root"></div>', { pretendToBeVisual: true, url: "https://keh.test/" });
const g = globalThis as any;
for (const k of ["window", "document", "navigator", "HTMLElement", "Element", "Node", "MouseEvent", "Event", "KeyboardEvent", "PointerEvent"]) {
  try { Object.defineProperty(g, k, { value: (dom.window as any)[k] ?? g[k], configurable: true, writable: true }); } catch { /* read-only global */ }
}
g.IS_REACT_ACT_ENVIRONMENT = true;
const React = require("react");
const { createRoot } = require("react-dom/client");
const { act } = React;
const Carousel = require(out).default;

// ---- browser APIs jsdom lacks ----
const state = { reduce: false, inView: true, canScroll: true, ioCallbacks: [] as any[], scrolls: [] as any[], intervals: 0, cleared: 0 };
(dom.window as any).matchMedia = g.matchMedia = (q: string) => ({ matches: state.reduce && /reduced-motion/.test(q), addEventListener() {}, removeEventListener() {} });
g.IntersectionObserver = class { cb: any; constructor(cb: any) { this.cb = cb; state.ioCallbacks.push(cb); } observe() { this.cb([{ isIntersecting: state.inView }]); } disconnect() {} };
g.ResizeObserver = class { cb: any; constructor(cb: any) { this.cb = cb; } observe() { this.cb([]); } disconnect() {} };
g.requestAnimationFrame = (f: any) => setTimeout(f, 0);
g.cancelAnimationFrame = (id: any) => clearTimeout(id);
Object.defineProperty(dom.window.HTMLElement.prototype, "scrollWidth", { configurable: true, get() { return state.canScroll ? 1000 : 400; } });
Object.defineProperty(dom.window.HTMLElement.prototype, "clientWidth", { configurable: true, get() { return 400; } });
Object.defineProperty(dom.window.HTMLElement.prototype, "offsetLeft", { configurable: true, get() { const li = this.closest?.("li") ?? this; const i = Array.from(li.parentElement?.children ?? []).indexOf(li); return i < 0 ? 0 : i * 300; } });
(dom.window.HTMLElement.prototype as any).scrollTo = function (o: any) { state.scrolls.push(o); this.scrollLeft = o.left; this.dispatchEvent(new dom.window.Event("scroll")); }; // a real browser scrolls, then fires `scroll`

const ev = (i: number, o: any = {}) => ({
  id: `e${i}`, title: `Event ${i}`, category: "Festival", district: "Idukki", location: "Town", cover: null, dateLabel: "14 Jan 2027", timeLabel: "", description: null, url: null,
  startsAt: "2099-01-01T00:00:00.000Z", endsAt: "2099-01-02T00:00:00.000Z", phase: "upcoming", ...o,
});

let root: any;
async function mount(events: any[]) {
  const el = dom.window.document.getElementById("root")!;
  root = createRoot(el);
  await act(async () => root.render(React.createElement(Carousel, { events, heading: "What's New in Kerala", subheading: "sub", emptyText: "No upcoming events" })));
  return el;
}
const unmount = () => act(async () => root.unmount());
const tick = (ms: number) => act(async () => mock.timers.tick(ms));
const reset = () => { state.reduce = false; state.inView = true; state.canScroll = true; state.scrolls = []; mock.timers.reset(); mock.timers.enable({ apis: ["setInterval", "setTimeout", "Date"], now: 0 }); };
const intervalsStarted = () => (mock.timers as any); // (count is verified through scroll cadence below)

test("empty list: friendly message, no controls, no autoplay", async () => {
  reset();
  const el = await mount([]);
  assert.match(el.textContent!, /No upcoming events/);
  assert.equal(el.querySelectorAll("button").length, 0);
  await tick(30_000);
  assert.equal(state.scrolls.length, 0);
  await unmount();
});

test("one event: renders the card, no controls and no autoplay (nothing to scroll to)", async () => {
  reset(); state.canScroll = false;
  const el = await mount([ev(1)]);
  assert.match(el.textContent!, /Event 1/);
  assert.equal(el.querySelectorAll("button").length, 0);
  await tick(30_000);
  assert.equal(state.scrolls.length, 0);
  await unmount();
});

test("many events: advances every 6 s, one step each (no timer pile-up), 16:9 cards", async () => {
  reset();
  const el = await mount([ev(1), ev(2), ev(3)]);
  assert.equal(el.querySelectorAll("li").length, 3);
  assert.ok(el.querySelector(".aspect-video"));
  await tick(5_999); assert.equal(state.scrolls.length, 0);
  await tick(1); assert.equal(state.scrolls.length, 1);
  assert.equal(state.scrolls[0].left, 300); assert.equal(state.scrolls[0].behavior, "smooth");
  await tick(6_000); assert.equal(state.scrolls.length, 2);
  await tick(60_000); assert.equal(state.scrolls.length, 12, "exactly one step per 6 s => a single timer");
  await unmount();
});

test("wraps from the last event back to the first", async () => {
  reset();
  const el = await mount([ev(1), ev(2)]);
  const next = el.querySelector('button[aria-label="Next event"]') as HTMLButtonElement;
  await act(async () => next.click());
  await tick(50); // let the rAF-throttled scroll handler update the current card
  assert.equal(state.scrolls.at(-1).left, 300);
  await act(async () => next.click());
  await tick(50);
  assert.equal(state.scrolls.at(-1).left, 0, "after the last card, Next wraps to the first");
  const prev = el.querySelector('button[aria-label="Previous event"]') as HTMLButtonElement;
  await act(async () => prev.click());
  assert.equal(state.scrolls.at(-1).left, 300, "Previous from the first wraps to the last");
  await unmount();
});

test("hovering with a mouse pauses autoplay; leaving resumes it", async () => {
  reset();
  const el = await mount([ev(1), ev(2), ev(3)]);
  const sec = el.querySelector("section")!;
  const pe = (type: string, pointerType: string) => { const e = new dom.window.Event(type, { bubbles: true }) as any; e.pointerType = pointerType; return e; };
  await act(async () => { sec.dispatchEvent(pe("pointerover", "mouse")); });
  // React's onPointerEnter is simulated from pointerover/out in React 17+
  await tick(20_000);
  const whileHovering = state.scrolls.length;
  await act(async () => { sec.dispatchEvent(pe("pointerout", "mouse")); });
  await tick(6_000);
  assert.ok(whileHovering === 0 && state.scrolls.length >= 1, `hover ${whileHovering}, after ${state.scrolls.length}`);
  await unmount();
});

test("a touch interaction pauses autoplay for 10 s", async () => {
  reset();
  const el = await mount([ev(1), ev(2), ev(3)]);
  const sec = el.querySelector("section")!;
  const e = new dom.window.Event("pointerdown", { bubbles: true }) as any; e.pointerType = "touch";
  await act(async () => { sec.dispatchEvent(e); });
  await tick(6_000); assert.equal(state.scrolls.length, 0);
  await tick(6_000); assert.equal(state.scrolls.length, 1, "resumed after the pause");
  await unmount();
});

test("pause button stops autoplay and can restart it", async () => {
  reset();
  const el = await mount([ev(1), ev(2), ev(3)]);
  const pause = el.querySelector('button[aria-label="Pause automatic sliding"]') as HTMLButtonElement;
  await act(async () => pause.click());
  await tick(30_000); assert.equal(state.scrolls.length, 0);
  const play = el.querySelector('button[aria-label="Start automatic sliding"]') as HTMLButtonElement;
  await act(async () => play.click());
  await tick(6_000); assert.equal(state.scrolls.length, 1);
  await unmount();
});

test("prefers-reduced-motion: NO autoplay at all; manual controls still work without smooth scrolling", async () => {
  reset(); state.reduce = true;
  const el = await mount([ev(1), ev(2), ev(3)]);
  await tick(60_000); assert.equal(state.scrolls.length, 0);
  await act(async () => (el.querySelector('button[aria-label="Next event"]') as HTMLButtonElement).click());
  assert.equal(state.scrolls.length, 1); assert.equal(state.scrolls[0].behavior, "auto");
  await unmount();
});

test("off-screen carousel does not autoplay", async () => {
  reset(); state.inView = false;
  await mount([ev(1), ev(2), ev(3)]);
  await tick(30_000); assert.equal(state.scrolls.length, 0);
  await unmount();
});

test("unmounting stops the timer (no leaks)", async () => {
  reset();
  await mount([ev(1), ev(2), ev(3)]);
  await unmount();
  await tick(60_000); assert.equal(state.scrolls.length, 0);
});

test("a finished event is dropped in the browser even if the cached page still listed it", async () => {
  reset();
  mock.timers.setTime(Date.parse("2099-06-01T00:00:00Z")); // "now" is after e1's window, before e2's
  const el = await mount([ev(1), ev(2, { startsAt: "2099-07-01T00:00:00.000Z", endsAt: "2099-07-02T00:00:00.000Z" })]);
  assert.ok(!/Event 1/.test(el.textContent!) && /Event 2/.test(el.textContent!));
  await unmount();
});

test("an event whose time has come is relabelled 'Happening now' in the browser", async () => {
  reset();
  mock.timers.setTime(Date.parse("2099-01-01T12:00:00Z"));
  const el = await mount([ev(1), ev(2, { startsAt: "2099-07-01T00:00:00.000Z", endsAt: "2099-07-02T00:00:00.000Z" })]);
  assert.match(el.textContent!, /Happening now/);
  await unmount();
});

test("event links and separate image search links open safely in new tabs", async () => {
  reset();
  const el = await mount([ev(1, { url: "https://tickets.example/x" }), ev(2)]);
  const a = el.querySelector("a")!;
  assert.equal(a.getAttribute("target"), "_blank"); assert.match(a.getAttribute("rel")!, /noopener/); assert.match(a.getAttribute("rel")!, /noreferrer/);
  assert.equal(el.querySelectorAll('a[href^="https://tickets.example"]').length, 1);
  assert.equal(el.querySelectorAll('a[href^="https://www.google.com/search"]').length, 2);
  assert.equal(el.querySelectorAll('li')[1].querySelector("h3")!.closest("a"), null);
  await unmount();
});

test("missing and broken photos use credited real photographs and remove stale credits", async () => {
  reset();
  const el = await mount([
    ev(1, { title: "Adoor Gajamela" }),
    ev(2, { title: "Toofan Marathon", cover: "/missing.jpg", credit: {name:"Author",source:"https://example.org",license:"https://creativecommons.org/licenses/by/4.0/"} }),
    ev(3, { title: "Concert", cover: "https://images.unsplash.com/missing.jpg" }),
  ]);
  const src = () => Array.from(el.querySelectorAll("img"), (image) => image.getAttribute("src"));
  assert.deepEqual(src(), ["/event-photos/adoor.jpg", "/missing.jpg", "https://images.unsplash.com/missing.jpg"]);
  assert.match(el.textContent!, /Photo by Author/);
  for (const img of Array.from(el.querySelectorAll("img")).slice(1)) {
    await act(async () => { img.dispatchEvent(new dom.window.Event("error")); });
  }
  assert.deepEqual(src(), ["/event-photos/adoor.jpg", "/event-photos/kochi-run.jpg", "/event-photos/concert.jpg"]);
  assert.doesNotMatch(el.textContent!, /Photo by Author/);
  assert.match(el.textContent!, /Indian Navy/);
  const backup = el.querySelector("img")!;
  assert.match(backup.alt, /Adoor Parthasarathy Temple/);
  await act(async () => { backup.dispatchEvent(new dom.window.Event("error")); });
  assert.equal(el.querySelectorAll("li")[0].querySelector("img"), null);
  assert.match(el.querySelectorAll("li")[0].textContent!, /14 Jan 2027/);
  assert.doesNotMatch(el.textContent!, /Saatvik.Jacob/);
  await unmount();
});
