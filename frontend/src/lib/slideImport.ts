import { DURATION, MOTIONS, TRANSITIONS, newSlide, safeImage, uid, type Chapter, type DeckSettings, type Slide, type SlideLayout } from "./slides";

export const SLIDE_IMPORT_TEMPLATE = `# 9 Clover slideshow text template
# Save as UTF-8 .txt. Lines starting with # are comments.
# Put settings before chapters. Remove any optional lines you don't need.
[settings]
duration: 8
autoplay: yes
loop: no
letterbox: auto
grain: yes
intro: yes
outro: yes

[chapter: Chapter one]
subtitle: The foundations
card: yes

[slide: title]
title: Welcome to the lesson
subtitle: What we will learn
seconds: 10
transition: fade
motion: still

[slide: bullets]
title: Our plan
body:
| Learn the basics
| Practise together
| Review the result
notes: Ask the team for examples.

[chapter: Chapter two]
[slide: quote]
body: Great teamwork starts with communication.
subtitle: Team lesson

[slide: hero]
title: Meet Layla
hero: Layla
# Optional exact splash filename from the hero splash menu:
# skin: Blue Spectre.png
body:
| Stay in a safe position
| Watch the map
seconds: 12
transition: zoom
motion: zoom-in

# Layouts: title, image, split, bullets, quote, hero, stat
# Slide fields: title, subtitle, body, notes, image, hero, skin,
# seconds, transition, motion, fit, side
# image: https://example.com/picture.jpg (or an existing /api/files/ path)
# fit: cover or contain; side: left or right
# motion: still, zoom-in, zoom-out, pan-left, pan-right
# transition: fade, zoom, slide, blur, iris, dip
# For numbers, use a stat slide and body lines like: 62% | Win rate
# Use | at the start of a line to continue body or notes on a new line.
`;

export interface ImportResult { chapters: Chapter[]; settings: Partial<DeckSettings>; errors: string[] }
const layouts = new Set<SlideLayout>(["title", "image", "split", "bullets", "quote", "hero", "stat"]);
const bool = (v: string): boolean | undefined => /^(yes|true|on)$/i.test(v) ? true : /^(no|false|off)$/i.test(v) ? false : undefined;

/** Strict, line-numbered parser: reject mistakes rather than silently losing lesson content. */
export function parseSlideImport(text: string): ImportResult {
  const result: ImportResult = { chapters: [], settings: {}, errors: [] };
  let section: "settings" | "chapter" | "slide" | null = null;
  let chapter: Chapter | undefined;
  let slide: Slide | undefined;
  let multiline: "body" | "notes" | null = null;
  const error = (line: number, message: string) => result.errors.push(`Line ${line}: ${message}`);
  const lines = text.replace(/^\uFEFF/, "").split(/\r\n|\n|\r/);
  for (let i = 0; i < lines.length; i++) {
    const n = i + 1, line = lines[i].trim();
    if (!line || line.startsWith("#")) continue;
    if (line.startsWith("|")) {
      if (!slide || !multiline) { error(n, "A | line must follow body or notes on a slide."); continue; }
      const value = line.slice(1).replace(/^ /, "");
      slide[multiline] = slide[multiline] ? `${slide[multiline]}\n${value}` : value;
      continue;
    }
    multiline = null;
    const heading = line.match(/^\[(settings|chapter|slide)(?:\s*:\s*(.*?))?\]$/i);
    if (heading) {
      const kind = heading[1].toLowerCase(), value = (heading[2] ?? "").trim();
      if (kind === "settings") {
        if (value || result.chapters.length || section === "settings") error(n, "[settings] must appear once, before chapters, without a value.");
        section = "settings"; continue;
      }
      if (kind === "chapter") {
        if (!value || value.length > 160) { error(n, "Chapter needs a title of 1–160 characters."); section = null; chapter = undefined; continue; }
        chapter = { id: uid(), title: value, subtitle: "", card: true, slides: [] }; result.chapters.push(chapter); section = "chapter"; slide = undefined; continue;
      }
      if (!chapter) { error(n, "Add a [chapter: Name] before a slide."); section = null; continue; }
      const layout = value.toLowerCase() as SlideLayout;
      if (!layouts.has(layout)) { error(n, "Slide layout must be title, image, split, bullets, quote, hero or stat."); section = null; continue; }
      slide = newSlide(layout); chapter.slides.push(slide); section = "slide"; continue;
    }
    const field = line.match(/^([a-z]+)\s*:\s*(.*)$/i);
    if (!field || !section) { error(n, "Expected a section heading or a field: value."); continue; }
    const key = field[1].toLowerCase(), value = field[2];
    if (section === "settings") {
      if (key === "duration") {
        const v = Number(value); if (!/^\d+$/.test(value) || v < DURATION.min || v > DURATION.max) error(n, "Duration must be 2–120 seconds."); else result.settings.duration = v;
      } else if (key === "letterbox") {
        if (!["auto", "on", "off"].includes(value.toLowerCase())) error(n, "Letterbox must be auto, on or off."); else result.settings.letterbox = value.toLowerCase() as DeckSettings["letterbox"];
      } else if (["autoplay", "loop", "grain", "intro", "outro"].includes(key)) {
        const v = bool(value); if (v === undefined) error(n, `${key} must be yes or no.`); else result.settings[key as "autoplay" | "loop" | "grain" | "intro" | "outro"] = v;
      } else error(n, `Unknown show setting: ${key}.`);
      continue;
    }
    if (section === "chapter" && chapter) {
      if (key === "subtitle") { if (value.length > 300) error(n, "Chapter subtitle is longer than 300 characters."); else chapter.subtitle = value; }
      else if (key === "card") { const v = bool(value); if (v === undefined) error(n, "Card must be yes or no."); else chapter.card = v; }
      else error(n, `Unknown chapter field: ${key}.`);
      continue;
    }
    if (!slide) { error(n, "Add a slide first."); continue; }
    if (["title", "subtitle", "body", "notes", "hero", "skin"].includes(key)) {
      const target = key === "skin" ? "heroSkin" : key as "title" | "subtitle" | "body" | "notes" | "hero";
      const max = key === "title" ? 200 : key === "subtitle" ? 300 : key === "hero" ? 60 : key === "skin" ? 200 : 3000;
      if (value.length > max) error(n, `${key} is longer than ${max} characters.`); else slide[target] = value;
      if (key === "body" || key === "notes") multiline = key;
    } else if (key === "image") {
      if (value && !safeImage(value)) error(n, "Image must be a safe https link or supported local image path."); else slide.image = value;
    } else if (key === "seconds") {
      const v = Number(value); if (!/^\d+$/.test(value) || v < 2 || v > 120) error(n, "Seconds must be a whole number from 2 to 120."); else slide.duration = v;
    } else if (key === "motion") {
      const v = MOTIONS.find((m) => m.id === value.toLowerCase()); if (!v) error(n, "Unknown camera motion."); else slide.motion = v.id;
    } else if (key === "transition") {
      const v = TRANSITIONS.find((t) => t.id === value.toLowerCase()); if (!v) error(n, "Unknown transition."); else slide.transition = v.id;
    } else if (key === "fit" || key === "side") {
      const v = value.toLowerCase();
      if (key === "fit" && (v === "cover" || v === "contain")) slide.fit = v;
      else if (key === "side" && (v === "left" || v === "right")) slide.side = v;
      else error(n, `Invalid ${key}.`);
    } else error(n, `Unknown slide field: ${key}.`);
  }
  if (!result.chapters.length) result.errors.push("Add at least one [chapter: Name].");
  if (!result.chapters.some((c) => c.slides.length)) result.errors.push("Add at least one slide.");
  if (result.chapters.length > 40 || result.chapters.reduce((n, c) => n + c.slides.length, 0) > 400) result.errors.push("A slideshow can have at most 40 chapters and 400 slides.");
  for (const c of result.chapters) for (const s of c.slides) {
    if ((s.body?.length ?? 0) > 3000 || (s.notes?.length ?? 0) > 3000) result.errors.push(`A body or notes field in “${c.title}” exceeds 3000 characters.`);
  }
  return result;
}
