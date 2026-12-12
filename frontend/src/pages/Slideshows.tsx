import {
  ArrowDown, ArrowLeft, ArrowUp, CalendarClock, Check, Clapperboard, Copy, Eye, Film, ImagePlus, Loader2, Lock,
  MonitorPlay, Play, Plus, RotateCcw, Settings2, Sparkles, Trash2, Users, X, Upload, Download,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { api } from "../lib/api";
import type { Hero, User } from "../lib/types";
import { navigate } from "../lib/util";
import {
  DURATION, LAYOUTS, MOTIONS, THEME_LIST, TRANSITIONS, countdown, deckSeconds, fmtRuntime, newChapter, newSlide,
  normalizeDeck, safeImage, scheduleInfo, slideCount, starterDeck, themeOf,
  type Chapter, type Deck, type Slide, type SlideLayout, type Slideshow, type SlideshowSummary, type SlideshowTheme, type Visibility,
} from "../lib/slides";
import { Empty, ErrorNote, Field, Modal, PageTitle, Spinner } from "../components/ui";
import { HeroPickerModal } from "../components/HeroPicker";
import { splashOptions } from "../lib/slideshowSplash";
import { parseSlideImport, SLIDE_IMPORT_TEMPLATE } from "../lib/slideImport";
import { SlideFrame, SlideView } from "../components/SlideView";
import { SlideshowPlayer, enterFullscreen } from "../components/SlideshowPlayer";

type Playing = { show: Slideshow; start?: { chapter: number; slide?: number } | null };

const STATE_TONE: Record<string, string> = {
  live: "text-leaf border-leaf/50 bg-leaf/10", soon: "text-amber border-amber/50 bg-amber/10",
  today: "text-amber border-amber/40 bg-amber/10", upcoming: "text-sky border-sky/40 bg-sky/10",
  past: "text-faint border-edge-2", none: "text-faint border-edge-2",
};

function ScheduleChip({ date, time }: { date: string | null; time: string }) {
  const info = scheduleInfo(date, time);
  if (info.state === "none") return null;
  const extra = info.state === "live" ? "On now" : (info.state === "soon" || info.state === "today" || info.state === "upcoming") && info.at && time ? countdown(info.at) : "";
  return <span className={`chip !text-[10px] inline-flex items-center gap-1 max-w-full ${STATE_TONE[info.state]}`}>
    <CalendarClock size={11} className="shrink-0" /><span className="truncate">{info.label}{extra ? ` · ${extra}` : ""}</span>
  </span>;
}

/** Cover: the first slide, frozen, in the show's own theme. */
function Cover({ show }: { show: SlideshowSummary }) {
  const theme = themeOf(show.theme);
  const slide: Slide = newSlide(show.cover ? "image" : show.cover_hero ? "hero" : "title", {
    id: "cover", title: show.title, subtitle: show.description, image: show.cover, hero: show.cover_hero, motion: "still",
  });
  return <SlideFrame label={`Cover of ${show.title}`}><SlideView scene={{ kind: "slide", slide }} theme={theme} still /></SlideFrame>;
}

export function SlideshowsPage({ me, parts }: { me: User; parts: string[] }) {
  const id = Number(parts[0]);
  const [playing, setPlaying] = useState<Playing | null>(null);
  const play = useCallback((show: Slideshow, start?: Playing["start"]) => setPlaying({ show, start }), []);
  return <>
    {Number.isFinite(id) && id > 0 ? <Editor key={id} id={id} me={me} onPlay={play} /> : <Library onPlay={play} />}
    {playing && createPortal(<SlideshowPlayer show={playing.show} start={playing.start} onExit={() => setPlaying(null)} />, document.body)}
  </>;
}

function Library({ onPlay }: { onPlay: (s: Slideshow) => void }) {
  const [items, setItems] = useState<SlideshowSummary[] | null>(null);
  const [err, setErr] = useState<unknown>(null);
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState<number | null>(null);
  const [filter, setFilter] = useState<"all" | "upcoming" | "mine">("all");

  const load = useCallback(() => api.get<SlideshowSummary[]>("/slideshows").then((items) => setItems(items.filter((item) => item.kind !== "strategy-edit"))).catch(setErr), []);
  useEffect(() => { load(); }, [load]);

  async function run(s: SlideshowSummary) {
    enterFullscreen(); // must happen inside the click
    setBusy(s.id);
    try { onPlay(await api.get<Slideshow>(`/slideshows/${s.id}`)); }
    catch (e) { setErr(e); if (document.fullscreenElement) document.exitFullscreen().catch(() => undefined); }
    finally { setBusy(null); }
  }
  async function duplicate(s: SlideshowSummary) {
    try { const copy = await api.post<Slideshow>(`/slideshows/${s.id}/duplicate`); navigate("slides", copy.id); } catch (e) { setErr(e); }
  }
  async function remove(s: SlideshowSummary) {
    if (!confirm(`Move "${s.title}" to the trash?`)) return;
    try { await api.del(`/slideshows/${s.id}`); load(); } catch (e) { setErr(e); }
  }

  const shown = useMemo(() => {
    const list = items ?? [];
    if (filter === "mine") return list.filter((s) => s.can_edit);
    if (filter === "upcoming") return list.filter((s) => ["live", "soon", "today", "upcoming"].includes(scheduleInfo(s.scheduled_date, s.scheduled_time).state))
      .sort((a, b) => `${a.scheduled_date}${a.scheduled_time}`.localeCompare(`${b.scheduled_date}${b.scheduled_time}`));
    return list;
  }, [items, filter]);
  const next = useMemo(() => (items ?? []).map((s) => ({ s, info: scheduleInfo(s.scheduled_date, s.scheduled_time) }))
    .filter((x) => ["live", "soon", "today", "upcoming"].includes(x.info.state))
    .sort((a, b) => (a.info.at?.getTime() ?? 0) - (b.info.at?.getTime() ?? 0))[0], [items]);

  return (
    <div className="space-y-6 min-w-0">
      <PageTitle title="Slideshows" sub="Teach with cinematic, full-screen lessons: chapters, pictures, themes and a schedule."
        right={<button className="btn-primary" onClick={() => setCreating(true)}><Plus size={15} /> New slideshow</button>} />
      <ErrorNote error={err} />

      {next && <button type="button" onClick={() => run(next.s)} className="slides-next card w-full text-left p-4 sm:p-5 flex items-center gap-4 min-w-0">
        <span className="slides-next__icon"><Clapperboard size={22} /></span>
        <span className="min-w-0 flex-1">
          <span className="block text-[11px] text-amber font-bold">{next.info.state === "live" ? "On now" : "Next lesson"}</span>
          <span className="block text-base sm:text-lg font-extrabold truncate">{next.s.title}</span>
          <span className="block text-[12px] text-mute truncate">{next.info.label}{next.info.at && next.info.state !== "live" && next.s.scheduled_time ? ` · ${countdown(next.info.at)}` : ""} · {fmtRuntime(next.s.runtime)}</span>
        </span>
        <span className="btn-primary shrink-0 !hidden sm:!inline-flex"><Play size={15} /> Run</span>
      </button>}

      <div className="flex flex-wrap gap-1.5">
        {(["all", "upcoming", "mine"] as const).map((f) => <button key={f} type="button" onClick={() => setFilter(f)}
          className={`chip !text-[11px] !px-3 !py-1 ${filter === f ? "text-text border-amber/60 bg-amber/10" : "text-faint border-edge-2"}`}>
          {f === "all" ? "All" : f === "upcoming" ? "Scheduled" : "I can edit"}
        </button>)}
      </div>

      {!items && !err && <Spinner />}
      {items && !shown.length && <Empty title={items.length ? "Nothing here" : "No slideshows yet"} hint="Make one: add chapters, drop in pictures, pick a theme, then press Run." />}
      <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 xl:grid-cols-3">
        {shown.map((s) => (
          <article key={s.id} className="slides-card card overflow-hidden min-w-0 flex flex-col">
            <button type="button" className="slides-card__cover" onClick={() => run(s)} aria-label={`Run ${s.title}`}>
              <Cover show={s} />
              <span className="slides-card__play">{busy === s.id ? <Loader2 size={26} className="animate-spin" /> : <Play size={26} />}</span>
              <span className="slides-card__time">{fmtRuntime(s.runtime)}</span>
            </button>
            <div className="p-3.5 flex flex-col gap-2 flex-1 min-w-0">
              <div className="flex items-start gap-2 min-w-0">
                <h3 className="font-extrabold text-[15px] leading-snug flex-1 min-w-0 break-words">{s.title}</h3>
                {s.visibility === "private" && <Lock size={13} className="text-faint mt-1 shrink-0" aria-label="Private" />}
              </div>
              <div className="text-[11.5px] text-faint flex flex-wrap gap-x-2.5 gap-y-0.5">
                <span>{s.chapter_count} {s.chapter_count === 1 ? "chapter" : "chapters"}</span>
                <span>{s.slide_count} {s.slide_count === 1 ? "slide" : "slides"}</span>
                <span>{themeOf(s.theme).label}</span>
                {s.author_name && <span className="truncate">by {s.author_name}</span>}
              </div>
              <div className="min-w-0"><ScheduleChip date={s.scheduled_date} time={s.scheduled_time} /></div>
              <div className="mt-auto pt-1 flex flex-wrap items-center gap-1.5">
                <button type="button" className="btn-primary !py-1.5 !px-3 !text-[12px]" onClick={() => run(s)}><MonitorPlay size={14} /> Run slideshow</button>
                <button type="button" className="btn-ghost !py-1.5 !px-2.5 !text-[12px]" onClick={() => navigate("slides", s.id)}>{s.can_edit ? "Edit" : <><Eye size={13} /> View</>}</button>
                <span className="flex-1" />
                <button type="button" className="text-faint hover:text-text p-1.5" title="Make my own copy" aria-label="Duplicate" onClick={() => duplicate(s)}><Copy size={15} /></button>
                {s.can_edit && <button type="button" className="text-faint hover:text-danger p-1.5" title="Move to trash" aria-label="Delete" onClick={() => remove(s)}><Trash2 size={15} /></button>}
              </div>
            </div>
          </article>
        ))}
      </div>
      {creating && <CreateDialog onClose={() => setCreating(false)} />}
    </div>
  );
}

function ThemePicker({ value, onChange }: { value: SlideshowTheme; onChange: (t: SlideshowTheme) => void }) {
  return <div className="grid grid-cols-2 sm:grid-cols-4 gap-2" role="radiogroup" aria-label="Theme">
    {THEME_LIST.map((t) => (
      <button key={t.id} type="button" role="radio" aria-checked={value === t.id} onClick={() => onChange(t.id)}
        className={`slides-theme ${value === t.id ? "slides-theme--on" : ""}`} style={{ background: t.bg }}>
        <span className="slides-theme__dots"><i style={{ background: t.accent }} /><i style={{ background: t.accent2 }} /></span>
        <span className="slides-theme__name" style={{ color: t.text }}>{t.label}</span>
        <span className="slides-theme__tag" style={{ color: t.mute }}>{t.tagline}</span>
        {value === t.id && <Check size={14} className="slides-theme__check" style={{ color: t.accent }} />}
      </button>
    ))}
  </div>;
}

function CreateDialog({ onClose }: { onClose: () => void }) {
  const [title, setTitle] = useState("");
  const [theme, setTheme] = useState<SlideshowTheme>("cinema");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [visibility, setVisibility] = useState<Visibility>("team");
  const [err, setErr] = useState<unknown>(null);
  const [saving, setSaving] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const show = await api.post<Slideshow>("/slideshows", {
        title: title.trim() || "Untitled slideshow", theme, visibility,
        scheduled_date: date || null, scheduled_time: time, data: starterDeck(title.trim()),
      });
      navigate("slides", show.id);
    } catch (e2) { setErr(e2); setSaving(false); }
  }
  return <Modal title="New slideshow" onClose={onClose} wide>
    <form onSubmit={submit} className="space-y-4">
      <Field label="Title"><input className="input" autoFocus maxLength={160} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Jungle pathing for beginners" /></Field>
      <Field label="Theme"><ThemePicker value={theme} onChange={setTheme} /></Field>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Field label="Date"><input type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        <Field label="Time"><input type="time" className="input" value={time} onChange={(e) => setTime(e.target.value)} /></Field>
        <Field label="Who sees it"><VisibilitySelect value={visibility} onChange={setVisibility} /></Field>
      </div>
      <ErrorNote error={err} />
      <div className="flex justify-end gap-2"><button type="button" className="btn-ghost" onClick={onClose}>Cancel</button>
        <button className="btn-primary" disabled={saving}>{saving ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />} Create and edit</button></div>
    </form>
  </Modal>;
}

function VisibilitySelect({ value, onChange }: { value: Visibility; onChange: (v: Visibility) => void }) {
  return <select className="input" value={value} onChange={(e) => onChange(e.target.value as Visibility)}>
    <option value="team">The whole team</option><option value="private">Only me</option>
  </select>;
}

type Sel = { chapter: number; slide: number | null };
type SaveState = "saved" | "dirty" | "saving" | "error";

function Editor({ id, me, onPlay }: { id: number; me: User; onPlay: (s: Slideshow, start?: Playing["start"]) => void }) {
  const [show, setShow] = useState<Slideshow | null>(null);
  const [deck, setDeck] = useState<Deck | null>(null);
  const [err, setErr] = useState<unknown>(null);
  const [sel, setSel] = useState<Sel>({ chapter: 0, slide: 0 });
  const [tab, setTab] = useState<"slide" | "show">("slide");
  const [save, setSave] = useState<SaveState>("saved");
  const [replay, setReplay] = useState(0);
  const [importing, setImporting] = useState(false);
  const [heroes, setHeroes] = useState<Hero[]>([]);
  const pending = useRef<Record<string, unknown> | null>(null);
  const timer = useRef<number | null>(null);

  useEffect(() => {
    api.get<Slideshow>(`/slideshows/${id}`).then((s) => { if (s.kind === "strategy-edit") { navigate("edits", s.id); return; } setShow(s); setDeck(normalizeDeck(s.data)); }).catch(setErr);
    api.get<Hero[]>("/heroes").then(setHeroes).catch(() => setHeroes([]));
  }, [id]);
  const canEdit = !!show?.can_edit;

  const flush = useCallback(async () => {
    if (timer.current) { window.clearTimeout(timer.current); timer.current = null; }
    const body = pending.current;
    if (!body) return;
    pending.current = null;
    setSave("saving");
    try {
      const saved = await api.patch<Slideshow>(`/slideshows/${id}`, body);
      setShow((s) => (s ? { ...saved, data: s.data } : saved));
      setSave(pending.current ? "dirty" : "saved");
    } catch (e) { setErr(e); setSave("error"); pending.current = { ...body, ...(pending.current ?? {}) }; }
  }, [id]);
  const queue = useCallback((patch: Record<string, unknown>) => {
    pending.current = { ...(pending.current ?? {}), ...patch };
    setSave("dirty");
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void flush(), 900);
  }, [flush]);
  // Save on leave.
  useEffect(() => () => { void flush(); }, [flush]);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (pending.current) { e.preventDefault(); } };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);

  const meta = (patch: Partial<Slideshow>) => { setShow((s) => (s ? { ...s, ...patch } : s)); queue(patch as Record<string, unknown>); };
  const edit = (fn: (d: Deck) => Deck) => {
    if (!deck) return;
    const next = fn(structuredClone(deck));
    setDeck(next);
    setShow((s) => (s ? { ...s, data: next } : s));
    queue({ data: next });
  };

  if (err && !show) return <div className="space-y-4"><BackLink /><ErrorNote error={err} /></div>;
  if (!show || !deck) return <Spinner />;
  const theme = themeOf(show.theme);
  const chapter: Chapter | undefined = deck.chapters[sel.chapter];
  const slide: Slide | undefined = sel.slide != null ? chapter?.slides[sel.slide] : undefined;
  const runNow = (start?: Playing["start"]) => { enterFullscreen(); void flush(); onPlay({ ...show, data: deck }, start); };

  const setSlide = (patch: Partial<Slide>) => edit((d) => {
    const s = sel.slide != null ? d.chapters[sel.chapter]?.slides[sel.slide] : undefined;
    if (s) Object.assign(s, patch);
    return d;
  });
  const setChapter = (patch: Partial<Chapter>) => edit((d) => { Object.assign(d.chapters[sel.chapter], patch); return d; });
  const addSlide = (layout: SlideLayout) => {
    const at = sel.slide != null ? sel.slide + 1 : chapter?.slides.length ?? 0;
    edit((d) => {
      if (!d.chapters.length) d.chapters.push(newChapter("Chapter 1"));
      d.chapters[Math.min(sel.chapter, d.chapters.length - 1)].slides.splice(at, 0, newSlide(layout, { title: layout === "title" ? "New section" : "" }));
      return d;
    });
    setSel({ chapter: Math.min(sel.chapter, Math.max(0, deck.chapters.length - 1)), slide: at });
    setTab("slide");
  };
  const addChapter = () => {
    edit((d) => { d.chapters.push(newChapter(`Chapter ${d.chapters.length + 1}`)); return d; });
    setSel({ chapter: deck.chapters.length, slide: null });
    setTab("slide");
  };
  const moveSlide = (ci: number, si: number, dir: -1 | 1) => {
    const list = deck.chapters[ci].slides;
    let tc = ci, ts = si + dir;
    if (ts < 0) { if (ci === 0) return; tc = ci - 1; ts = deck.chapters[tc].slides.length; }
    else if (ts >= list.length) { if (ci === deck.chapters.length - 1) return; tc = ci + 1; ts = 0; }
    edit((d) => { const [s] = d.chapters[ci].slides.splice(si, 1); d.chapters[tc].slides.splice(ts, 0, s); return d; });
    setSel({ chapter: tc, slide: ts });
  };
  const moveChapter = (ci: number, dir: -1 | 1) => {
    const to = ci + dir;
    if (to < 0 || to >= deck.chapters.length) return;
    edit((d) => { const [c] = d.chapters.splice(ci, 1); d.chapters.splice(to, 0, c); return d; });
    setSel({ chapter: to, slide: null });
  };
  const deleteSlide = (ci: number, si: number) => {
    edit((d) => { d.chapters[ci].slides.splice(si, 1); return d; });
    setSel({ chapter: ci, slide: deck.chapters[ci].slides.length > 1 ? Math.max(0, si - 1) : null });
  };
  const deleteChapter = (ci: number) => {
    if (deck.chapters[ci].slides.length && !confirm(`Delete the chapter "${deck.chapters[ci].title || ci + 1}" and its ${deck.chapters[ci].slides.length} slides?`)) return;
    edit((d) => { d.chapters.splice(ci, 1); return d; });
    setSel({ chapter: Math.max(0, ci - 1), slide: null });
  };
  const duplicateSlide = (ci: number, si: number) => {
    edit((d) => { d.chapters[ci].slides.splice(si + 1, 0, { ...structuredClone(d.chapters[ci].slides[si]), id: newSlide().id }); return d; });
    setSel({ chapter: ci, slide: si + 1 });
  };

  const previewScene = slide ? { kind: "slide" as const, slide, chapter, chapterIndex: sel.chapter }
    : chapter ? { kind: "chapter" as const, chapter, chapterIndex: sel.chapter }
      : { kind: "intro" as const, title: show.title, meta: show.author_name ? `By ${show.author_name}` : "", description: show.description };

  return (
    <div className="space-y-4 min-w-0">
      <div className="slides-bar flex flex-wrap items-center gap-2 min-w-0">
        <BackLink />
        {canEdit
          ? <input className="input !py-1.5 font-extrabold !text-[15px] flex-1 min-w-[10rem]" maxLength={160} value={show.title} aria-label="Slideshow title"
            onChange={(e) => meta({ title: e.target.value })} onBlur={(e) => { if (!e.target.value.trim()) meta({ title: "Untitled slideshow" }); }} />
          : <h1 className="text-lg font-extrabold flex-1 min-w-0 break-words">{show.title}</h1>}
        {canEdit && <SaveBadge state={save} onRetry={() => void flush()} />}
        {canEdit && <button type="button" className="btn-ghost" onClick={() => setImporting(true)}><Upload size={15} /> Import text</button>}
        <button type="button" className="btn-primary" onClick={() => runNow()}><MonitorPlay size={15} /> Run slideshow</button>
      </div>
      {canEdit && importing && <SlideImportDialog deck={deck} onClose={() => setImporting(false)} onImport={(chapters, settings, mode) => {
        const first = mode === "append" ? deck.chapters.length : 0;
        edit((d) => ({ ...d, chapters: mode === "append" ? [...d.chapters, ...chapters] : chapters, settings: { ...d.settings, ...settings } }));
        setSel({ chapter: first, slide: chapters[0]?.slides.length ? 0 : null });
        setTab("slide"); setImporting(false);
      }} />}
      {err != null && show && <ErrorNote error={err} />}
      <div className="text-[12px] text-faint flex flex-wrap gap-x-3 gap-y-1 items-center">
        <span>{deck.chapters.length} {deck.chapters.length === 1 ? "chapter" : "chapters"} · {slideCount(deck)} slides · {fmtRuntime(deckSeconds(deck))}</span>
        <ScheduleChip date={show.scheduled_date} time={show.scheduled_time} />
        <span className="inline-flex items-center gap-1">{show.visibility === "private" ? <><Lock size={11} /> Only you</> : <><Users size={11} /> Team</>}</span>
        {!canEdit && <span>by {show.author_name || "a teammate"} · view only</span>}
      </div>

      <div className="slides-editor min-w-0">
        {/* Chapters and slides */}
        <aside className="slides-tree card p-2.5 min-w-0" aria-label="Chapters and slides">
          {deck.chapters.map((c, ci) => (
            <div key={c.id} className="slides-tree__chapter">
              <div className={`slides-tree__head ${sel.chapter === ci && sel.slide == null ? "slides-tree__head--on" : ""}`}>
                <button type="button" className="flex-1 min-w-0 text-left flex items-center gap-2" onClick={() => setSel({ chapter: ci, slide: null })}>
                  <span className="slides-tree__no">{String(ci + 1).padStart(2, "0")}</span>
                  <span className="truncate font-bold text-[12.5px]">{c.title || `Chapter ${ci + 1}`}</span>
                </button>
                {canEdit && <span className="slides-tree__tools">
                  <IconBtn label="Move chapter up" onClick={() => moveChapter(ci, -1)} disabled={ci === 0}><ArrowUp size={13} /></IconBtn>
                  <IconBtn label="Move chapter down" onClick={() => moveChapter(ci, 1)} disabled={ci === deck.chapters.length - 1}><ArrowDown size={13} /></IconBtn>
                  <IconBtn label="Delete chapter" danger onClick={() => deleteChapter(ci)}><Trash2 size={13} /></IconBtn>
                </span>}
              </div>
              <ol className="slides-tree__slides">
                {c.slides.map((s, si) => (
                  <li key={s.id} className={`slides-thumb ${sel.chapter === ci && sel.slide === si ? "slides-thumb--on" : ""}`}>
                    <button type="button" className="slides-thumb__btn" onClick={() => { setSel({ chapter: ci, slide: si }); setTab("slide"); }} onDoubleClick={() => runNow({ chapter: ci, slide: si })}>
                      <SlideFrame className="slides-thumb__frame"><SlideView scene={{ kind: "slide", slide: s, chapter: c }} theme={theme} still /></SlideFrame>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[12px] font-semibold">{s.title || s.hero || LAYOUTS.find((l) => l.id === s.layout)?.label}</span>
                        <span className="block text-[10.5px] text-faint">{LAYOUTS.find((l) => l.id === s.layout)?.label} · {s.duration ?? deck.settings.duration} s</span>
                      </span>
                    </button>
                  </li>
                ))}
                {!c.slides.length && <li className="text-[11px] text-faint px-2 py-1.5">No slides yet</li>}
              </ol>
            </div>
          ))}
          {canEdit && <div className="flex flex-wrap gap-1.5 pt-2">
            <button type="button" className="btn-ghost !py-1.5 !px-2.5 !text-[12px] flex-1" onClick={() => addSlide("title")} disabled={!deck.chapters.length}><Plus size={13} /> Slide</button>
            <button type="button" className="btn-ghost !py-1.5 !px-2.5 !text-[12px] flex-1" onClick={addChapter}><Film size={13} /> Chapter</button>
          </div>}
        </aside>

        {/* Live preview */}
        <section className="slides-stage-col min-w-0 space-y-2.5">
          <div className={`slides-preview ${theme.letterbox && deck.settings.letterbox !== "off" || deck.settings.letterbox === "on" ? "slides-preview--letterbox" : ""}`}>
            <SlideFrame label="Slide preview"><div key={`${replay}-${sel.chapter}-${sel.slide}`} className="cine-layer cine-in--fade"><SlideView scene={previewScene} theme={theme} ms={(slide?.duration ?? deck.settings.duration) * 1000} /></div></SlideFrame>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[12px]">
            <button type="button" className="btn-ghost !py-1 !px-2.5 !text-[12px]" onClick={() => setReplay((n) => n + 1)}><RotateCcw size={13} /> Replay animation</button>
            {(slide || chapter) && <button type="button" className="btn-ghost !py-1 !px-2.5 !text-[12px]" onClick={() => runNow({ chapter: sel.chapter, slide: sel.slide ?? undefined })}><Play size={13} /> Run from here</button>}
            {canEdit && slide && <>
              <span className="flex-1" />
              <IconBtn label="Move slide up" onClick={() => moveSlide(sel.chapter, sel.slide!, -1)}><ArrowUp size={14} /></IconBtn>
              <IconBtn label="Move slide down" onClick={() => moveSlide(sel.chapter, sel.slide!, 1)}><ArrowDown size={14} /></IconBtn>
              <IconBtn label="Duplicate slide" onClick={() => duplicateSlide(sel.chapter, sel.slide!)}><Copy size={14} /></IconBtn>
              <IconBtn label="Delete slide" danger onClick={() => deleteSlide(sel.chapter, sel.slide!)}><Trash2 size={14} /></IconBtn>
            </>}
          </div>
          {canEdit && <div className="card p-2.5">
            <div className="text-[11px] text-faint mb-2">Add a slide after this one</div>
            <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5">
              {LAYOUTS.map((l) => <button key={l.id} type="button" title={l.hint} className="slides-add" onClick={() => addSlide(l.id)} disabled={!deck.chapters.length}>
                <LayoutGlyph layout={l.id} /><span className="truncate">{l.label}</span>
              </button>)}
            </div>
          </div>}
          {!canEdit && slide?.notes && <div className="card p-3 text-[12.5px] text-mute whitespace-pre-wrap"><b className="text-text">Notes:</b> {slide.notes}</div>}
        </section>

        {/* Inspector */}
        {canEdit && <aside className="slides-inspector card p-3 min-w-0 space-y-3">
          <div className="flex gap-1 p-0.5 rounded bg-raised border border-edge" role="tablist">
            <TabBtn on={tab === "slide"} onClick={() => setTab("slide")}>{slide ? "Slide" : "Chapter"}</TabBtn>
            <TabBtn on={tab === "show"} onClick={() => setTab("show")}><Settings2 size={13} /> Show</TabBtn>
          </div>
          {tab === "slide" && slide && <SlideForm slide={slide} heroes={heroes} onChange={setSlide} defaultDuration={deck.settings.duration} />}
          {tab === "slide" && !slide && chapter && <div className="space-y-3">
            <Field label="Chapter title"><input className="input" maxLength={160} value={chapter.title} onChange={(e) => setChapter({ title: e.target.value })} /></Field>
            <Field label="Subtitle"><input className="input" maxLength={300} value={chapter.subtitle ?? ""} onChange={(e) => setChapter({ subtitle: e.target.value })} placeholder="Shown on the chapter title card" /></Field>
            <Toggle on={chapter.card !== false} onChange={(v) => setChapter({ card: v })} label="Play a title card before this chapter" />
            <button type="button" className="btn-ghost w-full" onClick={() => addSlide("title")}><Plus size={14} /> Add a slide to this chapter</button>
          </div>}
          {tab === "slide" && !chapter && <p className="text-[12.5px] text-faint">Add a chapter to start.</p>}
          {tab === "show" && <ShowForm show={show} deck={deck} onMeta={meta} onSettings={(p) => edit((d) => { Object.assign(d.settings, p); return d; })} />}
          <p className="text-[10.5px] text-faint">Saved automatically. Editing as {me.ign || me.name}.</p>
        </aside>}
      </div>
    </div>
  );
}

function BackLink() {
  return <button type="button" className="btn-ghost !py-1.5 !px-2.5 shrink-0" onClick={() => navigate("slides")} aria-label="All slideshows"><ArrowLeft size={15} /><span className="hidden sm:inline">All</span></button>;
}
function SaveBadge({ state, onRetry }: { state: SaveState; onRetry: () => void }) {
  if (state === "error") return <button type="button" className="chip !text-[10.5px] text-danger border-danger/50" onClick={onRetry}>Not saved · retry</button>;
  return <span className={`chip !text-[10.5px] inline-flex items-center gap-1 ${state === "saved" ? "text-leaf border-leaf/40" : "text-faint border-edge-2"}`}>
    {state === "saved" ? <><Check size={11} /> Saved</> : <><Loader2 size={11} className="animate-spin" /> Saving</>}
  </span>;
}
function IconBtn({ label, onClick, children, disabled, danger }: { label: string; onClick: () => void; children: ReactNode; disabled?: boolean; danger?: boolean }) {
  return <button type="button" aria-label={label} title={label} disabled={disabled} onClick={onClick}
    className={`p-1.5 rounded text-faint disabled:opacity-30 ${danger ? "hover:text-danger" : "hover:text-text"}`}>{children}</button>;
}
function TabBtn({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return <button type="button" role="tab" aria-selected={on} onClick={onClick}
    className={`flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 text-[12px] font-bold rounded ${on ? "bg-amber/15 text-text" : "text-faint hover:text-text"}`}>{children}</button>;
}
function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return <label className="flex items-center gap-2.5 text-[12.5px] cursor-pointer select-none">
    <input type="checkbox" className="accent-amber-400 size-4 shrink-0" checked={on} onChange={(e) => onChange(e.target.checked)} />
    <span className="min-w-0">{label}</span>
  </label>;
}

function LayoutGlyph({ layout }: { layout: SlideLayout }) {
  return <span className={`slides-glyph slides-glyph--${layout}`} aria-hidden="true"><i /><i /><i /></span>;
}

function SlideImportDialog({ deck, onClose, onImport }: {
  deck: Deck; onClose: () => void;
  onImport: (chapters: Chapter[], settings: Partial<Deck["settings"]>, mode: "append" | "replace") => void;
}) {
  const [text, setText] = useState("");
  const [fileError, setFileError] = useState("");
  const [mode, setMode] = useState<"append" | "replace">("append");
  const parsed = useMemo(() => text.trim() ? parseSlideImport(text) : null, [text]);
  const chapters = parsed?.chapters ?? [];
  const count = chapters.reduce((n, c) => n + c.slides.length, 0);
  const existingChapters = mode === "append" ? deck.chapters.length : 0;
  const existingSlides = mode === "append" ? slideCount(deck) : 0;
  const combined = { ...deck, chapters: mode === "append" ? [...deck.chapters, ...chapters] : chapters, settings: { ...deck.settings, ...parsed?.settings } };
  // Leave room for JSON escaping and the backend's serialization overhead.
  const serialized = JSON.stringify(combined);
  const safeSize = serialized.length + (serialized.match(/[^\x00-\x7f]/g)?.length ?? 0) * 5;
  const limitError = existingChapters + chapters.length > 40 || existingSlides + count > 400
    ? "The result would exceed 40 chapters or 400 slides. Choose replace or reduce the file."
    : safeSize > 1_300_000 ? "The resulting slideshow is too large to save. Shorten the text or split it into multiple slideshows." : "";
  const download = () => {
    const url = URL.createObjectURL(new Blob([SLIDE_IMPORT_TEMPLATE], { type: "text/plain;charset=utf-8" }));
    const a = document.createElement("a"); a.href = url; a.download = "slideshow-template.txt"; a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const load = async (file: File | undefined) => {
    setFileError("");
    if (!file) return;
    if (!/\.txt$/i.test(file.name)) { setFileError("Choose a .txt file."); return; }
    if (file.size > 1_000_000) { setFileError("The file must be under 1 MB."); return; }
    try { setText(await file.text()); } catch { setFileError("Couldn't read this file. Please try again."); }
  };
  return <Modal title="Import slides from text" onClose={onClose}>
    <div className="space-y-3 max-h-[75vh] overflow-y-auto pr-1 text-sm">
      <p className="text-mute">Download the template, fill it in, then upload it here. You can also paste or edit the text below. Nothing changes until you confirm.</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-ghost" onClick={download}><Download size={15} /> Download template</button>
        <label className="btn-ghost cursor-pointer"><Upload size={15} /> Choose .txt file<input className="sr-only" type="file" accept=".txt,text/plain" onChange={(e) => { void load(e.target.files?.[0]); e.target.value = ""; }} /></label>
      </div>
      {fileError && <p role="alert" className="text-danger">{fileError}</p>}
      <Field label="File contents"><textarea className="input min-h-[180px] font-mono text-xs" maxLength={1_000_000} value={text} onChange={(e) => { setFileError(""); setText(e.target.value); }} placeholder={'[chapter: Introduction]\n[slide: title]\ntitle: Welcome'} /></Field>
      <p className="text-faint text-xs">Start each chapter with [chapter: Name] and each slide with [slide: layout]. Use body: followed by | lines for multiple points. The downloaded template explains all options.</p>
      <fieldset className="space-y-1"><legend className="font-bold">Import into this slideshow</legend>
        <label className="flex gap-2 items-start"><input type="radio" checked={mode === "append"} onChange={() => setMode("append")} /> Add after existing chapters</label>
        <label className="flex gap-2 items-start"><input type="radio" checked={mode === "replace"} onChange={() => setMode("replace")} /> Replace all existing chapters and slides</label>
      </fieldset>
      {mode === "replace" && <p className="text-amber text-xs">Replacing removes the current chapters and slides when you confirm. Duplicate the slideshow first if you want a backup.</p>}
      {parsed && <div className="card p-3 space-y-2">
        <div className="font-bold">Preview: {chapters.length} chapters · {count} slides</div>
        <ul className="space-y-1 max-h-40 overflow-y-auto">{chapters.map((c) => <li key={c.id} className="break-words"><b>{c.title}</b> — {c.slides.length} slides: {c.slides.map((s) => s.title || s.hero || s.layout).join(", ") || "empty"}</li>)}</ul>
        {Object.keys(parsed.settings).length > 0 && <p className="text-amber text-xs">The file will update these show settings: {Object.keys(parsed.settings).join(", ")}.</p>}
        {parsed.errors.length > 0 && <div role="alert" className="text-danger"><p>Fix these before importing:</p><ul className="list-disc pl-5 max-h-40 overflow-y-auto">{parsed.errors.map ( (e, i) => <li key={i}>{e}</li>)}</ul></div>}
        {limitError && <p role="alert" className="text-danger">{limitError}</p>}
      </div>}
      <div className="flex justify-end flex-wrap gap-2"><button type="button" className="btn-ghost" onClick={onClose}>Cancel</button>
        <button type="button" className="btn-primary" disabled={!parsed || !!fileError || parsed.errors.length > 0 || !!limitError} onClick={() => { if (parsed && !parsed.errors.length && !limitError) onImport(parsed.chapters, parsed.settings, mode); }}>Import {count || ""} slides</button></div>
    </div>
  </Modal>;
}

function SlideForm({ slide, heroes, onChange, defaultDuration }: { slide: Slide; heroes: Hero[]; onChange: (p: Partial<Slide>) => void; defaultDuration: number }) {
  const [uploading, setUploading] = useState(false);
  const [err, setErr] = useState<unknown>(null);
  const [link, setLink] = useState("");
  const [showLink, setShowLink] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const L = slide.layout;
  const usesBody = L === "bullets" || L === "quote" || L === "split" || L === "hero" || L === "stat";
  const bodyLabel = L === "bullets" ? "Points (one per line)" : L === "quote" ? "Quote" : L === "stat" ? "Numbers (one per line: 62% | Win rate)" : "Text (one paragraph per line)";

  async function upload(f: File) {
    if (!f.type.startsWith("image/")) { setErr(new Error("Pick a picture (PNG, JPG, WEBP or GIF).")); return; }
    setUploading(true); setErr(null);
    try {
      const form = new FormData();
      form.append("file", f);
      const saved = await api.upload<{ url: string }>("/files", form);
      onChange({ image: saved.url, motion: slide.motion === "still" && (L === "image" || L === "title") ? "zoom-in" : slide.motion });
    } catch (e) { setErr(e); } finally { setUploading(false); }
  }
  const heroId = heroes.find((h) => h.name === slide.hero)?.id ?? "";

  return <div className="space-y-3">
    <Field label="Layout">
      <div className="grid grid-cols-4 gap-1.5">
        {LAYOUTS.map((l) => <button key={l.id} type="button" title={l.hint} onClick={() => onChange({ layout: l.id })}
          className={`slides-add ${L === l.id ? "slides-add--on" : ""}`}><LayoutGlyph layout={l.id} /><span className="truncate">{l.label}</span></button>)}
      </div>
    </Field>
    <Field label={L === "quote" ? "Who said it (optional)" : "Title"}><input className="input" maxLength={200} value={slide.title} onChange={(e) => onChange({ title: e.target.value })} /></Field>
    {L !== "quote" && <Field label="Subtitle"><input className="input" maxLength={300} value={slide.subtitle ?? ""} onChange={(e) => onChange({ subtitle: e.target.value })} /></Field>}
    {usesBody && <Field label={bodyLabel}><textarea className="input min-h-[96px]" maxLength={3000} value={slide.body ?? ""} onChange={(e) => onChange({ body: e.target.value })} /></Field>}

    <Field label="Picture">
      <div className="space-y-2">
        {safeImage(slide.image) && <div className="slides-pic">
          <img src={slide.image} alt="" className="slides-pic__img" />
          <button type="button" className="slides-pic__x" aria-label="Remove picture" onClick={() => onChange({ image: "" })}><X size={14} /></button>
        </div>}
        <input ref={file} type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(f); e.target.value = ""; }} />
        <div className="flex flex-wrap gap-1.5">
          <button type="button" className="btn-ghost !py-1.5 !px-2.5 !text-[12px] flex-1" onClick={() => file.current?.click()} disabled={uploading}>
            {uploading ? <Loader2 size={13} className="animate-spin" /> : <ImagePlus size={13} />} {safeImage(slide.image) ? "Replace" : "Upload"}
          </button>
          <button type="button" className="btn-ghost !py-1.5 !px-2.5 !text-[12px]" onClick={() => setShowLink((v) => !v)}>Link</button>
        </div>
        {showLink && <div className="flex gap-1.5">
          <input className="input !py-1.5 !text-[12px] flex-1 min-w-0" placeholder="https://…" value={link} onChange={(e) => setLink(e.target.value)} />
          <button type="button" className="btn-ghost !py-1.5 !px-2.5 !text-[12px]" onClick={() => { const u = safeImage(link); if (u) { onChange({ image: u }); setLink(""); setShowLink(false); } else setErr(new Error("Use an https:// picture link.")); }}>Use</button>
        </div>}
        <ErrorNote error={err} />
      </div>
    </Field>
    <Field label="Hero art (optional)">
      <div className="flex gap-1.5 items-center">
        <div className="flex-1 min-w-0"><HeroPickerModal heroes={heroes} value={heroId} placeholder="Pick a hero…" onChange={(hid) => onChange({ hero: heroes.find((h) => h.id === Number(hid))?.name ?? "", heroSkin: "" })} /></div>
        {slide.hero && <IconBtn label="Remove hero" onClick={() => onChange({ hero: "", heroSkin: "" })}><X size={14} /></IconBtn>}
      </div>
      {slide.hero && splashOptions(slide.hero).length > 0 && <div className="mt-2 space-y-1">
        <label className="block text-[12px] text-mute" htmlFor="slide-hero-splash">Hero splash</label>
        <select id="slide-hero-splash" className="input" value={slide.heroSkin ?? ""} onChange={(e) => onChange({ heroSkin: e.target.value })}>
          <option value="">Default splash</option>
          {splashOptions(slide.hero).map((name) => <option key={name} value={name}>{name.replace(/\.png$/i, "")}</option>)}
        </select>
        <p className="text-[11px] text-faint">Splash art from Sparkies01/Splash. Requires internet; local hero art is used if unavailable.{safeImage(slide.image) ? " Remove the picture above to show the hero art." : ""}</p>
      </div>}
    </Field>
    <div className="grid grid-cols-2 gap-2">
      <Field label="Camera move"><select className="input" value={slide.motion ?? "still"} onChange={(e) => onChange({ motion: e.target.value as Slide["motion"] })}>
        {MOTIONS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</select></Field>
      <Field label="Transition in"><select className="input" value={slide.transition ?? "fade"} onChange={(e) => onChange({ transition: e.target.value as Slide["transition"] })}>
        {TRANSITIONS.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}</select></Field>
      <Field label="Seconds on screen"><input type="number" className="input" min={DURATION.min} max={DURATION.max} placeholder={`${defaultDuration} (default)`}
        value={slide.duration ?? ""} onChange={(e) => { const v = e.target.value === "" ? null : Math.min(DURATION.max, Math.max(DURATION.min, Math.round(Number(e.target.value)))); onChange({ duration: Number.isFinite(v as number) || v === null ? v : null }); }} /></Field>
      <Field label="Picture fit"><select className="input" value={slide.fit ?? "cover"} onChange={(e) => onChange({ fit: e.target.value as Slide["fit"] })}>
        <option value="cover">Fill the screen</option><option value="contain">Show it all</option></select></Field>
    </div>
    {L === "split" && <Field label="Picture side"><select className="input" value={slide.side ?? "left"} onChange={(e) => onChange({ side: e.target.value as Slide["side"] })}>
      <option value="left">Left</option><option value="right">Right</option></select></Field>}
    <Field label="Presenter notes" hint="Only you see these while presenting (press N)."><textarea className="input min-h-[70px]" maxLength={3000} value={slide.notes ?? ""} onChange={(e) => onChange({ notes: e.target.value })} /></Field>
  </div>;
}

function ShowForm({ show, deck, onMeta, onSettings }: {
  show: Slideshow; deck: Deck; onMeta: (p: Partial<Slideshow>) => void; onSettings: (p: Partial<Deck["settings"]>) => void;
}) {
  const s = deck.settings;
  return <div className="space-y-3">
    <Field label="Theme"><ThemePicker value={show.theme} onChange={(theme) => onMeta({ theme })} /></Field>
    <Field label="Description"><textarea className="input min-h-[64px]" maxLength={2000} value={show.description} onChange={(e) => onMeta({ description: e.target.value })} placeholder="Shown on the opening titles" /></Field>
    <div className="grid grid-cols-2 gap-2">
      <Field label="Date"><input type="date" className="input" value={show.scheduled_date ?? ""} onChange={(e) => onMeta({ scheduled_date: e.target.value || null })} /></Field>
      <Field label="Time"><input type="time" className="input" value={show.scheduled_time} onChange={(e) => onMeta({ scheduled_time: e.target.value })} /></Field>
    </div>
    <Field label="Who sees it" hint={show.visibility === "team" && show.scheduled_date ? "The team gets a notification and it shows on the calendar." : undefined}>
      <VisibilitySelect value={show.visibility} onChange={(visibility) => onMeta({ visibility })} />
    </Field>
    <Field label="Default seconds per slide"><input type="number" className="input" min={DURATION.min} max={DURATION.max} value={s.duration}
      onChange={(e) => { const v = Math.round(Number(e.target.value)); if (Number.isFinite(v)) onSettings({ duration: Math.min(DURATION.max, Math.max(DURATION.min, v)) }); }} /></Field>
    <Field label="Widescreen bars"><select className="input" value={s.letterbox} onChange={(e) => onSettings({ letterbox: e.target.value as Deck["settings"]["letterbox"] })}>
      <option value="auto">Theme decides</option><option value="on">Always</option><option value="off">Never</option></select></Field>
    <div className="space-y-2">
      <Toggle on={s.autoplay} onChange={(autoplay) => onSettings({ autoplay })} label="Play by itself (timer)" />
      <Toggle on={s.loop} onChange={(loop) => onSettings({ loop })} label="Loop at the end" />
      <Toggle on={s.intro} onChange={(intro) => onSettings({ intro })} label="Opening titles" />
      <Toggle on={s.outro} onChange={(outro) => onSettings({ outro })} label="Closing card" />
      <Toggle on={s.grain} onChange={(grain) => onSettings({ grain })} label="Film grain" />
    </div>
  </div>;
}
