import { useEffect, useRef, useState, type PointerEvent } from "react";
import { createPortal } from "react-dom";
import { ArrowLeft, ArrowDown, ArrowUp, CircleSlash2, Copy, Download, Upload, Film, Map as MapIcon, Play, Plus, Route, Save, Undo2, Redo2, Shield, Sparkles, Swords, Trash2, X } from "lucide-react";
import { api } from "../lib/api";
import { navigate } from "../lib/util";
import type { Hero, User } from "../lib/types";
import { type SlideshowSummary, uid } from "../lib/slides";
import { heroArt, heroOfficial } from "../lib/mlbb";
import { copyScene, editData, exportProject, readProject, templateScenes, newEditScene, position, roadPath, arrowPath, roadmapNodes, roadmapSteps, cameraAt, setCameraKeyframe, captionsAt, draftRevealTime, appearancePreset, revealedText, tokenAt, tokenStyleAt, setTokenStyleKeyframe, setTokenKeyframe, removeTokenKeyframe, type AppearancePreset, type DraftAction, type EditScene, type EditSceneType, type EditToken, type MapArrow, type RoadCurve, type RoadNode, type TacticalZone, type StudioTemplate } from "../lib/strategyEdit";
import { HeroPickerModal } from "../components/HeroPicker";
import { HeroImg } from "../components/HeroImg";
import { ErrorNote, Spinner } from "../components/ui";
import { enterFullscreen } from "../components/SlideshowPlayer";

type EditRecord = SlideshowSummary & { data: { kind?: string; scenes?: EditScene[] } };
const kinds: { id: EditSceneType; label: string }[] = [{ id: "roadmap", label: "Roadmap" }, { id: "hero", label: "Hero reveal" }, { id: "map", label: "Map play" }, { id: "draft", label: "Draft sequence" }, { id: "text", label: "Text lesson" }, { id: "question", label: "Discussion prompt" }];

export function StrategyEditsPage({ parts }: { me: User; parts: string[] }) {
  const id = Number(parts[0]);
  return id > 0 ? <EditEditor key={id} id={id} /> : <EditLibrary />;
}
function EditLibrary() {
  const [items, setItems] = useState<SlideshowSummary[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [title, setTitle] = useState("");
  const [visibility, setVisibility] = useState("private");
  const [template, setTemplate] = useState<StudioTemplate>("roadmap");
  const load = () => api.get<SlideshowSummary[]>("/slideshows").then((r) => setItems(r.filter((e) => e.kind === "strategy-edit"))).catch(setError);
  useEffect(() => { void load(); }, []);
  async function create() {
    if (!title.trim() || busy) return;
    setBusy(true); setError(null);
    try {
      const created = await api.post<EditRecord>("/slideshows", { title: title.trim(), visibility, data: editData(templateScenes(template)) });
      navigate("edits", created.id);
    } catch (e) { setError(e); setBusy(false); }
  }
  async function importProject(file: File | undefined) {
    if (!file || busy) return;
    if (!/\.json$/i.test(file.name) || file.size > 1_000_000) { setError(new Error("Choose a project .json file under 1 MB.")); return; }
    setBusy(true); setError(null);
    try {
      const project = readProject(JSON.parse(await file.text()));
      if (!confirm(`Import “${project.title}” with ${project.scenes.length} scenes as a private copy?`)) { setBusy(false); return; }
      const created = await api.post<EditRecord>("/slideshows", { title: project.title, visibility: "private", data: editData(project.scenes) });
      navigate("edits", created.id);
    } catch (e) { setError(e instanceof SyntaxError ? new Error("This file is not valid JSON.") : e); setBusy(false); }
  }
  async function duplicate(item: SlideshowSummary) {
    if (busy) return;
    setBusy(true); setError(null);
    try { const copy = await api.post<EditRecord>(`/slideshows/${item.id}/duplicate`); navigate("edits", copy.id); }
    catch (e) { setError(e); setBusy(false); }
  }
  async function remove(item: SlideshowSummary) {
    if (!confirm(`Move “${item.title}” to the trash?`)) return;
    try { await api.del(`/slideshows/${item.id}`); await load(); } catch (e) { setError(e); }
  }
  return <div className="edits-page space-y-5">
    <div className="edits-hero"><div><span className="edits-kicker">The strategy studio</span><h1>Make the plan move.</h1><p>Turn your ideas into roadmaps, draft reveals and animated map plays for the team.</p></div><Film size={50} /></div>
    <div className="studio-feature-grid"><div><Route size={19} /><span><b>Build the journey</b><small>Shape routes and organise every step</small></span></div><div><Swords size={19} /><span><b>Stage the draft</b><small>Reveal picks and bans in sequence</small></span></div><div><MapIcon size={19} /><span><b>Animate the play</b><small>Move your heroes across the map</small></span></div></div>
    <div className="card studio-create p-4 space-y-3"><div className="flex flex-wrap gap-2 items-center justify-between"><h2 className="font-bold">Create an edit</h2><label className="btn-ghost cursor-pointer"><Upload size={14} /> Import project<input type="file" className="sr-only" accept=".json,application/json" disabled={busy} onChange={(e) => { void importProject(e.target.files?.[0]); e.target.value = ""; }} /></label></div><div className="flex flex-wrap gap-2">
      <input className="input flex-1 min-w-[12rem]" aria-label="Edit title" maxLength={160} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Give your edit a name" />
      <select className="input !w-auto" aria-label="Starting template" value={template} onChange={(e) => setTemplate(e.target.value as StudioTemplate)}><option value="roadmap">Roadmap starter</option><option value="rotation">Example rotation</option><option value="draft">Example draft lesson</option></select>
      <select className="input !w-auto" aria-label="Who can see this edit" value={visibility} onChange={(e) => setVisibility(e.target.value)}><option value="private">Private draft</option><option value="team">Publish to team</option></select>
      <button className="btn-primary" disabled={!title.trim() || busy} onClick={() => void create()}><Plus size={16} /> Create edit</button>
    </div><p className="text-xs text-faint">Private drafts are visible only to you. Published edits are visible to signed-in team members. Example templates are editable starting points, not strategy recommendations.</p></div>
    {error != null && <ErrorNote error={error} />}
    {!items ? <Spinner /> : <><h2 className="font-bold text-lg">Your studio</h2>{!items.length && <p className="text-mute">No edits yet. Create one above to start your first lesson.</p>}
      <div className="edits-library">{items.map((e) => <article key={e.id} className="edits-card"><button className="text-left min-w-0 flex-1" onClick={() => navigate("edits", e.id)}><span className="edits-kicker">{e.visibility === "private" ? "Private draft" : "Published to team"}</span><h3 className="font-bold text-lg break-words">{e.title}</h3><p className="text-xs text-mute">{e.author_name || "Team member"} · Open studio</p></button><button className="btn-ghost" disabled={busy} aria-label={`Duplicate ${e.title}`} title="Make a private copy" onClick={() => void duplicate(e)}><Copy size={15} /></button>{e.can_edit && <button className="btn-ghost" aria-label={`Delete ${e.title}`} onClick={() => void remove(e)}><Trash2 size={15} /></button>}</article>)}</div></>}
  </div>;
}

function EditEditor({ id }: { id: number }) {
  const [record, setRecord] = useState<EditRecord | null>(null);
  const [scenes, setScenes] = useState<EditScene[]>([]);
  const sceneRef = useRef<EditScene[]>([]);
  const history = useRef<{ past: { scenes: EditScene[]; selected: number }[]; future: { scenes: EditScene[]; selected: number }[]; lastKey: string; lastAt: number }>({ past: [], future: [], lastKey: "", lastAt: 0 });
  const [historyCounts, setHistoryCounts] = useState({ undo: 0, redo: 0 });
  const [title, setTitle] = useState("");
  const [selected, setSelected] = useState(0);
  const [heroes, setHeroes] = useState<Hero[]>([]);
  const [err, setErr] = useState<unknown>(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [side, setSide] = useState<"ours" | "enemy">("ours");
  const [tokenHero, setTokenHero] = useState<number | "">("");
  const [draftHero, setDraftHero] = useState<number | "">("");
  const [draftSide, setDraftSide] = useState<"ours" | "enemy">("enemy");
  const [editTime, setEditTime] = useState(0);
  const [previewPlay, setPreviewPlay] = useState(false);
  const [previewAnswer, setPreviewAnswer] = useState(false);
  const [recordMotion, setRecordMotion] = useState(false);
  const lastRecorded = useRef<{ id: string; time: number }>({ id: "", time: -1 });
  const [appearanceChoice, setAppearanceChoice] = useState<AppearancePreset>("fade-in");
  const [zoneKind, setZoneKind] = useState<TacticalZone["kind"]>("danger");
  const [mapTool, setMapTool] = useState<"move" | "arrow">("move");
  const [arrowCurve, setArrowCurve] = useState<RoadCurve>("straight");
  const [activeToken, setActiveToken] = useState<string | null>(null);
  const [draftAction, setDraftAction] = useState<"pick" | "ban">("ban");
  useEffect(() => {
    api.get<EditRecord>(`/slideshows/${id}`).then((r) => {
      if (r.data.kind !== "strategy-edit" || !Array.isArray(r.data.scenes)) throw new Error("This is not a strategy edit.");
      setRecord(r); sceneRef.current = r.data.scenes; setScenes(r.data.scenes); setTitle(r.title);
    }).catch(setErr);
    api.get<Hero[]>("/heroes").then(setHeroes).catch(() => setHeroes([]));
  }, [id]);
  useEffect(() => { const onUnload = (e: BeforeUnloadEvent) => { if (dirty) e.preventDefault(); }; window.addEventListener("beforeunload", onUnload); return () => window.removeEventListener("beforeunload", onUnload); }, [dirty]);
  useEffect(() => {
    if (!record?.can_edit || !dirty || saving || saveError || previewPlay || !title.trim()) return;
    const timer = window.setTimeout(() => { void save(); }, 1500);
    return () => window.clearTimeout(timer);
  }, [record?.can_edit, dirty, saving, saveError, previewPlay, title, scenes]);
  const scene = scenes[selected];
  useEffect(() => { setEditTime(0); setPreviewPlay(false); setRecordMotion(false); setActiveToken(null); setPreviewAnswer(false); }, [selected]);
  useEffect(() => {
    if (!previewPlay || !scene || scene.type !== "map") return;
    let frame = 0, previous = performance.now();
    const tick = (now: number) => { const dt = (now - previous) / 1000; previous = now; setEditTime((time) => { const next = time + dt; return Math.min(scene.seconds, next); }); frame = requestAnimationFrame(tick); };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [previewPlay, scene?.id, scene?.type, scene?.seconds]);
  useEffect(() => { if (scene && editTime >= scene.seconds) { setPreviewPlay(false); setRecordMotion(false); } }, [editTime, scene?.seconds]);
  function applyScenes(change: EditScene[] | ((scenes: EditScene[]) => EditScene[]), key = "") {
    const h = history.current, now = Date.now();
    const next = typeof change === "function" ? change(sceneRef.current) : change;
    if (!key || key !== h.lastKey || now - h.lastAt > 500) {
      h.past.push({ scenes: sceneRef.current, selected });
      if (h.past.length > 40) h.past.shift();
    }
    h.lastAt = now; h.lastKey = key; h.future = [];
    sceneRef.current = next; setScenes(next); setDirty(true);
    setHistoryCounts({ undo: h.past.length, redo: 0 });
  }
  function historyStep(direction: "undo" | "redo") {
    if (saving || !record?.can_edit) return;
    const h = history.current, from = direction === "undo" ? h.past : h.future, to = direction === "undo" ? h.future : h.past;
    const state = from.pop(); if (!state) return;
    to.push({ scenes: sceneRef.current, selected }); h.lastKey = ""; h.lastAt = 0;
    sceneRef.current = state.scenes; setScenes(state.scenes); setSelected(Math.min(state.selected, state.scenes.length - 1)); setDirty(true);
    setHistoryCounts({ undo: h.past.length, redo: h.future.length });
  }
  function update(patch: Partial<EditScene>) { applyScenes((all) => all.map((s, i) => i === selected ? { ...s, ...patch } : s), `scene-${selected}-${Object.keys(patch).sort().join("-")}`); }
  function add(type: EditSceneType) { if (scenes.length >= 80) return; const next = newEditScene(type); next.stepGroup = scene?.stepGroup || (scene?.type === "roadmap" ? roadmapSteps(scene)[scene.active] : "") || ""; applyScenes((all) => [...all.slice(0, selected + 1), next, ...all.slice(selected + 1)]); setSelected(selected + 1); }
  function duplicate() { if (!scene || scenes.length >= 80) return; applyScenes((all) => [...all.slice(0, selected + 1), copyScene(scene), ...all.slice(selected + 1)]); setSelected(selected + 1); }
  function move(dir: number) { const target = selected + dir; if (target < 0 || target >= scenes.length) return; const next = [...scenes]; [next[selected], next[target]] = [next[target], next[selected]]; applyScenes(next); setSelected(target); }
  async function save() {
    if (!record?.can_edit || saving || !title.trim()) return;
    setSaving(true); setErr(null); setSaveError(false);
    try { const updated = await api.patch<EditRecord>(`/slideshows/${id}`, { title: title.trim(), data: editData(scenes) }); setRecord(updated); setDirty(false); }
    catch (e) { setErr(e); setSaveError(true); } finally { setSaving(false); }
  }
  async function changeVisibility() {
    if (!record?.can_edit || saving || !title.trim()) return;
    const publish = record.visibility === "private";
    const message = publish ? "Publish this edit to all signed-in team members? The current changes will be saved." : "Make this edit private? Only its creator will be able to see it. The current changes will be saved.";
    if (!confirm(message)) return;
    setSaving(true); setErr(null); setSaveError(false);
    try {
      const updated = await api.patch<EditRecord>(`/slideshows/${id}`, { title: title.trim(), data: editData(scenes), visibility: publish ? "team" : "private" });
      setRecord(updated); setDirty(false);
      if (!updated.can_edit) navigate("edits");
    } catch (e) { setErr(e); setSaveError(true); } finally { setSaving(false); }
  }
  function back() { if (!dirty || confirm("You have unsaved changes. Leave without saving?")) navigate("edits"); }
  if (!record) return <div className="space-y-3"><button className="btn-ghost" onClick={back}><ArrowLeft size={16} /> Back</button>{err != null ? <ErrorNote error={err} /> : <Spinner />}</div>;
  const editable = record.can_edit;
  const chosenHero = heroes.find((h) => h.id === tokenHero);
  const heroId = heroes.find((h) => h.name === scene?.hero)?.id ?? "";
  const roadmap = scenes.find((s) => s.type === "roadmap");
  const stepOptions = roadmap ? roadmapSteps(roadmap) : [];
  const camera = scene?.type === "map" ? cameraAt(scene, editTime) : null;
  return <div className="edits-page space-y-4">
    <div className="flex flex-wrap gap-2 items-center"><button className="btn-ghost" onClick={back}><ArrowLeft size={15} /> Studio</button>
      <input className="input flex-1 min-w-[10rem] font-bold" aria-label="Edit title" maxLength={160} value={title} disabled={!editable || saving} onChange={(e) => { setTitle(e.target.value); setDirty(true); }} />
      {editable && <><button className="btn-ghost" title="Undo scene changes" disabled={saving || !historyCounts.undo} onClick={() => historyStep("undo")}><Undo2 size={15} /> Undo</button><button className="btn-ghost" title="Redo scene changes" disabled={saving || !historyCounts.redo} onClick={() => historyStep("redo")}><Redo2 size={15} /> Redo</button></>}
      {editable && <button className="btn-ghost" onClick={() => void save()} disabled={!dirty || saving || !title.trim()}><Save size={15} /> {saving ? "Saving…" : saveError ? "Retry save" : dirty ? "Save now" : "Saved"}</button>}
      {editable && <button className="btn-ghost" disabled={saving || !title.trim()} onClick={() => void changeVisibility()}>{record.visibility === "private" ? "Publish to team" : "Make private"}</button>}
      <button className="btn-ghost" onClick={() => { const file = new Blob([JSON.stringify(exportProject(title, scenes), null, 2)], { type: "application/json" }); const url = URL.createObjectURL(file); const a = document.createElement("a"); a.href = url; a.download = "strategy-edit.json"; a.click(); window.setTimeout(() => URL.revokeObjectURL(url), 1000); }}><Download size={15} /> Export project</button>
      <button className="btn-ghost" onClick={() => { if (!navigator.clipboard) { setErr(new Error("Copy the link from your address bar instead.")); return; } void navigator.clipboard.writeText(window.location.href).catch(() => setErr(new Error("Could not copy the link. Copy it from the address bar instead."))); }}><Copy size={15} /> Copy link</button>
      <button className="btn-primary" disabled={!scenes.length} onClick={() => { enterFullscreen(); setPlaying(true); }}><Play size={15} /> Play edit</button>
    </div>
    {err != null && <ErrorNote error={err} />}
    <p className="text-xs text-mute">{editable ? "Changes save automatically. Wait for “Saved” before leaving or sharing." : "View only · the creator controls edits."} {record.visibility === "private" ? " This is a private draft; only its creator can open it." : " Published to the team; signed-in members can open it from Strategy edits."}</p>
    <div className="edits-workspace">
      <aside className="card p-3 space-y-2"><h2 className="font-bold">Scenes</h2>{scenes.map((s, i) => <button key={s.id} className={`edit-scene-row ${i === selected ? "edit-scene-row--active" : ""}`} onClick={() => setSelected(i)}><span>{String(i + 1).padStart(2, "0")}</span><span className="min-w-0"><strong className="block truncate">{s.title || kinds.find((k) => k.id === s.type)?.label}</strong><small className="block truncate">{s.stepGroup || kinds.find((k) => k.id === s.type)?.label}</small></span></button>)}
        {editable && <><p className="text-xs text-faint pt-2">Add a scene</p><div className="grid gap-1">{kinds.map((k) => <button key={k.id} className="btn-ghost" disabled={saving || scenes.length >= 80} onClick={() => add(k.id)}><Plus size={13} /> {k.label}</button>)}</div></>}
      </aside>
      {scene && <main className="min-w-0 space-y-3"><div className="edit-preview"><EditCanvas scene={scene} editable={editable && !saving && (!previewPlay || recordMotion)} onTokens={(tokens) => update({ tokens })} onRoadNodes={(roadNodes) => update({ roadNodes })} mapTool={mapTool} arrowCurve={arrowCurve} onAddArrow={(arrow) => update({ arrows: [...(scene.arrows ?? []), arrow] })} onMoveZone={(id, x, y) => update({ zones: (scene.zones ?? []).map((z) => z.id === id ? { ...z, x, y } : z) })} answerVisible={previewAnswer} time={scene.type === "map" ? editTime : undefined} activeToken={activeToken} onSelectToken={setActiveToken} onMoveToken={(id, x, y) => { setActiveToken(id); const t = Math.min(scene.seconds, recordMotion ? Math.round(editTime * 2) / 2 : Math.round(editTime * 10) / 10); if (recordMotion && lastRecorded.current.id === id && lastRecorded.current.time === t) return; if (recordMotion) lastRecorded.current = { id, time: t }; update({ tokens: scene.tokens.map((v) => v.id === id ? setTokenKeyframe(v, t, x, y) : v) }); }} />{scene.type === "map" && captionsAt(scene, editTime) && <div className="edit-preview-caption">{captionsAt(scene, editTime)}</div>}</div>
        {editable && <div className="flex flex-wrap gap-2"><button className="btn-ghost" disabled={saving || selected === 0} onClick={() => move(-1)}>Move up</button><button className="btn-ghost" disabled={saving || selected === scenes.length - 1} onClick={() => move(1)}>Move down</button><button className="btn-ghost" disabled={saving || scenes.length >= 80} onClick={duplicate}><Copy size={14} /> Duplicate scene</button><button className="btn-ghost" disabled={saving || scenes.length <= 1} onClick={() => { if (confirm("Delete this scene?")) { applyScenes(scenes.filter((_, i) => i !== selected)); setSelected(Math.max(0, selected - 1)); } }}><Trash2 size={14} /> Delete scene</button></div>}
        {scene.type === "question" && <div className="card p-3 flex flex-wrap gap-3 items-center"><span className="text-xs text-mute">Preview the discussion and answer.</span><button type="button" className="btn-ghost" onClick={() => setPreviewAnswer(!previewAnswer)}>{previewAnswer ? "Hide answer" : "Reveal answer"}</button></div>}
        {scene.type === "map" && <div className="studio-timeline">
          <div className="studio-timeline__head"><div><strong>Motion timeline</strong><p>Select a hero, move the playhead, then drag it to set a position keyframe.</p></div><span>{editTime.toFixed(1)}s / {scene.seconds}s</span></div>
          <div className="flex flex-wrap items-center gap-2"><button type="button" className="btn-ghost" onClick={() => { if (editTime >= scene.seconds) setEditTime(0); setRecordMotion(false); setPreviewPlay(!previewPlay); }}>{previewPlay ? "Pause preview" : "Play preview"}</button>{editable && <button type="button" className={`btn-ghost ${recordMotion ? "edit-tool-active" : ""}`} disabled={saving || mapTool !== "move"} aria-pressed={recordMotion} onClick={() => { if (recordMotion) { setRecordMotion(false); setPreviewPlay(false); } else { if (editTime >= scene.seconds) setEditTime(0); lastRecorded.current = { id: "", time: -1 }; setRecordMotion(true); setPreviewPlay(true); } }}>{recordMotion ? "Stop recording" : "Record movement"}</button>}<button type="button" className="btn-ghost" onClick={() => { setRecordMotion(false); setPreviewPlay(false); setEditTime(0); }}>Start</button><label className="sr-only" htmlFor="motion-playhead">Scene playhead in seconds</label><input id="motion-playhead" className="flex-1 min-w-[120px]" type="range" min={0} max={scene.seconds} step={0.1} value={Math.min(editTime, scene.seconds)} onChange={(e) => { setRecordMotion(false); setPreviewPlay(false); setEditTime(Number(e.target.value)); }} /></div>
          <div className="studio-track studio-track--camera"><span className="studio-track__name"><MapIcon size={18} /> Camera</span><div className="studio-track__rail"><span className="studio-track__line" />{(scene.cameraFrames ?? []).filter((f) => f.time <= scene.seconds).map((f) => <button type="button" key={f.time} className="studio-key studio-key--camera" style={{ left: `${f.time / scene.seconds * 100}%` }} aria-label={`Camera keyframe at ${f.time} seconds`} onClick={() => { setRecordMotion(false); setPreviewPlay(false); setEditTime(f.time); }} />)}</div></div>
          {(scene.captions ?? []).length > 0 && <div className="studio-track studio-track--caption"><span className="studio-track__name">Captions</span><div className="studio-track__rail"><span className="studio-track__line" />{(scene.captions ?? []).filter((c) => c.start < scene.seconds).map((c, i) => <button type="button" key={c.id} className="studio-caption-bar" style={{ left: `${c.start / scene.seconds * 100}%`, width: `${(Math.min(scene.seconds, c.end) - c.start) / scene.seconds * 100}%` }} title={c.text || `Caption ${i + 1}`} aria-label={`Caption ${i + 1} at ${c.start} seconds`} onClick={() => { setRecordMotion(false); setPreviewPlay(false); setEditTime(c.start); }} />)}</div></div>}
          {editable && camera && <div className="studio-camera"><div><strong>Camera keyframe</strong><p>Change the values to set a keyframe at the playhead. The camera moves smoothly between them.</p></div><label>Zoom<input type="number" className="input" min={1} max={3} step={0.1} value={Number(camera.zoom.toFixed(2))} disabled={saving || previewPlay} onChange={(e) => update({ cameraFrames: setCameraKeyframe(scene, editTime, { ...camera, zoom: Number(e.target.value) }) })} /></label><label>Horizontal<input type="number" className="input" min={-50} max={50} step={1} value={Math.round(camera.x)} disabled={saving || previewPlay} onChange={(e) => update({ cameraFrames: setCameraKeyframe(scene, editTime, { ...camera, x: Number(e.target.value) }) })} /></label><label>Vertical<input type="number" className="input" min={-50} max={50} step={1} value={Math.round(camera.y)} disabled={saving || previewPlay} onChange={(e) => update({ cameraFrames: setCameraKeyframe(scene, editTime, { ...camera, y: Number(e.target.value) }) })} /></label><button type="button" className="btn-ghost" disabled={saving || previewPlay || !(scene.cameraFrames ?? []).some((f) => Math.abs(f.time - editTime) < .051)} onClick={() => update({ cameraFrames: (scene.cameraFrames ?? []).filter((f) => Math.abs(f.time - editTime) >= .051) })}>Remove camera keyframe</button></div>}
          {!scene.tokens.length && <p className="text-xs text-mute">Place a hero on the map to start animating.</p>}
          {scene.tokens.map((token) => <div className={`studio-track ${activeToken === token.id ? "studio-track--selected" : ""}`} key={token.id}><button type="button" className="studio-track__name" onClick={() => setActiveToken(token.id)}><HeroImg name={token.hero} size={24} /><span>{token.label || token.hero}</span></button><div className="studio-track__rail"><span className="studio-track__line" /><button type="button" className="studio-key" style={{ left: "0%" }} aria-label={`${token.hero} start position`} onClick={() => { setPreviewPlay(false); setActiveToken(token.id); setEditTime(0); }} />{(token.keyframes ?? []).filter((f) => f.time <= scene.seconds).map((f) => <button type="button" key={f.time} className="studio-key" style={{ left: `${Math.min(100, f.time / scene.seconds * 100)}%` }} aria-label={`${token.hero} keyframe at ${f.time} seconds`} onClick={() => { setPreviewPlay(false); setActiveToken(token.id); setEditTime(f.time); }} />)}</div></div>)}
          {activeToken && scene.tokens.find((t) => t.id === activeToken) && (() => { const token = scene.tokens.find((t) => t.id === activeToken)!; const appearance = tokenStyleAt(token, editTime); return <><div className="studio-track studio-track--appearance"><span className="studio-track__name">{token.label || token.hero} · look</span><div className="studio-track__rail"><span className="studio-track__line" />{(token.styleFrames ?? []).filter((f) => f.time <= scene.seconds).map((f) => <button type="button" key={f.time} className="studio-key studio-key--appearance" style={{ left: `${f.time / scene.seconds * 100}%` }} aria-label={`${token.hero} appearance keyframe at ${f.time} seconds`} onClick={() => { setRecordMotion(false); setPreviewPlay(false); setEditTime(f.time); }} />)}</div></div>
            {editable && <div className="studio-presets"><div><strong>Animation presets</strong><p>Creates editable appearance keyframes at the playhead; position stays untouched.</p></div><select aria-label="Hero animation preset" className="input" value={appearanceChoice} disabled={saving || previewPlay} onChange={(e) => setAppearanceChoice(e.target.value as AppearancePreset)}><option value="fade-in">Fade in</option><option value="pulse">Pulse</option><option value="spin-in">Spin in</option></select><button type="button" className="btn-ghost" disabled={saving || previewPlay || Math.floor(scene.seconds * 10) - Math.round(editTime * 10) < 2} onClick={() => { const from = Math.round(editTime * 10) / 10; const end = Math.min(scene.seconds, Math.round((from + 1.6) * 10) / 10); if ((token.styleFrames ?? []).some((f) => f.time >= from && f.time <= end) && !confirm("Replace appearance keyframes in this preset's time range? Other keyframes will stay.")) return; update({ tokens: scene.tokens.map((v) => v.id === token.id ? appearancePreset(v, appearanceChoice, from, scene.seconds) : v) }); }}>Apply preset</button></div>}
            {editable && <div className="studio-camera studio-appearance"><div><strong>Hero appearance</strong><p>Set size, rotation and opacity at the playhead to animate them separately from position.</p></div><label>Size<input type="number" className="input" min={0.3} max={3} step={0.1} value={Number(appearance.scale.toFixed(2))} disabled={saving || previewPlay} onChange={(e) => update({ tokens: scene.tokens.map((v) => v.id === token.id ? setTokenStyleKeyframe(v, editTime, { ...appearance, scale: Number(e.target.value) }) : v) })} /></label><label>Angle<input type="number" className="input" min={-180} max={180} step={5} value={Math.round(appearance.rotation)} disabled={saving || previewPlay} onChange={(e) => update({ tokens: scene.tokens.map((v) => v.id === token.id ? setTokenStyleKeyframe(v, editTime, { ...appearance, rotation: Number(e.target.value) }) : v) })} /></label><label>Opacity<input type="number" className="input" min={0} max={1} step={0.1} value={Number(appearance.opacity.toFixed(2))} disabled={saving || previewPlay} onChange={(e) => update({ tokens: scene.tokens.map((v) => v.id === token.id ? setTokenStyleKeyframe(v, editTime, { ...appearance, opacity: Number(e.target.value) }) : v) })} /></label><button type="button" className="btn-ghost" disabled={saving || previewPlay || !(token.styleFrames ?? []).some((f) => Math.abs(f.time - editTime) < .051)} onClick={() => update({ tokens: scene.tokens.map((v) => v.id === token.id ? { ...v, styleFrames: (v.styleFrames ?? []).filter((f) => Math.abs(f.time - editTime) >= .051) } : v) })}>Remove appearance keyframe</button></div>}</>; })()}
          {editable && activeToken && <div className="flex flex-wrap gap-2"><button type="button" className="btn-ghost" disabled={saving || previewPlay} onClick={() => { const token = scene.tokens.find((t) => t.id === activeToken); if (token) { const p = tokenAt(token, editTime); update({ tokens: scene.tokens.map((v) => v.id === token.id ? setTokenKeyframe(v, Math.min(scene.seconds, editTime), p.x, p.y) : v) }); } }}>Add keyframe here</button><button type="button" className="btn-ghost" disabled={saving || previewPlay || editTime < .1 || !scene.tokens.find((t) => t.id === activeToken)?.keyframes?.some((f) => Math.abs(f.time - editTime) < .051)} onClick={() => update({ tokens: scene.tokens.map((v) => v.id === activeToken ? removeTokenKeyframe(v, Math.round(editTime * 10) / 10) : v) })}>Remove keyframe</button></div>}
          <p className="text-xs text-mute">Record movement samples a dragged hero every half second while the playhead runs. Record another hero in a separate pass. Position is animated between keyframes. The starting position is at zero. Existing unkeyed map scenes still animate between consecutive scenes during playback.</p>
        </div>}
      </main>}
      {scene && <fieldset disabled={!editable || saving} className="card p-3 space-y-3 min-w-0"><h2 className="font-bold">Scene details</h2>
        {scene.type !== "roadmap" && <label className="edit-label">Roadmap step<select className="input" value={scene.stepGroup ?? ""} onChange={(e) => update({ stepGroup: e.target.value })}><option value="">No step</option>{scene.stepGroup && !stepOptions.includes(scene.stepGroup) && <option value={scene.stepGroup}>{scene.stepGroup} (not in roadmap)</option>}{stepOptions.map((step, i) => <option key={i} value={step}>{i + 1}. {step}</option>)}</select><small>Scenes play in the order on the left. Add several scenes to the same step.</small></label>}
        <label className="edit-label">Title<input className="input" maxLength={160} value={scene.title} onChange={(e) => update({ title: e.target.value })} /></label>
        <label className="edit-label">Narration<textarea className="input min-h-[90px]" maxLength={1500} value={scene.narration} onChange={(e) => update({ narration: e.target.value })} placeholder="What should the team hear?" /></label>
        <div className="studio-caption-editor"><div className="flex flex-wrap justify-between items-center gap-2"><strong>Timed captions</strong><button type="button" className="btn-ghost" disabled={(scene.captions ?? []).length >= 30} onClick={() => update({ captions: [...(scene.captions ?? []), { id: uid(), start: 0, end: Math.min(4, scene.seconds), text: "" }] })}><Plus size={14} /> Add caption</button></div><p className="text-xs text-mute">Optional. Captions appear only during their start–end times. Without them, the narration text is shown for the whole scene.</p>
          {(scene.captions ?? []).map((caption, i) => <div className="studio-caption-row" key={caption.id}><div className="flex items-center justify-between"><b>Caption {i + 1}</b><button type="button" className="btn-ghost" aria-label={`Remove caption ${i + 1}`} onClick={() => update({ captions: (scene.captions ?? []).filter((c) => c.id !== caption.id) })}><X size={13} /></button></div><label className="edit-label">Text<textarea className="input" maxLength={500} value={caption.text} onChange={(e) => update({ captions: (scene.captions ?? []).map((c) => c.id === caption.id ? { ...c, text: e.target.value } : c) })} /></label><div className="grid grid-cols-2 gap-2"><label className="edit-label">Start, seconds<input className="input" type="number" min={0} max={119.9} step={0.1} value={caption.start} onChange={(e) => { const start = Math.max(0, Math.min(119.9, Number(e.target.value) || 0)); update({ captions: (scene.captions ?? []).map((c) => c.id === caption.id ? { ...c, start, end: Math.max(c.end, Math.round((start + .1) * 10) / 10) } : c) }); }} /></label><label className="edit-label">End, seconds<input className="input" type="number" min={0.1} max={120} step={0.1} value={caption.end} onChange={(e) => { const end = Math.min(120, Math.max(caption.start + .1, Number(e.target.value) || 0)); update({ captions: (scene.captions ?? []).map((c) => c.id === caption.id ? { ...c, end: Math.round(end * 10) / 10 } : c) }); }} /></label></div>{caption.end > scene.seconds && <small className="text-amber">This caption extends beyond the scene.</small>}</div>)}
        </div>
        <label className="edit-label">Seconds on screen<input className="input" type="number" min={3} max={120} value={scene.seconds} onChange={(e) => update({ seconds: Math.max(3, Math.min(120, Number(e.target.value) || 3)) })} /></label>
        {scene.type === "map" && (scene.tokens.some((t) => [...(t.keyframes ?? []), ...(t.styleFrames ?? [])].some((f) => f.time > scene.seconds)) || (scene.cameraFrames ?? []).some((f) => f.time > scene.seconds)) && <p className="text-amber text-xs">Some keyframes are beyond this duration and will not play. Increase the duration to bring them back.</p>}
        {scene.type === "roadmap" && <><label className="edit-label">Roadmap steps, one per line<textarea className="input min-h-[100px]" maxLength={500} value={scene.steps} onChange={(e) => update({ steps: e.target.value })} /></label><label className="edit-label">Current step<input className="input" type="number" min={1} max={Math.max(1, scene.steps.split("\n").filter(Boolean).length)} value={scene.active + 1} onChange={(e) => update({ active: Math.max(0, Math.min(scene.steps.split("\n").filter(Boolean).length - 1, (Number(e.target.value) || 1) - 1)) })} /></label></>}
        {scene.type === "roadmap" && <div className="edit-road-controls">{scene.steps.split("\n").filter((s) => s.trim()).length > 8 && <p role="alert" className="text-amber text-xs">Only the first eight steps appear. Remove extra lines to include them in a different roadmap scene.</p>}<p className="text-xs text-mute">Drag the numbered points on the preview. Choose how each line enters its point.</p>{roadmapNodes(scene).map((node, i) => i > 0 && <label className="edit-label" key={i}>Line to step {i + 1}<select className="input" value={node.curve} onChange={(e) => { const nodes = roadmapNodes(scene); nodes[i] = { ...nodes[i], curve: e.target.value as RoadNode["curve"] }; update({ roadNodes: nodes }); }}><option value="straight">Straight</option><option value="up">Curve up</option><option value="down">Curve down</option></select></label>)}
          <button type="button" className="btn-ghost w-full" disabled={scenes.length >= 80 || scene.active >= roadmapSteps(scene).length - 1} onClick={() => { const next = copyScene(scene); next.active = scene.active + 1; next.stepGroup = roadmapSteps(scene)[next.active] || ""; applyScenes((all) => [...all.slice(0, selected + 1), next, ...all.slice(selected + 1)]); setSelected(selected + 1); }}><Route size={14} /> Add next step scene</button></div>}
        {scene.type === "draft" && <div className="space-y-2"><p className="text-xs text-mute">Add actions in the order they happen. They appear one by one during playback.</p><div className="edit-label">Choose a hero<HeroPickerModal heroes={heroes} value={draftHero} onChange={setDraftHero} /></div><div className="grid grid-cols-2 gap-2"><label className="edit-label">Side<select className="input" value={draftSide} onChange={(e) => setDraftSide(e.target.value === "enemy" ? "enemy" : "ours")}><option value="ours">Our team</option><option value="enemy">Enemy</option></select></label><label className="edit-label">Action<select className="input" value={draftAction} onChange={(e) => setDraftAction(e.target.value === "ban" ? "ban" : "pick")}><option value="pick">Pick</option><option value="ban">Ban</option></select></label></div><button type="button" className="btn-ghost w-full" disabled={!draftHero || (scene.draft ?? []).length >= 20} onClick={() => { const hero = heroes.find((h) => h.id === draftHero); if (hero) { update({ draft: [...(scene.draft ?? []), { id: uid(), hero: hero.name, side: draftSide, action: draftAction }] }); setDraftHero(""); } }}><Plus size={14} /> Add draft action</button>
          {(scene.draft ?? []).map((a, i, list) => <div key={a.id} className="edit-draft-action"><span className="edit-draft-action__number">{i + 1}</span><HeroImg name={a.hero} size={30} /><span className="min-w-0 flex-1 truncate">{a.side === "ours" ? "Our" : "Enemy"} {a.action} · {a.hero}</span><button type="button" disabled={i === 0} aria-label="Move action up" onClick={() => { const next = [...list]; [next[i - 1], next[i]] = [next[i], next[i - 1]]; update({ draft: next }); }}><ArrowUp size={14} /></button><button type="button" disabled={i === list.length - 1} aria-label="Move action down" onClick={() => { const next = [...list]; [next[i + 1], next[i]] = [next[i], next[i + 1]]; update({ draft: next }); }}><ArrowDown size={14} /></button><button type="button" aria-label={`Remove ${a.hero}`} onClick={() => update({ draft: list.filter((x) => x.id !== a.id) })}><X size={14} /></button></div>)}
        </div>}
        {scene.type === "question" && <><label className="edit-label">Question or scenario<textarea className="input min-h-[100px]" maxLength={3000} value={scene.body ?? ""} onChange={(e) => update({ body: e.target.value })} placeholder="Ask the team what they would do…" /></label><label className="edit-label">Suggested answer<textarea className="input min-h-[100px]" maxLength={2000} value={scene.answer ?? ""} onChange={(e) => update({ answer: e.target.value })} placeholder="Reveal your explanation when the discussion is done." /></label><p className="text-xs text-mute">Playback pauses at this scene for discussion. The presenter chooses when to reveal the answer and continue.</p></>}
        {scene.type === "text" && <><label className="edit-label">Lesson text<textarea className="input min-h-[120px]" maxLength={3000} value={scene.body ?? ""} onChange={(e) => update({ body: e.target.value })} placeholder="Explain your lesson…" /></label><label className="edit-label">Text entrance<select className="input" value={scene.textEffect ?? "rise"} onChange={(e) => update({ textEffect: e.target.value as "rise" | "fade" | "typewriter" })}><option value="rise">Rise</option><option value="fade">Fade</option><option value="typewriter">Typewriter</option></select></label></>}
        {scene.type === "hero" && <div className="edit-label">Choose the hero<HeroPickerModal heroes={heroes} value={heroId} onChange={(v) => update({ hero: heroes.find((h) => h.id === v)?.name ?? "" })} /></div>}
        {scene.type === "map" && <div className="space-y-2"><div className="edit-map-tools"><p className="font-bold text-xs">Map tools</p><div className="flex gap-2"><button type="button" className={`btn-ghost ${mapTool === "move" ? "edit-tool-active" : ""}`} aria-pressed={mapTool === "move"} onClick={() => setMapTool("move")}>Move heroes</button><button type="button" className={`btn-ghost ${mapTool === "arrow" ? "edit-tool-active" : ""}`} aria-pressed={mapTool === "arrow"} onClick={() => setMapTool("arrow")}>Draw arrow</button></div>{mapTool === "arrow" && <><label className="edit-label">Arrow shape<select className="input" value={arrowCurve} onChange={(e) => setArrowCurve(e.target.value as RoadCurve)}><option value="straight">Straight</option><option value="up">Curve up</option><option value="down">Curve down</option></select></label><p className="text-xs text-mute">Drag on empty map space from start to destination.</p></>}{(scene.arrows ?? []).map((arrow, i) => <div key={arrow.id} className="flex items-center justify-between text-xs"><span>Arrow {i + 1} · {arrow.curve}</span><button type="button" className="btn-ghost" aria-label={`Remove arrow ${i + 1}`} onClick={() => update({ arrows: (scene.arrows ?? []).filter((a) => a.id !== arrow.id) })}><X size={13} /></button></div>)}</div><div className="edit-map-tools"><p className="font-bold text-xs">Tactical zones</p><p className="text-xs text-mute">Mark danger, vision or an objective. Drag the centre dot to position it.</p><label className="edit-label">Zone type<select className="input" value={zoneKind} onChange={(e) => setZoneKind(e.target.value as TacticalZone["kind"])}><option value="danger">Danger</option><option value="vision">Vision</option><option value="objective">Objective</option></select></label><button type="button" className="btn-ghost w-full" disabled={(scene.zones ?? []).length >= 20} onClick={() => { const kind = zoneKind; update({ zones: [...(scene.zones ?? []), { id: uid(), kind, x: 50, y: 50, radius: 12, label: kind === "danger" ? "Danger" : kind === "vision" ? "Vision" : "Objective" }] }); }}><Plus size={14} /> Add zone</button>{(scene.zones ?? []).map((zone, i) => <div className="edit-zone-settings" key={zone.id}><div className="flex items-center justify-between"><b>{zone.kind} {i + 1}</b><button className="btn-ghost" type="button" aria-label={`Remove zone ${i + 1}`} onClick={() => update({ zones: (scene.zones ?? []).filter((z) => z.id !== zone.id) })}><X size={13} /></button></div><label className="edit-label">Label<input className="input" maxLength={40} value={zone.label} onChange={(e) => update({ zones: (scene.zones ?? []).map((z) => z.id === zone.id ? { ...z, label: e.target.value } : z) })} /></label><label className="edit-label">Radius<input className="input" type="number" min={2} max={45} value={zone.radius} onChange={(e) => update({ zones: (scene.zones ?? []).map((z) => z.id === zone.id ? { ...z, radius: Math.max(2, Math.min(45, Number(e.target.value) || 2)) } : z) })} /></label></div>)}</div><div className="edit-label">Add a hero<HeroPickerModal heroes={heroes} value={tokenHero} onChange={setTokenHero} /></div><label className="edit-label">Side<select className="input" value={side} onChange={(e) => setSide(e.target.value === "enemy" ? "enemy" : "ours")}><option value="ours">Our team</option><option value="enemy">Enemy team</option></select></label>
          <button className="btn-ghost w-full" disabled={!chosenHero || scene.tokens.length >= 20} onClick={() => { if (chosenHero) { update({ tokens: [...scene.tokens, { id: uid(), hero: chosenHero.name, label: chosenHero.name, team: side, x: 50, y: 50 }] }); setTokenHero(""); } }}><Plus size={14} /> Place hero</button>
          {scene.tokens.map((t) => <div className="flex gap-2 items-center" key={t.id}><HeroImg name={t.hero} size={28} /><input className="input min-w-0 flex-1" maxLength={30} aria-label={`${t.hero} marker label`} value={t.label} onChange={(e) => update({ tokens: scene.tokens.map((v) => v.id === t.id ? { ...v, label: e.target.value } : v) })} /><button className="btn-ghost" aria-label={`Remove ${t.hero}`} onClick={() => update({ tokens: scene.tokens.filter((v) => v.id !== t.id) })}><X size={14} /></button></div>)}
        </div>}
      </fieldset>}
    </div>
    {playing && createPortal(<EditPlayer scenes={scenes} title={title} onExit={() => setPlaying(false)} />, document.body)}
  </div>;
}

function RevealArt({ name }: { name: string }) {
  const sources = [heroArt(name), heroOfficial(name, "smallmap")].filter(Boolean);
  const [index, setIndex] = useState(0);
  return sources[index] ? <img key={name} className="edit-reveal-art" src={sources[index]} alt="" onError={() => setIndex((i) => i + 1)} /> : null;
}
function EditCanvas({ scene, editable = false, onTokens, onRoadNodes, paused = false, time, activeToken, onSelectToken, onMoveToken, mapTool = "move", arrowCurve = "straight", onAddArrow, onMoveZone, playbackTime, answerVisible = false }: { scene: EditScene; editable?: boolean; onTokens?: (tokens: EditToken[]) => void; onRoadNodes?: (nodes: RoadNode[]) => void; paused?: boolean; time?: number; activeToken?: string | null; onSelectToken?: (id: string) => void; onMoveToken?: (id: string, x: number, y: number) => void; mapTool?: "move" | "arrow"; arrowCurve?: RoadCurve; onAddArrow?: (arrow: MapArrow) => void; onMoveZone?: (id: string, x: number, y: number) => void; playbackTime?: number; answerVisible?: boolean }) {
  const mapRef = useRef<HTMLDivElement>(null);
  const [drawing, setDrawing] = useState<MapArrow | null>(null);
  const coords = (e: PointerEvent) => { const r = mapRef.current?.getBoundingClientRect(); return r && r.width && r.height ? { x: position((e.clientX - r.left) / r.width * 100), y: position((e.clientY - r.top) / r.height * 100) } : null; };
  const moveToken = (id: string, x: number, y: number) => { if (onMoveToken) onMoveToken(id, x, y); else onTokens?.(scene.tokens.map((t) => t.id === id ? { ...t, x: position(x), y: position(y) } : t)); };
  const drag = (e: PointerEvent<HTMLButtonElement>, token: EditToken) => {
    if (!editable || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const r = mapRef.current?.getBoundingClientRect();
    if (r && r.width && r.height) moveToken(token.id, (e.clientX - r.left) / r.width * 100, (e.clientY - r.top) / r.height * 100);
  };
  if (scene.type === "map") return <div className="edit-map-stage"><div className="edit-map-title">{scene.title}</div><div className={`edit-map ${editable && mapTool === "arrow" ? "edit-map--draw" : ""}`} style={time !== undefined ? { transform: `translate(${cameraAt(scene, time).x}%, ${cameraAt(scene, time).y}%) scale(${cameraAt(scene, time).zoom})` } : undefined} ref={mapRef} onPointerDown={(e) => { if (!editable || mapTool !== "arrow" || e.target !== e.currentTarget && !(e.target instanceof HTMLImageElement)) return; const p = coords(e); if (p) { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); setDrawing({ id: uid(), x1: p.x, y1: p.y, x2: p.x, y2: p.y, curve: arrowCurve }); } }} onPointerMove={(e) => { if (!drawing || !e.currentTarget.hasPointerCapture(e.pointerId)) return; const p = coords(e); if (p) setDrawing({ ...drawing, x2: p.x, y2: p.y }); }} onPointerUp={(e) => { if (!drawing) return; const p = coords(e); if (p && Math.hypot(p.x - drawing.x1, p.y - drawing.y1) > 2 && (scene.arrows ?? []).length < 30) onAddArrow?.({ ...drawing, x2: p.x, y2: p.y }); setDrawing(null); }} onPointerCancel={() => setDrawing(null)}>
    <img src="/maps/strategy-minimap.png" alt="Strategy minimap" draggable={false} />
    {(scene.zones ?? []).map((z) => <div className={`tactical-zone tactical-zone--${z.kind}`} key={z.id} style={{ left: `${z.x}%`, top: `${z.y}%`, width: `${z.radius * 2}%` }}><div className="tactical-zone__ring" /><span className="tactical-zone__label">{z.label}</span>{editable && mapTool === "move" && <button type="button" className="tactical-zone__handle" aria-label={`Move ${z.label || z.kind} zone, drag or use arrow keys`} onPointerDown={(e) => { e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId); e.preventDefault(); }} onPointerMove={(e) => { if (!e.currentTarget.hasPointerCapture(e.pointerId)) return; const p = coords(e); if (p) onMoveZone?.(z.id, p.x, p.y); }} onKeyDown={(e) => { const dirs: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }; const d = dirs[e.key]; if (d) { e.preventDefault(); onMoveZone?.(z.id, position(z.x + d[0]), position(z.y + d[1])); } }} />}</div>)}
    <svg className="edit-map-arrows" viewBox="0 0 100 100" aria-hidden="true"><defs><marker id={`arrow-${scene.id}`} markerWidth="5" markerHeight="5" refX="4" refY="2.5" orient="auto" markerUnits="userSpaceOnUse"><path d="M0 0 L5 2.5 L0 5 Z" fill="#ffd071" /></marker></defs>{[...(scene.arrows ?? []), ...(drawing ? [drawing] : [])].map((a) => <path key={a.id} d={arrowPath(a)} markerEnd={`url(#arrow-${scene.id})`} />)}</svg>
    {scene.tokens.map((original) => { const t = time === undefined ? original : tokenAt(original, time); const appearance = tokenStyleAt(original, time ?? 0); return <button type="button" key={t.id} className={`edit-marker edit-marker--${t.team} ${editable ? "edit-marker--drag" : ""} ${time !== undefined ? "edit-marker--timed" : ""} ${activeToken === t.id ? "edit-marker--selected" : ""}`} style={{ left: `${position(t.x)}%`, top: `${position(t.y)}%`, opacity: editable && appearance.opacity < .2 ? .2 : appearance.opacity, transform: `translate(-50%, -50%) rotate(${appearance.rotation}deg) scale(${appearance.scale})` }} aria-label={`${t.label || t.hero}, ${t.team === "ours" ? "our team" : "enemy"}${editable ? ", drag or use arrow keys to move" : ""}`}
      onPointerDown={(e) => { if (editable && mapTool === "move") { onSelectToken?.(t.id); e.currentTarget.setPointerCapture(e.pointerId); e.preventDefault(); } }} onPointerMove={(e) => drag(e, t)}
      onKeyDown={(e) => { if (!editable) return; const delta: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }; const d = delta[e.key]; if (d) { e.preventDefault(); moveToken(t.id, t.x + d[0], t.y + d[1]); } }}>
      <HeroImg name={t.hero} size={42} /><span>{t.label || t.hero}</span></button>; })}
  </div></div>;
  if (scene.type === "hero") return <div className="edit-hero-stage" key={scene.id}><div className="edit-hero-glow" />{scene.hero && <RevealArt key={scene.hero} name={scene.hero} />}<div className="edit-hero-copy"><span className="edits-kicker">Hero spotlight</span><h2>{scene.title || scene.hero || "Choose a hero"}</h2>{scene.hero && <p>{scene.hero}</p>}</div></div>;
  if (scene.type === "question") return <QuestionCanvas scene={scene} revealed={answerVisible} />;
  if (scene.type === "text") return <TextCanvas scene={scene} time={playbackTime} />;
  if (scene.type === "draft") return <DraftCanvas scene={scene} paused={paused} time={playbackTime} />;
  return <RoadCanvas scene={scene} editable={editable} onChange={onRoadNodes} />;
}

function QuestionCanvas({ scene, revealed }: { scene: EditScene; revealed: boolean }) {
  return <div className="studio-question-stage"><div className="studio-question-content"><span className="edits-kicker">Discuss with the team</span><h2>{scene.title || "What would you do?"}</h2><p>{scene.body || "Add a question or scenario in scene details."}</p>{revealed ? <div className="studio-question-answer"><span className="edits-kicker">Coach's explanation</span><p>{scene.answer || "No answer added yet."}</p></div> : <div className="studio-question-prompt">Take a moment to discuss before the reveal.</div>}</div></div>;
}

function TextCanvas({ scene, time }: { scene: EditScene; time?: number }) {
  const text = scene.body || "Add your lesson text in scene details.";
  const effect = scene.textEffect ?? "rise";
  const calm = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const progress = time === undefined || calm ? 1 : Math.max(0, Math.min(1, time / .8));
  return <div className="studio-text-stage"><div className="studio-text-orb" aria-hidden="true" /><div className="studio-text-content" style={{ opacity: progress, transform: effect === "rise" ? `translateY(${(1 - progress) * 20}px)` : undefined }}><span className="edits-kicker">The lesson</span><h2>{scene.title || "Key lesson"}</h2><div className="studio-text-rule" /><p>{effect === "typewriter" && time !== undefined && !calm ? revealedText(text, time, Math.min(3, Math.max(1, scene.seconds * .4))) : text}</p></div></div>;
}

function RoadCanvas({ scene, editable, onChange }: { scene: EditScene; editable: boolean; onChange?: (nodes: RoadNode[]) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const steps = roadmapSteps(scene), nodes = roadmapNodes(scene);
  const active = Math.min(Math.max(0, scene.active), Math.max(0, steps.length - 1));
  function move(index: number, x: number, y: number) { const next = [...nodes]; next[index] = { ...next[index], x: position(x), y: position(y) }; onChange?.(next); }
  return <div className="edit-road-stage"><div className="edit-road-copy"><span className="edits-kicker">The game plan · {String(active + 1).padStart(2, "0")}</span><h2>{scene.title || "Our roadmap"}</h2></div>
    <div className="edit-road-board" ref={ref}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">{nodes.slice(1).map((n, i) => <g key={i}><path d={roadPath(nodes[i], n)} className="road-track" vectorEffect="non-scaling-stroke" /><path d={roadPath(nodes[i], n)} className="road-track-dash" vectorEffect="non-scaling-stroke" />{i < active && <path d={roadPath(nodes[i], n)} className="road-track-glow" vectorEffect="non-scaling-stroke" pathLength="100" />}</g>)}</svg>
      {nodes.map((node, i) => <button type="button" key={i} className={`road-node ${i <= active ? "road-node--active" : ""} ${editable ? "road-node--editable" : ""}`} style={{ left: `${node.x}%`, top: `${node.y}%` }} aria-label={`Step ${i + 1}: ${steps[i]}${editable ? ", drag or use arrow keys" : ""}`}
        onPointerDown={(e) => { if (editable) { e.currentTarget.setPointerCapture(e.pointerId); e.preventDefault(); } }} onPointerMove={(e) => { if (!editable || !e.currentTarget.hasPointerCapture(e.pointerId)) return; const r = ref.current?.getBoundingClientRect(); if (r?.width && r.height) move(i, (e.clientX - r.left) / r.width * 100, (e.clientY - r.top) / r.height * 100); }}
        onKeyDown={(e) => { if (!editable) return; const dirs: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }; const d = dirs[e.key]; if (d) { e.preventDefault(); move(i, node.x + d[0], node.y + d[1]); } }}><span>{String(i + 1).padStart(2, "0")}</span><b>{steps[i]}</b></button>)}
    </div><p className="road-footer">{editable ? "Drag points to design your route" : `Step ${active + 1} of ${steps.length}`}</p>
  </div>;
}

function DraftPortrait({ action }: { action: DraftAction }) {
  const [failed, setFailed] = useState(false);
  return action.action === "ban" ? <HeroImg name={action.hero} size={48} /> : <img src={failed ? heroOfficial(action.hero, "smallmap") : heroArt(action.hero)} alt="" onError={() => setFailed(true)} />;
}
function DraftCanvas({ scene, paused, time }: { scene: EditScene; paused: boolean; time?: number }) {
  const actions = scene.draft ?? [];
  return <div className={`edit-draft-stage ${paused ? "edit-draft-stage--paused" : ""}`} key={scene.id}><div className="draft-heading"><span className="edits-kicker">The draft room</span><h2>{scene.title || "The draft"}</h2><p>Every choice shapes the next move.</p></div>
    <div className="draft-teams">{(["ours", "enemy"] as const).map((side) => <section className={`draft-side draft-side--${side}`} key={side}><div className="draft-side-label">{side === "ours" ? <Shield size={16} /> : <Swords size={16} />} {side === "ours" ? "Our team" : "Enemy team"}</div><div className="draft-cards">{actions.map((a, i) => a.side === side && (time === undefined || time >= draftRevealTime(i, actions.length, scene.seconds)) && <div key={a.id} className={`draft-card draft-card--${a.action}`} style={time === undefined ? { animationDelay: `${draftRevealTime(i, actions.length, scene.seconds)}s` } : { animation: "none", opacity: Math.min(1, Math.max(0, (time - draftRevealTime(i, actions.length, scene.seconds)) / .65)), transform: `translateY(${Math.max(0, 1 - (time - draftRevealTime(i, actions.length, scene.seconds)) / .65) * 15}px)` }}><DraftPortrait action={a} /><div className="draft-card-label"><span>{a.action === "ban" ? <CircleSlash2 size={12} /> : <Sparkles size={12} />} {a.action}</span><b>{a.hero}</b></div><span className="draft-card-order">{String(i + 1).padStart(2, "0")}</span></div>)}</div></section>)}</div>
    {!actions.length && <div className="draft-empty">Add picks and bans to build the sequence.</div>}
  </div>;
}

function EditPlayer({ scenes, title, onExit }: { scenes: EditScene[]; title: string; onExit: () => void }) {
  const [index, setIndex] = useState(0);
  const [running, setRunning] = useState(true);
  const [voice, setVoice] = useState(false);
  const [answerVisible, setAnswerVisible] = useState(false);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [voiceURI, setVoiceURI] = useState("");
  const [voiceRate, setVoiceRate] = useState(1);
  const spoken = useRef("");
  const [elapsed, setElapsed] = useState(0);
  const scene = scenes[index];
  const duration = Math.max(3, Math.min(120, scene?.seconds ?? 8));
  useEffect(() => { setAnswerVisible(false); if (scene?.type === "question") setRunning(false); }, [index, scene?.type]);
  useEffect(() => {
    if (!running || !scene) return;
    let frame = 0, previous = performance.now();
    const tick = (now: number) => { const dt = (now - previous) / 1000; previous = now; setElapsed((t) => Math.min(duration, t + dt)); frame = requestAnimationFrame(tick); };
    frame = requestAnimationFrame(tick); return () => cancelAnimationFrame(frame);
  }, [running, index, duration, scene]);
  useEffect(() => {
    if (!running || elapsed < duration) return;
    if (index < scenes.length - 1) { setElapsed(0); setIndex(index + 1); }
    else setRunning(false);
  }, [elapsed, duration, index, running, scenes.length]);
  useEffect(() => {
    if (!("speechSynthesis" in window)) return;
    const synth = window.speechSynthesis;
    const refresh = () => setVoices(synth.getVoices());
    refresh(); synth.addEventListener("voiceschanged", refresh);
    return () => { synth.removeEventListener("voiceschanged", refresh); synth.cancel(); };
  }, []);
  useEffect(() => {
    if (!("speechSynthesis" in window)) return;
    const synth = window.speechSynthesis;
    if (!voice || !scene?.narration) { synth.cancel(); spoken.current = ""; return; }
    const key = JSON.stringify([scene.id, scene.narration, voiceURI, voiceRate]);
    if (spoken.current !== key) {
      synth.cancel(); spoken.current = "";
      if (!running) return;
      const utterance = new SpeechSynthesisUtterance(scene.narration);
      const selected = voices.find((v) => v.voiceURI === voiceURI);
      if (selected) utterance.voice = selected;
      utterance.rate = voiceRate; synth.speak(utterance); spoken.current = key;
    } else if (running) synth.resume();
    else synth.pause();
  }, [voice, running, scene, voiceURI, voiceRate, voices]);
  useEffect(() => { const previous = document.body.style.overflow; document.body.style.overflow = "hidden"; return () => { document.body.style.overflow = previous; }; }, []);
  const exit = () => { if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined); onExit(); };
  useEffect(() => { const key = (e: KeyboardEvent) => { if (e.target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(e.target.tagName)) return; if (e.key === "ArrowRight") { setElapsed(0); setIndex((i) => Math.min(scenes.length - 1, i + 1)); } else if (e.key === "ArrowLeft") { setElapsed(0); setIndex((i) => Math.max(0, i - 1)); } else if (e.key === " ") { e.preventDefault(); setRunning((v) => !v); } else if (e.key === "Escape" && !document.fullscreenElement) onExit(); }; window.addEventListener("keydown", key); return () => window.removeEventListener("keydown", key); }, [onExit, scenes.length]);
  if (!scene) return null;
  return <div className="edit-player" role="dialog" aria-label={`Playing ${title}`} aria-modal="true"><div className="edit-player-canvas"><EditCanvas scene={scene} paused={!running} answerVisible={answerVisible} playbackTime={elapsed} time={scene.type === "map" && (scene.tokens.some((t) => (t.keyframes ?? []).length > 0 || (t.styleFrames ?? []).length > 0) || (scene.cameraFrames ?? []).length > 0) ? elapsed : undefined} />{scene.stepGroup && <div className="edit-player-step"><Route size={14} /> {scene.stepGroup}</div>}{captionsAt(scene, elapsed) && <div className="edit-player-caption">{captionsAt(scene, elapsed)}</div>}</div><div className="edit-player-bar">
    <span className="edit-player-title">{title} · {index + 1}/{scenes.length}</span><button className="btn-ghost" disabled={index === 0} onClick={() => { setElapsed(0); setIndex(index - 1); }}>Previous</button><button className="btn-ghost" onClick={() => { if (!running && elapsed >= duration) { spoken.current = ""; setElapsed(0); setIndex(0); } setRunning(!running); }}>{running ? "Pause" : "Play"}</button><button className="btn-ghost" disabled={index === scenes.length - 1} onClick={() => { setElapsed(0); setIndex(index + 1); }}>Next</button>
    {(scene.type === "map" || scene.type === "draft" || scene.type === "text") && <><label className="sr-only" htmlFor="player-scene-time">Seek scene</label><input id="player-scene-time" aria-label="Seek scene" type="range" min={0} max={duration} step={0.1} value={elapsed} onChange={(e) => { setRunning(false); setElapsed(Number(e.target.value)); }} /><span className="text-xs">{elapsed.toFixed(1)}s</span></>}
    {scene.type === "question" && <button className="btn-primary" onClick={() => setAnswerVisible(!answerVisible)}>{answerVisible ? "Hide answer" : "Reveal answer"}</button>}
    {"speechSynthesis" in window && <><button className="btn-ghost" aria-pressed={voice} onClick={() => setVoice(!voice)}>{voice ? "Voice on" : "Voice off"}</button>{voice && <><label className="sr-only" htmlFor="edit-player-voice">Device voice</label><select id="edit-player-voice" className="input edit-voice-select" value={voiceURI} onChange={(e) => setVoiceURI(e.target.value)}><option value="">Default device voice</option>{voices.map((v) => <option key={v.voiceURI} value={v.voiceURI}>{v.name} · {v.lang}</option>)}</select><label className="edit-voice-rate">Speed <select className="input" value={voiceRate} onChange={(e) => setVoiceRate(Number(e.target.value))}><option value={0.75}>0.75×</option><option value={0.9}>0.9×</option><option value={1}>1×</option><option value={1.15}>1.15×</option><option value={1.3}>1.3×</option></select></label></>}</>}<button className="btn-ghost" onClick={exit}><X size={15} /> Close</button>
  </div></div>;
}
