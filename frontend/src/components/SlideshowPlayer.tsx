import {
  ChevronLeft, ChevronRight, Expand, ListOrdered, NotebookPen, Pause, Play, RotateCcw, Shrink, X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { heroArt } from "../lib/mlbb";
import { slideshowSplash } from "../lib/slideshowSplash";
import {
  buildTimeline, fmtClock, indexOf, letterboxOn, normalizeDeck, safeImage, scheduleInfo, startOf, themeOf, timelineMs,
  type Slideshow, type SlideTransition, type TimelineEntry,
} from "../lib/slides";
import { calmMotion } from "./Charts";
import { SlideView, type Scene } from "./SlideView";

const LEAVE_MS = 1150;

/** Ask for full screen inside the click that starts the show (browsers require a user gesture). */
export function enterFullscreen(): void {
  const el = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => void };
  if (document.fullscreenElement) return;
  try {
    const p = el.requestFullscreen?.({ navigationUI: "hide" });
    if (p && typeof p.catch === "function") p.catch(() => undefined);
    else el.webkitRequestFullscreen?.();
  } catch { /* not supported (iPhone): the show still covers the screen */ }
}
function exitFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen().catch(() => undefined);
}

type WakeLock = { release: () => Promise<void> };

/** Cinematic full-screen player: opening titles, chapter cards, timed slides, closing card. */
export function SlideshowPlayer({ show, start, onExit }: {
  show: Slideshow; start?: { chapter: number; slide?: number } | null; onExit: () => void;
}) {
  const deck = useMemo(() => normalizeDeck(show.data), [show.data]);
  const theme = themeOf(show.theme);
  const timeline = useMemo(() => buildTimeline(deck), [deck]);
  const total = timelineMs(timeline);
  const [index, setIndex] = useState(() => start ? indexOf(timeline, start.chapter, start.slide) : 0);
  const [leaving, setLeaving] = useState<{ index: number; id: number } | null>(null);
  const [playing, setPlaying] = useState(deck.settings.autoplay);
  const [controls, setControls] = useState(true);
  const [panel, setPanel] = useState<"chapters" | "notes" | null>(null);
  const [isFs, setIsFs] = useState(!!document.fullscreenElement);
  const [flash, setFlash] = useState<"play" | "pause" | null>(null);
  const [, setTick] = useState(0);
  const calm = useMemo(() => calmMotion(), []);
  const remaining = useRef(timeline[index]?.ms ?? 0);
  const startedAt = useRef(0);
  const timer = useRef<number | null>(null);
  const hideTimer = useRef<number | null>(null);
  const swipe = useRef<{ x: number; y: number; t: number } | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const leaveId = useRef(0);
  const entry = timeline[index];
  const last = timeline.length - 1;

  const go = useCallback((next: number) => {
    if (!timeline.length) return;
    const target = Math.max(0, Math.min(last, next));
    setIndex((current) => {
      if (current === target) return current;
      leaveId.current += 1;
      setLeaving({ index: current, id: leaveId.current });
      return target;
    });
  }, [last, timeline.length]);

  // New screen: full time again.
  useEffect(() => {
    remaining.current = timeline[index]?.ms ?? 0;
    startedAt.current = performance.now();
  }, [index, timeline]);
  useEffect(() => {
    if (!leaving) return;
    const t = window.setTimeout(() => setLeaving((l) => (l?.id === leaving.id ? null : l)), LEAVE_MS);
    return () => window.clearTimeout(t);
  }, [leaving]);

  // Auto-advance timer that survives pause/resume.
  useEffect(() => {
    if (!playing || !entry) return;
    startedAt.current = performance.now();
    timer.current = window.setTimeout(() => {
      if (index < last) go(index + 1);
      else if (deck.settings.loop) go(0);
      else setPlaying(false);
    }, Math.max(0, remaining.current));
    return () => {
      if (timer.current) window.clearTimeout(timer.current);
      remaining.current = Math.max(0, remaining.current - (performance.now() - startedAt.current));
    };
  }, [playing, index, entry, last, go, deck.settings.loop]);

  // Clock for the control bar.
  useEffect(() => {
    if (!controls) return;
    const t = window.setInterval(() => setTick((n) => n + 1), 500);
    return () => window.clearInterval(t);
  }, [controls]);

  // Keep the screen awake while presenting.
  useEffect(() => {
    let lock: WakeLock | null = null;
    const nav = navigator as Navigator & { wakeLock?: { request: (k: "screen") => Promise<WakeLock> } };
    if (playing) nav.wakeLock?.request("screen").then((l) => { lock = l; }).catch(() => undefined);
    return () => { void lock?.release().catch(() => undefined); };
  }, [playing]);

  useEffect(() => {
    const onFs = () => setIsFs(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onFs);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    root.current?.focus();
    return () => { document.removeEventListener("fullscreenchange", onFs); document.body.style.overflow = prevOverflow; };
  }, []);

  // Preload the next picture so it never pops in.
  useEffect(() => {
    const next = timeline[index + 1];
    if (next?.kind !== "slide") return;
    const s = deck.chapters[next.chapter]?.slides[next.slide];
    const src = safeImage(s?.image) || (s?.hero ? slideshowSplash(s.hero, s.heroSkin) || heroArt(s.hero) : "");
    if (src) { const img = new Image(); img.src = src; }
  }, [index, timeline, deck]);

  const poke = useCallback(() => {
    setControls(true);
    if (hideTimer.current) window.clearTimeout(hideTimer.current);
    hideTimer.current = window.setTimeout(() => setControls(false), 2800);
  }, []);
  useEffect(() => { poke(); return () => { if (hideTimer.current) window.clearTimeout(hideTimer.current); }; }, [poke]);
  const showControls = controls || !playing || panel !== null;

  const toggle = useCallback(() => {
    const next = !playing;
    if (next && index === last && remaining.current <= 50) go(0);
    setPlaying(next);
    setFlash(next ? "play" : "pause");
    window.setTimeout(() => setFlash(null), 650);
  }, [playing, index, last, go]);
  const exit = useCallback(() => { exitFullscreen(); onExit(); }, [onExit]);
  const toggleFs = () => { if (document.fullscreenElement) exitFullscreen(); else enterFullscreen(); };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.key;
      if (k === " " || k === "k" || k === "K") { e.preventDefault(); toggle(); }
      else if (k === "ArrowRight" || k === "PageDown" || k === "l" || k === "L") { e.preventDefault(); go(index + 1); }
      else if (k === "ArrowLeft" || k === "PageUp" || k === "j" || k === "J") { e.preventDefault(); go(index - 1); }
      else if (k === "Home") go(0);
      else if (k === "End") go(last);
      else if (k === "f" || k === "F") toggleFs();
      else if (k === "n" || k === "N") setPanel((p) => (p === "notes" ? null : "notes"));
      else if (k === "c" || k === "C") setPanel((p) => (p === "chapters" ? null : "chapters"));
      else if (k === "Escape") { if (panel) setPanel(null); else if (!document.fullscreenElement) exit(); }
      else if (/^[1-9]$/.test(k) && deck.chapters[Number(k) - 1]?.slides.length) go(indexOf(timeline, Number(k) - 1));
      else return;
      poke();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggle, go, index, last, panel, exit, poke, deck.chapters, timeline]);

  function sceneFor(e: TimelineEntry | undefined): Scene | null {
    if (!e) return null;
    if (e.kind === "intro") {
      const when = scheduleInfo(show.scheduled_date, show.scheduled_time);
      const meta = [show.author_name && `By ${show.author_name}`, when.state !== "none" && when.label,
        `${deck.chapters.filter((c) => c.slides.length).length} chapters`].filter(Boolean).join(" · ");
      return { kind: "intro", title: show.title, meta, description: show.description };
    }
    if (e.kind === "chapter") return { kind: "chapter", chapter: deck.chapters[e.chapter], chapterIndex: e.chapter };
    if (e.kind === "outro") return {
      kind: "outro", title: show.title, children: <>
        <button type="button" className="cine-btn cine-btn--primary" onClick={(ev) => { ev.stopPropagation(); go(0); setPlaying(true); }}><RotateCcw size={16} /> Watch again</button>
        <button type="button" className="cine-btn" onClick={(ev) => { ev.stopPropagation(); exit(); }}><X size={16} /> Close</button>
      </>,
    };
    return { kind: "slide", slide: deck.chapters[e.chapter].slides[e.slide], chapter: deck.chapters[e.chapter], chapterIndex: e.chapter };
  }
  const transitionOf = (e: TimelineEntry | undefined): SlideTransition => {
    if (!e || calm) return "fade";
    if (e.kind === "slide") return deck.chapters[e.chapter].slides[e.slide].transition ?? "fade";
    return e.kind === "chapter" ? "dip" : e.kind === "outro" ? "blur" : "fade";
  };
  const trans = transitionOf(entry);
  const current = sceneFor(entry);
  const previous = leaving ? sceneFor(timeline[leaving.index]) : null;
  const slideEntry = entry?.kind === "slide" ? entry : null;
  const currentSlide = slideEntry ? deck.chapters[slideEntry.chapter].slides[slideEntry.slide] : null;
  const nextEntry = timeline[index + 1];
  const nextScene = sceneFor(nextEntry);
  const elapsed = Math.min(total, startOf(timeline, index) + ((entry?.ms ?? 0) - (playing ? Math.max(0, remaining.current - (performance.now() - startedAt.current)) : remaining.current)));
  const chapterNow = entry && (entry.kind === "slide" || entry.kind === "chapter") ? entry.chapter : -1;
  const slidesTotal = timeline.filter((e) => e.kind === "slide").length;
  const slideNo = timeline.slice(0, index + 1).filter((e) => e.kind === "slide").length;

  function onPointerDown(e: React.PointerEvent) {
    if ((e.target as HTMLElement).closest(".cine-ui, button, a")) return;
    swipe.current = { x: e.clientX, y: e.clientY, t: performance.now() };
  }
  function onPointerUp(e: React.PointerEvent) {
    const s = swipe.current;
    swipe.current = null;
    if (!s || (e.target as HTMLElement).closest(".cine-ui, button, a")) return;
    const dx = e.clientX - s.x, dy = e.clientY - s.y;
    if (Math.abs(dy) > 15) return; // Let long slide content scroll without changing slides.
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.3) { go(index + (dx < 0 ? 1 : -1)); poke(); return; }
    if (panel) { setPanel(null); return; }
    const w = root.current?.clientWidth ?? window.innerWidth;
    if (e.clientX < w * 0.28) go(index - 1);
    else if (e.clientX > w * 0.72) go(index + 1);
    else if (e.pointerType === "mouse" || controls) toggle();
    poke();
  }

  if (!timeline.length || !current) {
    return <div className="cine cine--empty" role="dialog" aria-label="Slideshow" tabIndex={-1} ref={root}>
      <div className="cine-empty-card"><p>This slideshow has no slides yet.</p><button type="button" className="cine-btn cine-btn--primary" onClick={exit}>Close</button></div>
    </div>;
  }

  const lb = letterboxOn(deck, theme);
  return (
    <div ref={root} tabIndex={-1} role="dialog" aria-label={`Slideshow: ${show.title}`}
      className={`cine ${calm ? "cine--calm" : ""} ${lb ? "cine--letterbox" : ""} ${deck.settings.grain ? "cine--grain" : ""} ${showControls ? "" : "cine--idle"}`}
      style={{ "--grain": theme.grain, "--accent": theme.accent, "--accent2": theme.accent2 } as CSSProperties}
      onPointerMove={(e) => { if (e.pointerType === "mouse") poke(); }} onPointerDown={onPointerDown} onPointerUp={onPointerUp}>
      <div className="cine-stage cine-stage--full">
        {previous && leaving && <div key={`out-${leaving.id}`} className={`cine-layer cine-layer--out cine-out--${trans}`} aria-hidden="true">
          <SlideView scene={previous} theme={theme} ms={timeline[leaving.index]?.ms} />
        </div>}
        <div key={`in-${index}`} className={`cine-layer cine-layer--in cine-in--${trans}`} aria-live="polite">
          <SlideView scene={current} theme={theme} ms={entry.ms} paused={!playing} />
        </div>
      </div>
      <div className="cine-vignette" aria-hidden="true" />
      <div className="cine-grain" aria-hidden="true" />
      <div className="cine-bar cine-bar--top" aria-hidden="true" />
      <div className="cine-bar cine-bar--bottom" aria-hidden="true" />
      {flash && <div className="cine-flash" aria-hidden="true">{flash === "play" ? <Play size={44} /> : <Pause size={44} />}</div>}

      <div className="cine-ui cine-ui--top">
        <div className="cine-progress" aria-hidden="true">
          {timeline.map((e, i) => <span key={i} className="cine-seg" style={{ flexGrow: e.ms }}>
            <span className={`cine-seg__fill ${i < index ? "cine-seg__fill--done" : i === index ? "cine-seg__fill--now" : ""}`}
              style={i === index ? { animationDuration: `${e.ms}ms`, animationPlayState: playing ? "running" : "paused" } as CSSProperties : undefined}
              key={i === index ? `now-${index}` : `seg-${i}`} />
          </span>)}
        </div>
        <div className="cine-topline">
          <div className="cine-topline__title">
            <span className="cine-topline__show">{show.title}</span>
            {chapterNow >= 0 && <span className="cine-topline__chapter">{deck.chapters[chapterNow].title || `Chapter ${chapterNow + 1}`}</span>}
          </div>
          <button type="button" className="cine-icon" aria-label="Close slideshow" title="Close (Esc)" onClick={exit}><X size={20} /></button>
        </div>
      </div>

      {panel === "chapters" && <div className="cine-ui cine-panel" role="dialog" aria-label="Chapters">
        <div className="cine-panel__title">Chapters</div>
        <ol>
          {deck.chapters.map((c, ci) => c.slides.length ? <li key={c.id}>
            <button type="button" className={`cine-panel__item ${ci === chapterNow ? "cine-panel__item--on" : ""}`}
              onClick={() => { go(indexOf(timeline, ci)); setPanel(null); }}>
              <span className="cine-panel__no">{String(ci + 1).padStart(2, "0")}</span>
              <span className="min-w-0 flex-1"><span className="cine-panel__name">{c.title || `Chapter ${ci + 1}`}</span>
                <span className="cine-panel__meta">{c.slides.length} {c.slides.length === 1 ? "slide" : "slides"}</span></span>
            </button>
          </li> : null)}
        </ol>
      </div>}
      {panel === "notes" && <div className="cine-ui cine-panel cine-panel--notes" role="dialog" aria-label="Presenter notes">
        <div className="cine-panel__title">Presenter notes</div>
        <p className="cine-notes">{currentSlide?.notes?.trim() || (currentSlide ? "No notes for this slide." : "Notes show on slides.")}</p>
        {nextScene && <div className="cine-next">Next: <b>{nextScene.kind === "slide" ? nextScene.slide.title || "Untitled slide" : nextScene.kind === "chapter" ? `Chapter · ${nextScene.chapter.title}` : nextScene.kind === "outro" ? "Closing" : "Opening"}</b></div>}
      </div>}

      <div className="cine-ui cine-ui--bottom">
        <div className="cine-controls">
          <button type="button" className="cine-icon" aria-label="Previous" title="Previous (←)" onClick={() => { go(index - 1); poke(); }} disabled={index === 0}><ChevronLeft size={22} /></button>
          <button type="button" className="cine-icon cine-icon--play" aria-label={playing ? "Pause" : "Play"} title="Play / pause (Space)" onClick={() => { toggle(); poke(); }}>
            {playing ? <Pause size={22} /> : <Play size={22} />}
          </button>
          <button type="button" className="cine-icon" aria-label="Next" title="Next (→)" onClick={() => { go(index + 1); poke(); }} disabled={index === last}><ChevronRight size={22} /></button>
          <div className="cine-time">
            <span>{fmtClock(elapsed)} / {fmtClock(total)}</span>
            {slideNo > 0 && <span className="cine-time__slide">Slide {slideNo} of {slidesTotal}</span>}
          </div>
          <button type="button" className={`cine-icon ${panel === "chapters" ? "cine-icon--on" : ""}`} aria-label="Chapters" title="Chapters (C)" onClick={() => setPanel((p) => (p === "chapters" ? null : "chapters"))}><ListOrdered size={20} /></button>
          <button type="button" className={`cine-icon ${panel === "notes" ? "cine-icon--on" : ""}`} aria-label="Presenter notes" title="Presenter notes (N)" onClick={() => setPanel((p) => (p === "notes" ? null : "notes"))}><NotebookPen size={20} /></button>
          <button type="button" className="cine-icon" aria-label={isFs ? "Exit full screen" : "Full screen"} title="Full screen (F)" onClick={toggleFs}>{isFs ? <Shrink size={20} /> : <Expand size={20} />}</button>
        </div>
      </div>
    </div>
  );
}
