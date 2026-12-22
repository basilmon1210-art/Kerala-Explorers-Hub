"use client";

import Image from "next/image";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { eventPhoto, googleImages } from "@/lib/event-photo";
import { canOptimizeImage, eventPlace, PHASE_LABEL } from "@/lib/events";
import type { EventPhase } from "@/types/entities";

export interface EventCardData {
  id: string;
  title: string;
  category: string | null;
  district: string | null;
  location: string | null;
  cover: string | null;
  credit?: {name:string;license:string;source:string} | null;
  dateLabel: string;
  timeLabel: string;
  description: string | null;
  url: string | null;
  startsAt: string; // ISO instants, so the browser can refine the phase without a refetch
  endsAt: string;
  phase: EventPhase;
}

const INTERVAL_MS = 6000;
const TOUCH_PAUSE_MS = 10_000;

const phaseAt = (e: EventCardData, now: number): EventPhase => (now < Date.parse(e.startsAt) ? "upcoming" : now <= Date.parse(e.endsAt) ? "happening_now" : "completed");

/**
 * "What's New in Kerala" carousel. Native CSS scroll-snap does the moving (compositor-driven, swipe/trackpad/keyboard for
 * free, no animation library). JS only adds: ONE autoplay interval, prev/next/dots, a pause button, and pausing while the
 * pointer/focus is inside, after a touch, while off-screen or in a background tab. With `prefers-reduced-motion` there is no
 * autoplay at all. The server renders the phase labels; the browser re-checks them against the current time on mount, so a
 * cached page never shows a finished event as upcoming.
 */
export default function EventsCarousel({ events, heading, subheading, emptyText }: { events: EventCardData[]; heading: React.ReactNode; subheading: React.ReactNode; emptyText: React.ReactNode }) {
  const root = useRef<HTMLElement>(null);
  const track = useRef<HTMLUListElement>(null);
  const [active, setActive] = useState(0);
  const [canScroll, setCanScroll] = useState(false);
  const [playing, setPlaying] = useState(true);
  const [reduce, setReduce] = useState(false);
  const [now, setNow] = useState<number | null>(null);
  const hold = useRef({ hover: false, focus: false, inView: true, tabVisible: true, until: 0 });

  useEffect(() => {
    const refresh = () => setNow(Date.now());
    refresh();
    document.addEventListener("visibilitychange", refresh);
    return () => document.removeEventListener("visibilitychange", refresh);
  }, []);
  useEffect(() => {
    if (now === null) return;
    const next = Math.min(...events.flatMap(e => [Date.parse(e.startsAt), Date.parse(e.endsAt)+1]).filter(t=>t>now));
    if (!Number.isFinite(next)) return;
    const timer = window.setTimeout(() => setNow(Date.now()), Math.min(2147483647, Math.max(1, next-Date.now())));
    return () => window.clearTimeout(timer);
  }, [now, events]);
  const items = useMemo(
    () => (now === null ? events : events.map((e) => ({ ...e, phase: phaseAt(e, now) })).filter((e) => e.phase !== "completed")),
    [events, now],
  );
  const n = items.length;

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduce(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  // Is there anything to scroll to? (1 card, or all cards fit => no controls, no autoplay)
  useEffect(() => {
    const el = track.current;
    if (!el) return;
    const measure = () => setCanScroll(el.scrollWidth - el.clientWidth > 4);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [n]);

  // Visibility gates for autoplay: section on screen, tab in foreground.
  useEffect(() => {
    const h = hold.current;
    const io = new IntersectionObserver(([entry]) => (h.inView = entry.isIntersecting), { threshold: 0.35 });
    if (root.current) io.observe(root.current);
    const vis = () => (h.tabVisible = !document.hidden);
    document.addEventListener("visibilitychange", vis);
    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", vis);
    };
  }, []);

  // Which card is current: derived from the scroll position (rAF-throttled, state only changes when the index does).
  useEffect(() => {
    const el = track.current;
    if (!el) return;
    let raf = 0;
    const compute = () => {
      raf = 0;
      const lis = Array.from(el.children) as HTMLElement[]; const left=el.scrollLeft;
      if (!lis.length) return;
      if (left >= el.scrollWidth - el.clientWidth - 2) return setActive(lis.length - 1);
      let best = 0;
      for (let i = 1; i < lis.length; i++) if (Math.abs(lis[i].offsetLeft - left) < Math.abs(lis[best].offsetLeft - left)) best = i;
      setActive(best);
    };
    const onScroll = () => (raf ||= requestAnimationFrame(compute));
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      el.removeEventListener("scroll", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [n]);

  const goTo = useCallback((i: number) => {
    const el = track.current;
    const li = el?.children[i] as HTMLElement | undefined;
    if (!el || !li) return;
    el.scrollTo({ left: li.offsetLeft, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, []);
  // Arrows move between real scroll STOPS, not cards: when two cards fit side by side the last two share one stop (the end of
  // the track), so stepping by card index would make "Previous" from the end appear to do nothing.
  const step = useCallback((dir: 1 | -1) => {
    const el = track.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    const stops = [...new Set(Array.from(el.children).map((li) => Math.min(Math.round((li as HTMLElement).offsetLeft), max)))];
    if (stops.length < 2) return;
    let cur = 0;
    for (let i = 1; i < stops.length; i++) if (Math.abs(stops[i] - el.scrollLeft) < Math.abs(stops[cur] - el.scrollLeft)) cur = i;
    el.scrollTo({ left: stops[(cur + dir + stops.length) % stops.length], behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, []);
  const stepRef = useRef(step);
  stepRef.current = step;

  // The ONE autoplay timer. Cleared on unmount and whenever autoplay stops being allowed.
  useEffect(() => {
    if (!canScroll || reduce || !playing) return;
    const id = setInterval(() => {
      const h = hold.current;
      if (h.hover || h.focus || !h.inView || !h.tabVisible || Date.now() < h.until) return;
      stepRef.current(1);
    }, INTERVAL_MS);
    return () => clearInterval(id);
  }, [canScroll, reduce, playing]);

  const autoplaying = canScroll && !reduce && playing;
  const btn = "grid h-10 w-10 place-items-center rounded-full border border-muted-border bg-white text-ink transition-colors hover:bg-sand-light focus-visible:outline focus-visible:outline-2 focus-visible:outline-kerala-green";

  return (
    <section
      ref={root}
      aria-roledescription="carousel"
      aria-label="What's new in Kerala"
      className="mx-auto max-w-7xl px-4 py-14 sm:px-6"
      onPointerEnter={(e) => e.pointerType === "mouse" && (hold.current.hover = true)}
      onPointerLeave={(e) => e.pointerType === "mouse" && (hold.current.hover = false)}
      onPointerDown={(e) => e.pointerType !== "mouse" && (hold.current.until = Date.now() + TOUCH_PAUSE_MS)}
      onFocus={() => (hold.current.focus = true)}
      onBlur={() => (hold.current.focus = false)}
    >
      <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-end sm:gap-4">
        <div>
          <h2 className="font-display text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">{heading}</h2>
          <p className="mt-1 text-sm text-ink-soft">{subheading}</p>
        </div>
        {canScroll && (
          <div className="flex shrink-0 items-center gap-2">
            <button type="button" className={btn} onClick={() => setPlaying((p) => !p)} aria-label={playing && !reduce ? "Pause automatic sliding" : "Start automatic sliding"} disabled={reduce}>
              {autoplaying ? <span aria-hidden>❚❚</span> : <span aria-hidden>▶</span>}
            </button>
            <button type="button" className={btn} onClick={() => step(-1)} aria-label="Previous event"><span aria-hidden>←</span></button>
            <button type="button" className={btn} onClick={() => step(1)} aria-label="Next event"><span aria-hidden>→</span></button>
          </div>
        )}
      </div>

      {n === 0 ? (
        <p className="mt-6 rounded-3xl border border-dashed border-muted-border bg-sand-light/40 px-6 py-12 text-center text-sm text-ink-soft">{emptyText}</p>
      ) : (
        <>
          <ul
            ref={track}
            aria-live={autoplaying ? "off" : "polite"}
            className="relative mt-6 flex snap-x snap-mandatory gap-4 overflow-x-auto overscroll-x-contain pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {items.map((e, i) => (
              <li key={e.id} role="group" aria-roledescription="slide" aria-label={`${i + 1} of ${n}`} className="w-full min-w-0 shrink-0 snap-start sm:w-[80%] lg:w-[calc(50%-0.5rem)]">
                <EventCard e={e} index={i} />
              </li>
            ))}
          </ul>
          {canScroll && (
            <div className="mt-4 flex flex-wrap justify-center gap-2" role="group" aria-label="Choose an event">
              {items.map((e, i) => (
                <button
                  key={e.id}
                  type="button"
                  onClick={() => goTo(i)}
                  aria-label={`Go to event ${i + 1}: ${e.title}`}
                  aria-current={i === active}
                  className={`h-2 rounded-full transition-[background-color,width] duration-200 [transition-timing-function:cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none ${i === active ? "w-6 bg-kerala-green" : "w-2 bg-muted-border hover:bg-ink-soft/50"}`}
                />
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
}

function EventCard({ e, index }: { e: EventCardData; index: number }) {
  const [failed, setFailed] = useState<string[]>([]);
  const cover = e.cover && !failed.includes(e.cover) ? e.cover : null;
  const related = cover ? null : eventPhoto(e.title, e.category, e.location);
  const photo = related && !failed.includes(related.src) ? related : null;
  const src = cover ?? photo?.src;
  const onError = () => {
    if (src) setFailed((previous) => previous.includes(src) ? previous : [...previous, src]);
  };
  const meta = [e.dateLabel, e.timeLabel].filter(Boolean).join(" · ");
  const place = eventPlace(e.location, e.district);
  const body = (
    <>
      <div className="relative aspect-video w-full min-h-52 overflow-hidden rounded-3xl bg-gradient-to-br from-kerala-green to-coffee">
        {cover && canOptimizeImage(cover) ? (
          <Image src={cover} alt="" fill sizes="(min-width: 1024px) 46vw, 92vw" loading={index < 2 ? "eager" : "lazy"} onError={onError} className="object-cover" />
        ) : src ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={src} src={src} alt={photo?.caption ?? ""} onError={onError} loading={index < 2 ? "eager" : "lazy"}
            style={photo ? { objectPosition: "50% " + photo.position + "%" } : undefined}
            decoding="async" className="absolute inset-0 h-full w-full object-cover" />
        ) : (
          <p className="absolute left-4 top-12 font-display text-lg font-bold text-white/90 sm:left-5 sm:top-16 sm:text-2xl">
            {e.dateLabel}
          </p>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/25 to-transparent" />
        <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
          {e.category && <span className="rounded-full bg-black/60 backdrop-blur-sm px-2.5 py-1 text-[11px] font-bold text-white">{e.category}</span>}
          <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${e.phase === "happening_now" ? "bg-spice text-white" : "bg-white/90 text-ink"}`}>{PHASE_LABEL[e.phase]}</span>
        </div>
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/65 to-transparent p-4 pt-8 drop-shadow-sm sm:p-5 sm:pt-10">
          <h3 className="line-clamp-2 font-display text-lg font-extrabold leading-snug tracking-tight text-white sm:text-xl">{e.title}</h3>
          {(src || e.timeLabel) && <p className="mt-1 text-xs font-medium text-white/85 sm:text-sm">{src ? meta : e.timeLabel}</p>}
          {place && <p className="line-clamp-2 text-xs text-white/90 sm:line-clamp-1 sm:text-sm">📍 {place}</p>}
          {e.description && <p className="mt-1.5 hidden text-xs text-white/85 sm:line-clamp-2">{e.description}</p>}
        </div>
      </div>
    </>
  );
  const card = e.url ? (
    <a href={e.url} target="_blank" rel="noopener noreferrer" className="block focus-visible:outline focus-visible:outline-2 focus-visible:outline-kerala-green" aria-label={`${e.title} — more information (opens in a new tab)`}>{body}</a>
  ) : (
    <div>{body}</div>
  );
  return (
    <div>
      {card}
      <div className="mt-2 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 px-1 text-xs text-ink-soft">
        {photo ? (
          <p>
            <a href={photo.source} title={photo.title} rel="noopener noreferrer" target="_blank" className="hover:underline">
              {photo.caption}
            </a>
            {" · "}
            {photo.publisher ? <a href={photo.publisher} rel="noopener noreferrer" target="_blank" className="hover:underline">{photo.author}</a> : photo.author}
            {" · "}
            <a href={photo.licenseUrl} rel="noopener noreferrer" target="_blank" className="underline">{photo.license}</a>
          </p>
        ) : cover && e.credit ? (
          <p>
            <a href={e.credit.source} rel="noopener noreferrer" target="_blank">Photo by {e.credit.name}</a>
            {" · "}<a href={e.credit.license} rel="noopener noreferrer" target="_blank" className="underline">{e.credit.license.includes("/zero/") ? "CC0" : "CC BY 4.0"}</a> · resized
          </p>
        ) : null}
        <a href={googleImages(e.title, e.location)} target="_blank" rel="noopener noreferrer"
          aria-label={`Search Google Images for ${e.title} (opens in a new tab)`}
          className="whitespace-nowrap font-medium text-kerala-green hover:underline">
          Google Images
        </a>
      </div>
    </div>
  );
}
