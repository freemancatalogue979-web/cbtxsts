import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";

// slides.ts has no runtime imports, so it compiles on its own.
const source = await readFile(new URL("../src/lib/slides.ts", import.meta.url), "utf8");
const { outputText } = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } });
const S = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`);
const read = (p) => readFile(new URL(p, import.meta.url), "utf8");
const [page, player, view, css, nav, theme, app, events] = await Promise.all([
  read("../src/pages/Slideshows.tsx"), read("../src/components/SlideshowPlayer.tsx"), read("../src/components/SlideView.tsx"),
  read("../src/index.css"), read("../src/lib/nav.ts"), read("../src/lib/theme.ts"), read("../src/App.tsx"), read("../src/pages/Events.tsx"),
]);
const backend = await read("../../backend/app/routers/slideshows.py");

test("eight themes, matching the backend list", () => {
  assert.equal(S.THEME_LIST.length, 8);
  for (const t of S.THEME_LIST) assert.match(backend, new RegExp(`"${t.id}"`));
  assert.equal(S.themeOf("nope").id, "cinema");
});

test("normalize makes saved data safe and complete", () => {
  const d = S.normalizeDeck({ chapters: [{ title: "A", slides: [
    { layout: "weird", title: "x", image: "javascript:alert(1)", duration: 9999 },
    { layout: "image", image: "/api/files/abc.png", motion: "zoom-in", duration: 1 },
    null,
  ] }, "junk"], settings: { duration: 0, autoplay: false } });
  assert.equal(d.chapters.length, 1);
  const [a, b] = d.chapters[0].slides;
  assert.equal(d.chapters[0].slides.length, 2);
  assert.equal(a.layout, "title");
  assert.equal(a.image, "");
  assert.equal(a.duration, S.DURATION.max);
  assert.equal(b.image, "/api/files/abc.png");
  assert.equal(b.duration, S.DURATION.min);
  assert.equal(d.settings.duration, S.DURATION.min);
  assert.equal(d.settings.autoplay, false);
  assert.equal(d.settings.intro, true);
  assert.equal(S.safeImage("/api/files/../secret"), "");
  assert.equal(S.safeImage("data:image/png;base64,AAA"), "");
  assert.equal(S.safeImage("https://x.test/a.jpg"), "https://x.test/a.jpg");
});

test("timeline: opening, chapter cards only with 2+ chapters, slides, closing", () => {
  const deck = S.normalizeDeck({ settings: { duration: 5 }, chapters: [
    { title: "One", slides: [{ title: "a" }, { title: "b", duration: 10 }] },
    { title: "Empty", slides: [] },
    { title: "Two", slides: [{ title: "c" }] },
  ] });
  const t = S.buildTimeline(deck);
  assert.deepEqual(t.map((e) => e.kind), ["intro", "chapter", "slide", "slide", "chapter", "slide", "outro"]);
  assert.equal(S.timelineMs(t), S.INTRO_MS + 2 * S.CHAPTER_MS + 20000 + S.OUTRO_MS);
  assert.equal(S.indexOf(t, 2), 4);
  assert.equal(S.indexOf(t, 0, 1), 3);
  assert.equal(S.deckSeconds(deck), 20);
  assert.equal(S.slideCount(deck), 3);
  const single = S.buildTimeline(S.normalizeDeck({ settings: { intro: false, outro: false }, chapters: [{ title: "Solo", slides: [{}] }] }));
  assert.deepEqual(single.map((e) => e.kind), ["slide"]);
});

test("schedule labels and countdowns", () => {
  const now = new Date(2026, 9, 7, 18, 0);
  assert.equal(S.scheduleInfo(null, "").state, "none");
  assert.deepEqual([S.scheduleInfo("2026-10-07", "18:30", now).state, S.scheduleInfo("2026-10-07", "18:30", now).label], ["soon", "Today · 18:30"]);
  assert.equal(S.scheduleInfo("2026-10-07", "21:00", now).state, "today");
  assert.equal(S.scheduleInfo("2026-10-07", "17:00", now).state, "live");
  assert.equal(S.scheduleInfo("2026-10-08", "", now).label, "Tomorrow");
  assert.equal(S.scheduleInfo("2026-10-01", "10:00", now).state, "past");
  assert.equal(S.countdown(new Date(2026, 9, 7, 20, 5), now), "in 2 h 5 min");
  assert.equal(S.fmtRuntime(125), "2 min 5 s");
  assert.deepEqual(S.statLines("62% | Win rate\n4.1"), [{ value: "62%", label: "Win rate" }, { value: "4.1", label: "" }]);
});

test("nav, route and calendar are wired", () => {
  assert.match(nav, /id: "slides", label: "Slideshows", short: "Slides"/);
  assert.match(theme, /slides: \{ accent: "amber"/);
  assert.match(app, /case "slides":/);
  assert.match(events, /navigate\("slides", ev\.slideshow_id!\)/);
});

test("the player is full screen, controllable and cinematic", () => {
  assert.match(player, /requestFullscreen/);
  for (const key of ["ArrowRight", "ArrowLeft", "Escape", '" "', '"f"']) assert.ok(player.includes(key), key);
  assert.match(player, /wakeLock/);
  assert.match(player, /calmMotion/);
  assert.match(player, /Presenter notes/);
  for (const k of ["zoom-in", "pan-left"]) assert.match(css, new RegExp(`cine-motion--${k}`));
  for (const tr of S.TRANSITIONS) assert.match(css, new RegExp(`\\.cine-in--${tr.id} `));
  assert.match(css, /\.cine--letterbox \.cine-bar/);
  assert.match(css, /\.cine-grain/);
  assert.match(css, /prefers-reduced-motion: reduce\) \{\n  \.cine-bg/);
  assert.match(page, /api\.upload<\{ url: string \}>\("\/files", form\)/);
  assert.match(view, /safeImage\(s\.image\)/);
});

test("no shouting: nothing forced to capitals", () => {
  for (const src of [page, player, view]) assert.doesNotMatch(src, /text-transform|toUpperCase/);
  const slideCss = css.slice(css.indexOf("Slideshows: cinematic player"));
  assert.doesNotMatch(slideCss, /text-transform/);
});

 test("player is mounted outside app stacking and layout containers", () => {
  assert.match(page, /createPortal\(<SlideshowPlayer[\s\S]*?document\.body\)/);
  assert.match(css, /\.cine \{\s*position: fixed; inset: 0; z-index: 9999/);
});

test("long lessons are not truncated and can scroll on small screens", () => {
  const lines = Array.from({ length: 12 }, (_, i) => `Point ${i}`);
  assert.equal(S.bodyLines(lines.join("\n")).length, 12);
  assert.equal(S.statLines(lines.join("\n")).length, 12);
  assert.match(css, /\.cine-center, \.cine-block, \.cine-lower, \.cine-split__text \{[\s\S]*?overflow-y: auto/);
  assert.match(css, /\.slides-preview \.cine-frame \{ aspect-ratio: 4 \/ 3/);
  assert.match(player, /Math\.abs\(dy\) > 15/);
});

test("hero art is available on every slide layout", () => {
  assert.match(view, /slideshowSplash\(s\.hero, s\.heroSkin\), heroArt\(s\.hero\), heroOfficial\(s\.hero, "smallmap"\)/);
  for (const layout of ["bullets", "quote", "stat"]) {
    const part = view.split(`case "${layout}":`)[1].split(/\n    (?:case |default:)/)[0];
    assert.match(part, /image \? \[image\] : heroSrcs/);
  }
});

test("splash choices are catalogued, pinned, encoded and saved with slides", async () => {
  const catalog = JSON.parse(await read("../src/lib/splash-catalog.json"));
  const code = (await read("../src/lib/slideshowSplash.ts")).replace('import catalog from "./splash-catalog.json";', `const catalog = ${JSON.stringify(catalog)};`);
  const compiled = ts.transpileModule(code, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } }).outputText;
  const splash = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString("base64")}`);
  assert.ok(splash.splashOptions("Layla").includes("Blue Spectre.png"));
  assert.ok(splash.splashOptions("Chang'e").length);
  assert.ok(splash.splashOptions("Popol & Kupa").length);
  const url = splash.slideshowSplash("Layla", "Blue Spectre.png");
  assert.match(url, /Sparkies01\/Splash\/[a-f0-9]{40}\/Layla\/Blue%20Spectre\.png$/);
  assert.equal(splash.slideshowSplash("../../bad"), "");
  assert.notEqual(splash.slideshowSplash("Layla", "../bad"), url);
  const deck = S.normalizeDeck({ chapters: [{ slides: [{ hero: "Layla", heroSkin: "Blue Spectre.png" }] }] });
  assert.equal(deck.chapters[0].slides[0].heroSkin, "Blue Spectre.png");
  assert.match(page, /splashOptions\(slide.hero\)/);
});
