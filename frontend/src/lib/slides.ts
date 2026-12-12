/**
 * Slideshows: types, cinematic themes, defaults and the playback timeline.
 * Pure functions only (no DOM), so the player and the editor share one tested model.
 */

export type SlideLayout = "title" | "image" | "split" | "bullets" | "quote" | "hero" | "stat";
export type SlideMotion = "zoom-in" | "zoom-out" | "pan-left" | "pan-right" | "still";
export type SlideTransition = "fade" | "zoom" | "slide" | "blur" | "iris" | "dip";

export interface Slide {
  id: string;
  layout: SlideLayout;
  title: string;
  subtitle?: string;
  /** Bullets / stat lines / quote text, one item per line. */
  body?: string;
  image?: string;
  fit?: "cover" | "contain";
  motion?: SlideMotion;
  transition?: SlideTransition;
  /** Seconds on screen; empty = the deck default. */
  duration?: number | null;
  /** Presenter notes, only shown to whoever runs the show. */
  notes?: string;
  /** MLBB hero name for hero art. */
  hero?: string;
  /** File name from the slideshow splash collection. */
  heroSkin?: string;
  side?: "left" | "right";
}

export interface Chapter { id: string; title: string; subtitle?: string; card?: boolean; slides: Slide[] }

export interface DeckSettings {
  duration: number;
  autoplay: boolean;
  loop: boolean;
  letterbox: "auto" | "on" | "off";
  grain: boolean;
  intro: boolean;
  outro: boolean;
}

export interface Deck { chapters: Chapter[]; settings: DeckSettings }

export type SlideshowTheme = "cinema" | "clover" | "neon" | "royal" | "ember" | "frost" | "noir" | "dawn";
export type Visibility = "team" | "private";

export interface SlideshowSummary {
  kind?: "slideshow" | "strategy-edit";
  id: number; title: string; description: string; theme: SlideshowTheme;
  scheduled_date: string | null; scheduled_time: string; visibility: Visibility;
  author_id: number | null; author_name: string; can_edit: boolean;
  created_at: string | null; updated_at: string | null;
  chapter_count: number; slide_count: number; runtime: number; cover: string; cover_hero: string;
}
export interface Slideshow extends SlideshowSummary { data: Partial<Deck> }

export interface ThemeDef {
  id: SlideshowTheme; label: string; tagline: string;
  /** Background when a slide has no picture. */
  bg: string;
  accent: string; accent2: string; text: string; mute: string;
  letterbox: boolean; grain: number;
}

export const THEMES: Record<SlideshowTheme, ThemeDef> = {
  cinema: { id: "cinema", label: "Cinema", tagline: "Gold on black, widescreen bars", bg: "radial-gradient(120% 90% at 70% 10%, #2a1d0b 0%, #0b0806 55%, #000 100%)", accent: "#f5c46b", accent2: "#fb923c", text: "#fbf4e6", mute: "#cbbd9f", letterbox: true, grain: 0.09 },
  clover: { id: "clover", label: "9 Clover", tagline: "Team green and crimson", bg: "radial-gradient(110% 90% at 85% 0%, #0f3a2a 0%, #08121a 50%, #05070c 100%)", accent: "#34d399", accent2: "#fb7185", text: "#f2f4f8", mute: "#a7b4c4", letterbox: false, grain: 0.06 },
  neon: { id: "neon", label: "Neon", tagline: "Cyan and magenta glow", bg: "radial-gradient(90% 80% at 15% 10%, #3b0d4a 0%, transparent 60%), radial-gradient(90% 80% at 90% 90%, #062f3f 0%, transparent 60%), #05040d", accent: "#22d3ee", accent2: "#e879f9", text: "#f5f3ff", mute: "#b9b4dc", letterbox: false, grain: 0.07 },
  royal: { id: "royal", label: "Royal", tagline: "Deep violet with gold", bg: "radial-gradient(120% 90% at 80% 0%, #2e1065 0%, #12082b 55%, #07040f 100%)", accent: "#c4b5fd", accent2: "#fcd34d", text: "#faf5ff", mute: "#c3b8de", letterbox: true, grain: 0.06 },
  ember: { id: "ember", label: "Ember", tagline: "Fire orange and red", bg: "radial-gradient(110% 90% at 20% 100%, #451a03 0%, #1a0904 55%, #070302 100%)", accent: "#fb923c", accent2: "#f43f5e", text: "#fff7ed", mute: "#e0bfa4", letterbox: true, grain: 0.08 },
  frost: { id: "frost", label: "Frost", tagline: "Ice blue and silver", bg: "radial-gradient(110% 90% at 80% 0%, #0c3554 0%, #071526 55%, #03080f 100%)", accent: "#7dd3fc", accent2: "#e2e8f0", text: "#f0f9ff", mute: "#a9c2d6", letterbox: false, grain: 0.05 },
  noir: { id: "noir", label: "Noir", tagline: "Black and white film", bg: "radial-gradient(100% 80% at 50% 30%, #262626 0%, #0a0a0a 60%, #000 100%)", accent: "#f5f5f5", accent2: "#a3a3a3", text: "#fafafa", mute: "#b5b5b5", letterbox: true, grain: 0.14 },
  dawn: { id: "dawn", label: "Dawn", tagline: "Soft pink and peach", bg: "radial-gradient(110% 90% at 85% 0%, #4a1d33 0%, #1c0d1a 55%, #0a0509 100%)", accent: "#f9a8d4", accent2: "#fdba74", text: "#fff1f2", mute: "#dcb9c4", letterbox: false, grain: 0.06 },
};
export const THEME_LIST = Object.values(THEMES);
export const themeOf = (id: string | undefined | null): ThemeDef => THEMES[(id ?? "") as SlideshowTheme] ?? THEMES.cinema;

export const LAYOUTS: { id: SlideLayout; label: string; hint: string }[] = [
  { id: "title", label: "Title", hint: "Big headline with a subtitle" },
  { id: "image", label: "Picture", hint: "Full-screen picture with a caption" },
  { id: "split", label: "Split", hint: "Picture on one side, text on the other" },
  { id: "bullets", label: "Points", hint: "Key points that appear one by one" },
  { id: "quote", label: "Quote", hint: "A big quote or call" },
  { id: "hero", label: "Hero", hint: "MLBB hero art with notes" },
  { id: "stat", label: "Numbers", hint: "Big numbers: write 62% | Win rate per line" },
];
export const MOTIONS: { id: SlideMotion; label: string }[] = [
  { id: "zoom-in", label: "Slow push in" }, { id: "zoom-out", label: "Pull back" },
  { id: "pan-left", label: "Drift left" }, { id: "pan-right", label: "Drift right" }, { id: "still", label: "Still" },
];
export const TRANSITIONS: { id: SlideTransition; label: string }[] = [
  { id: "fade", label: "Crossfade" }, { id: "zoom", label: "Zoom through" }, { id: "slide", label: "Glide" },
  { id: "blur", label: "Dream blur" }, { id: "iris", label: "Iris" }, { id: "dip", label: "Dip to black" },
];

export const DEFAULT_SETTINGS: DeckSettings = { duration: 8, autoplay: true, loop: false, letterbox: "auto", grain: true, intro: true, outro: true };
export const DURATION = { min: 2, max: 120 };
export const INTRO_MS = 5200;
export const CHAPTER_MS = 4200;
export const OUTRO_MS = 7000;

export const uid = () => globalThis.crypto?.randomUUID?.().replace(/-/g, "").slice(0, 12) ?? Math.random().toString(36).slice(2, 14);
const LAYOUT_IDS = new Set(LAYOUTS.map((l) => l.id));
const MOTION_IDS = new Set(MOTIONS.map((m) => m.id));
const TRANSITION_IDS = new Set(TRANSITIONS.map((t) => t.id));
const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");

/** Pictures come from our uploads, the wallpaper gallery, bundled art or https. Never javascript:/data:. */
export function safeImage(url: unknown): string {
  if (typeof url !== "string") return "";
  const u = url.trim();
  if (/^\/(api\/files|api\/wallpapers|api\/heroes\/art|heroes|map|map-chips)\/[\w./-]+$/.test(u) && !u.includes("..")) return u;
  return /^https:\/\/[^\s"'<>]+$/i.test(u) ? u : "";
}

export function newSlide(layout: SlideLayout = "title", patch: Partial<Slide> = {}): Slide {
  const motion: SlideMotion = layout === "image" || layout === "hero" ? "zoom-in" : "still";
  return { id: uid(), layout, title: "", subtitle: "", body: "", motion, transition: "fade", duration: null, ...patch };
}
export function newChapter(title = "New chapter"): Chapter {
  return { id: uid(), title, subtitle: "", card: true, slides: [newSlide("title", { title })] };
}
export function starterDeck(title: string): Deck {
  return {
    settings: { ...DEFAULT_SETTINGS },
    chapters: [{ id: uid(), title: "Introduction", subtitle: "", card: true, slides: [
      newSlide("title", { title: title || "Untitled", subtitle: "What we'll cover today" }),
      newSlide("bullets", { title: "Today's plan", body: "Why it matters\nHow we do it\nWhat to practise", transition: "slide" }),
    ] }],
  };
}

function cleanSlide(raw: unknown): Slide | null {
  if (!raw || typeof raw !== "object") return null;
  const s = raw as Record<string, unknown>;
  const duration = typeof s.duration === "number" && Number.isFinite(s.duration) ? Math.min(DURATION.max, Math.max(DURATION.min, Math.round(s.duration))) : null;
  return {
    id: str(s.id, 40) || uid(),
    layout: LAYOUT_IDS.has(s.layout as SlideLayout) ? (s.layout as SlideLayout) : "title",
    title: str(s.title, 200), subtitle: str(s.subtitle, 300), body: str(s.body, 3000),
    image: safeImage(s.image), fit: s.fit === "contain" ? "contain" : "cover",
    motion: MOTION_IDS.has(s.motion as SlideMotion) ? (s.motion as SlideMotion) : "still",
    transition: TRANSITION_IDS.has(s.transition as SlideTransition) ? (s.transition as SlideTransition) : "fade",
    duration, notes: str(s.notes, 3000), hero: str(s.hero, 60), heroSkin: str(s.heroSkin, 200), side: s.side === "right" ? "right" : "left",
  };
}

/** Make saved data safe and complete (old decks, hand edits, missing keys). */
export function normalizeDeck(raw: unknown): Deck {
  const d = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const s = d.settings && typeof d.settings === "object" ? (d.settings as Record<string, unknown>) : {};
  const settings: DeckSettings = {
    duration: typeof s.duration === "number" && Number.isFinite(s.duration) ? Math.min(DURATION.max, Math.max(DURATION.min, Math.round(s.duration))) : DEFAULT_SETTINGS.duration,
    autoplay: s.autoplay !== false, loop: s.loop === true,
    letterbox: s.letterbox === "on" || s.letterbox === "off" ? s.letterbox : "auto",
    grain: s.grain !== false, intro: s.intro !== false, outro: s.outro !== false,
  };
  const chapters = (Array.isArray(d.chapters) ? d.chapters : []).filter((c): c is Record<string, unknown> => !!c && typeof c === "object").map((c) => ({
    id: str(c.id, 40) || uid(), title: str(c.title, 160), subtitle: str(c.subtitle, 300), card: c.card !== false,
    slides: (Array.isArray(c.slides) ? c.slides : []).map(cleanSlide).filter((x): x is Slide => !!x),
  }));
  return { chapters, settings };
}

export type TimelineEntry =
  | { kind: "intro"; ms: number }
  | { kind: "chapter"; ms: number; chapter: number }
  | { kind: "slide"; ms: number; chapter: number; slide: number }
  | { kind: "outro"; ms: number };

export const slideMs = (slide: Slide, settings: DeckSettings) => 1000 * (slide.duration ?? settings.duration);

/** Everything the player shows, in order: opening titles, chapter cards, slides, closing card. */
export function buildTimeline(deck: Deck): TimelineEntry[] {
  const out: TimelineEntry[] = [];
  if (deck.settings.intro) out.push({ kind: "intro", ms: INTRO_MS });
  const showCards = deck.chapters.filter((c) => c.slides.length).length > 1;
  deck.chapters.forEach((c, ci) => {
    if (!c.slides.length) return;
    if (showCards && c.card !== false) out.push({ kind: "chapter", ms: CHAPTER_MS, chapter: ci });
    c.slides.forEach((s, si) => out.push({ kind: "slide", ms: slideMs(s, deck.settings), chapter: ci, slide: si }));
  });
  if (deck.settings.outro) out.push({ kind: "outro", ms: OUTRO_MS });
  return out;
}

export const timelineMs = (t: TimelineEntry[]) => t.reduce((sum, e) => sum + e.ms, 0);
export const startOf = (t: TimelineEntry[], index: number) => t.slice(0, index).reduce((sum, e) => sum + e.ms, 0);

/** Timeline position of a chapter (its card, else its first slide) or of a given slide. */
export function indexOf(t: TimelineEntry[], chapter: number, slide?: number): number {
  const i = t.findIndex((e) => slide === undefined
    ? (e.kind === "chapter" || e.kind === "slide") && e.chapter === chapter
    : e.kind === "slide" && e.chapter === chapter && e.slide === slide);
  return Math.max(0, i);
}

export const slideCount = (deck: Deck) => deck.chapters.reduce((n, c) => n + c.slides.length, 0);
export const deckSeconds = (deck: Deck) => Math.round(deck.chapters.reduce((n, c) => n + c.slides.reduce((m, s) => m + slideMs(s, deck.settings), 0), 0) / 1000);

export function fmtRuntime(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60), r = s % 60;
  return r ? `${m} min ${r} s` : `${m} min`;
}
export function fmtClock(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export type ScheduleState = "none" | "past" | "live" | "today" | "soon" | "upcoming";

/** When a slideshow is on, in words: "Today · 19:30", "Tomorrow", "Sat 24 Oct · 18:00". */
export function scheduleInfo(date: string | null | undefined, time: string | undefined, now: Date = new Date()): { state: ScheduleState; label: string; at: Date | null } {
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return { state: "none", label: "Not scheduled", at: null };
  const [y, mo, d] = date.split("-").map(Number);
  const hasTime = !!time && /^\d{2}:\d{2}$/.test(time);
  const [h, mi] = hasTime ? time!.split(":").map(Number) : [0, 0];
  const at = new Date(y, mo - 1, d, h, mi);
  const dayStart = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((dayStart(at) - dayStart(now)) / 86_400_000);
  const day = days === 0 ? "Today" : days === 1 ? "Tomorrow" : days === -1 ? "Yesterday"
    : at.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", ...(at.getFullYear() !== now.getFullYear() ? { year: "numeric" } : {}) });
  const label = hasTime ? `${day} · ${time}` : day;
  const diff = at.getTime() - now.getTime();
  let state: ScheduleState;
  if (days < 0) state = "past";
  else if (hasTime && diff <= 0 && diff > -3 * 3_600_000) state = "live";
  else if (hasTime && diff <= 0) state = "past";
  else if (days === 0) state = hasTime && diff <= 3_600_000 ? "soon" : "today";
  else state = "upcoming";
  return { state, label, at };
}

/** "in 2 h 5 min" / "in 3 days" for countdowns. */
export function countdown(at: Date, now: Date = new Date()): string {
  const ms = at.getTime() - now.getTime();
  if (ms <= 0) return "now";
  const min = Math.ceil(ms / 60_000);
  if (min < 60) return `in ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `in ${h} h${min % 60 ? ` ${min % 60} min` : ""}`;
  const days = Math.round(h / 24);
  return `in ${days} ${days === 1 ? "day" : "days"}`;
}

/** Stat slide lines: "62% | Win rate" → value + label. */
export function statLines(body: string | undefined): { value: string; label: string }[] {
  return (body ?? "").split("\n").map((line) => line.trim()).filter(Boolean).map((line) => {
    const [value, ...rest] = line.split("|");
    return { value: value.trim(), label: rest.join("|").trim() };
  });
}
export const bodyLines = (body: string | undefined, max = Infinity) => (body ?? "").split("\n").map((l) => l.trim()).filter(Boolean).slice(0, max);

export function letterboxOn(deck: Deck, theme: ThemeDef): boolean {
  return deck.settings.letterbox === "on" || (deck.settings.letterbox === "auto" && theme.letterbox);
}
