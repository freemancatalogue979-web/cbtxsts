import { useEffect, useRef, useState, type PointerEvent } from "react";
import { createPortal } from "react-dom";
import { ArrowLeft, Copy, Film, Play, Plus, Save, Trash2, X } from "lucide-react";
import { api } from "../lib/api";
import { navigate } from "../lib/util";
import type { Hero, User } from "../lib/types";
import { type SlideshowSummary, uid } from "../lib/slides";
import { heroArt, heroOfficial } from "../lib/mlbb";
import { slideshowSplash } from "../lib/slideshowSplash";
import { copyScene, editData, newEditScene, position, type EditScene, type EditSceneType, type EditToken } from "../lib/strategyEdit";
import { HeroPickerModal } from "../components/HeroPicker";
import { HeroImg } from "../components/HeroImg";
import { ErrorNote, Spinner } from "../components/ui";
import { enterFullscreen } from "../components/SlideshowPlayer";

type EditRecord = SlideshowSummary & { data: { kind?: string; scenes?: EditScene[] } };
const kinds: { id: EditSceneType; label: string }[] = [{ id: "roadmap", label: "Roadmap" }, { id: "hero", label: "Hero reveal" }, { id: "map", label: "Map play" }];

export function StrategyEditsPage({ parts }: { me: User; parts: string[] }) {
  const id = Number(parts[0]);
  return id > 0 ? <EditEditor key={id} id={id} /> : <EditLibrary />;
}
function EditLibrary() {
  const [items, setItems] = useState<SlideshowSummary[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [title, setTitle] = useState("");
  const [visibility, setVisibility] = useState("team");
  const load = () => api.get<SlideshowSummary[]>("/slideshows").then((r) => setItems(r.filter((e) => e.kind === "strategy-edit"))).catch(setError);
  useEffect(() => { void load(); }, []);
  async function create() {
    if (!title.trim() || busy) return;
    setBusy(true); setError(null);
    try {
      const created = await api.post<EditRecord>("/slideshows", { title: title.trim(), visibility, data: editData([newEditScene("roadmap")]) });
      navigate("edits", created.id);
    } catch (e) { setError(e); setBusy(false); }
  }
  async function remove(item: SlideshowSummary) {
    if (!confirm(`Move “${item.title}” to the trash?`)) return;
    try { await api.del(`/slideshows/${item.id}`); await load(); } catch (e) { setError(e); }
  }
  return <div className="edits-page space-y-5">
    <div className="edits-hero"><div><span className="edits-kicker">The strategy studio</span><h1>Make the plan move.</h1><p>Turn your ideas into roadmaps, hero reveals and animated map plays for the team.</p></div><Film size={50} /></div>
    <div className="card p-4 space-y-3"><h2 className="font-bold">Create an edit</h2><div className="flex flex-wrap gap-2">
      <input className="input flex-1 min-w-[12rem]" aria-label="Edit title" maxLength={160} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Give your edit a name" />
      <select className="input !w-auto" aria-label="Who can see this edit" value={visibility} onChange={(e) => setVisibility(e.target.value)}><option value="team">Whole team</option><option value="private">Only me</option></select>
      <button className="btn-primary" disabled={!title.trim() || busy} onClick={() => void create()}><Plus size={16} /> Create edit</button>
    </div><p className="text-xs text-faint">Team edits are visible to signed-in members. Private edits are only visible to you.</p></div>
    {error != null && <ErrorNote error={error} />}
    {!items ? <Spinner /> : <><h2 className="font-bold text-lg">Your studio</h2>{!items.length && <p className="text-mute">No edits yet. Create one above to start your first lesson.</p>}
      <div className="edits-library">{items.map((e) => <article key={e.id} className="edits-card"><button className="text-left min-w-0 flex-1" onClick={() => navigate("edits", e.id)}><span className="edits-kicker">{e.visibility === "private" ? "Private" : "Team edit"}</span><h3 className="font-bold text-lg break-words">{e.title}</h3><p className="text-xs text-mute">{e.author_name || "Team member"} · Open studio</p></button>{e.can_edit && <button className="btn-ghost" aria-label={`Delete ${e.title}`} onClick={() => void remove(e)}><Trash2 size={15} /></button>}</article>)}</div></>}
  </div>;
}

function EditEditor({ id }: { id: number }) {
  const [record, setRecord] = useState<EditRecord | null>(null);
  const [scenes, setScenes] = useState<EditScene[]>([]);
  const [title, setTitle] = useState("");
  const [selected, setSelected] = useState(0);
  const [heroes, setHeroes] = useState<Hero[]>([]);
  const [err, setErr] = useState<unknown>(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [side, setSide] = useState<"ours" | "enemy">("ours");
  const [tokenHero, setTokenHero] = useState<number | "">("");
  useEffect(() => {
    api.get<EditRecord>(`/slideshows/${id}`).then((r) => {
      if (r.data.kind !== "strategy-edit" || !Array.isArray(r.data.scenes)) throw new Error("This is not a strategy edit.");
      setRecord(r); setScenes(r.data.scenes); setTitle(r.title);
    }).catch(setErr);
    api.get<Hero[]>("/heroes").then(setHeroes).catch(() => setHeroes([]));
  }, [id]);
  useEffect(() => { const onUnload = (e: BeforeUnloadEvent) => { if (dirty) e.preventDefault(); }; window.addEventListener("beforeunload", onUnload); return () => window.removeEventListener("beforeunload", onUnload); }, [dirty]);
  const scene = scenes[selected];
  function update(patch: Partial<EditScene>) { setScenes((all) => all.map((s, i) => i === selected ? { ...s, ...patch } : s)); setDirty(true); }
  function add(type: EditSceneType) { if (scenes.length >= 80) return; setScenes((all) => [...all, newEditScene(type)]); setSelected(scenes.length); setDirty(true); }
  function duplicate() { if (!scene || scenes.length >= 80) return; setScenes((all) => [...all.slice(0, selected + 1), copyScene(scene), ...all.slice(selected + 1)]); setSelected(selected + 1); setDirty(true); }
  function move(dir: number) { const target = selected + dir; if (target < 0 || target >= scenes.length) return; const next = [...scenes]; [next[selected], next[target]] = [next[target], next[selected]]; setScenes(next); setSelected(target); setDirty(true); }
  async function save() {
    if (!record?.can_edit || saving || !title.trim()) return;
    setSaving(true); setErr(null);
    try { const updated = await api.patch<EditRecord>(`/slideshows/${id}`, { title: title.trim(), data: editData(scenes) }); setRecord(updated); setDirty(false); }
    catch (e) { setErr(e); } finally { setSaving(false); }
  }
  function back() { if (!dirty || confirm("You have unsaved changes. Leave without saving?")) navigate("edits"); }
  if (!record) return <div className="space-y-3"><button className="btn-ghost" onClick={back}><ArrowLeft size={16} /> Back</button>{err != null ? <ErrorNote error={err} /> : <Spinner />}</div>;
  const editable = record.can_edit;
  const chosenHero = heroes.find((h) => h.id === tokenHero);
  const heroId = heroes.find((h) => h.name === scene?.hero)?.id ?? "";
  return <div className="edits-page space-y-4">
    <div className="flex flex-wrap gap-2 items-center"><button className="btn-ghost" onClick={back}><ArrowLeft size={15} /> Studio</button>
      <input className="input flex-1 min-w-[10rem] font-bold" aria-label="Edit title" maxLength={160} value={title} disabled={!editable || saving} onChange={(e) => { setTitle(e.target.value); setDirty(true); }} />
      {editable && <button className="btn-ghost" onClick={() => void save()} disabled={!dirty || saving || !title.trim()}><Save size={15} /> {saving ? "Saving…" : dirty ? "Save changes" : "Saved"}</button>}
      <button className="btn-ghost" onClick={() => { if (!navigator.clipboard) { setErr(new Error("Copy the link from your address bar instead.")); return; } void navigator.clipboard.writeText(window.location.href).catch(() => setErr(new Error("Could not copy the link. Copy it from the address bar instead."))); }}><Copy size={15} /> Copy link</button>
      <button className="btn-primary" disabled={!scenes.length} onClick={() => { enterFullscreen(); setPlaying(true); }}><Play size={15} /> Play edit</button>
    </div>
    {err != null && <ErrorNote error={err} />}
    <p className="text-xs text-mute">{editable ? "Save changes before leaving or sharing." : "View only · the creator controls edits."} Team members can open this edit from Strategy edits.</p>
    <div className="edits-workspace">
      <aside className="card p-3 space-y-2"><h2 className="font-bold">Scenes</h2>{scenes.map((s, i) => <button key={s.id} className={`edit-scene-row ${i === selected ? "edit-scene-row--active" : ""}`} onClick={() => setSelected(i)}><span>{String(i + 1).padStart(2, "0")}</span><span className="min-w-0 truncate">{s.title || kinds.find((k) => k.id === s.type)?.label}</span></button>)}
        {editable && <><p className="text-xs text-faint pt-2">Add a scene</p><div className="grid gap-1">{kinds.map((k) => <button key={k.id} className="btn-ghost" disabled={saving || scenes.length >= 80} onClick={() => add(k.id)}><Plus size={13} /> {k.label}</button>)}</div></>}
      </aside>
      {scene && <main className="min-w-0 space-y-3"><div className="edit-preview"><EditCanvas scene={scene} editable={editable && !saving} onTokens={(tokens) => update({ tokens })} /></div>
        {editable && <div className="flex flex-wrap gap-2"><button className="btn-ghost" disabled={saving || selected === 0} onClick={() => move(-1)}>Move up</button><button className="btn-ghost" disabled={saving || selected === scenes.length - 1} onClick={() => move(1)}>Move down</button><button className="btn-ghost" disabled={saving || scenes.length >= 80} onClick={duplicate}><Copy size={14} /> Duplicate scene</button><button className="btn-ghost" disabled={saving || scenes.length <= 1} onClick={() => { if (confirm("Delete this scene?")) { setScenes(scenes.filter((_, i) => i !== selected)); setSelected(Math.max(0, selected - 1)); setDirty(true); } }}><Trash2 size={14} /> Delete scene</button></div>}
        {scene.type === "map" && <p className="text-xs text-mute">Drag the hero markers. Duplicate this map scene, move the same markers, then play: they animate to their new positions. Use the arrow keys when a marker is focused for precise movement.</p>}
      </main>}
      {scene && <fieldset disabled={!editable || saving} className="card p-3 space-y-3 min-w-0"><h2 className="font-bold">Scene details</h2>
        <label className="edit-label">Title<input className="input" maxLength={160} value={scene.title} onChange={(e) => update({ title: e.target.value })} /></label>
        <label className="edit-label">Narration<textarea className="input min-h-[90px]" maxLength={1500} value={scene.narration} onChange={(e) => update({ narration: e.target.value })} placeholder="What should the team hear?" /></label>
        <label className="edit-label">Seconds on screen<input className="input" type="number" min={3} max={120} value={scene.seconds} onChange={(e) => update({ seconds: Math.max(3, Math.min(120, Number(e.target.value) || 3)) })} /></label>
        {scene.type === "roadmap" && <><label className="edit-label">Roadmap steps, one per line<textarea className="input min-h-[100px]" maxLength={500} value={scene.steps} onChange={(e) => update({ steps: e.target.value })} /></label><label className="edit-label">Current step<input className="input" type="number" min={1} max={Math.max(1, scene.steps.split("\n").filter(Boolean).length)} value={scene.active + 1} onChange={(e) => update({ active: Math.max(0, Math.min(scene.steps.split("\n").filter(Boolean).length - 1, (Number(e.target.value) || 1) - 1)) })} /></label></>}
        {scene.type === "hero" && <div className="edit-label">Choose the hero<HeroPickerModal heroes={heroes} value={heroId} onChange={(v) => update({ hero: heroes.find((h) => h.id === v)?.name ?? "" })} /></div>}
        {scene.type === "map" && <div className="space-y-2"><div className="edit-label">Add a hero<HeroPickerModal heroes={heroes} value={tokenHero} onChange={setTokenHero} /></div><label className="edit-label">Side<select className="input" value={side} onChange={(e) => setSide(e.target.value === "enemy" ? "enemy" : "ours")}><option value="ours">Our team</option><option value="enemy">Enemy team</option></select></label>
          <button className="btn-ghost w-full" disabled={!chosenHero || scene.tokens.length >= 20} onClick={() => { if (chosenHero) { update({ tokens: [...scene.tokens, { id: uid(), hero: chosenHero.name, label: chosenHero.name, team: side, x: 50, y: 50 }] }); setTokenHero(""); } }}><Plus size={14} /> Place hero</button>
          {scene.tokens.map((t) => <div className="flex gap-2 items-center" key={t.id}><HeroImg name={t.hero} size={28} /><input className="input min-w-0 flex-1" maxLength={30} aria-label={`${t.hero} marker label`} value={t.label} onChange={(e) => update({ tokens: scene.tokens.map((v) => v.id === t.id ? { ...v, label: e.target.value } : v) })} /><button className="btn-ghost" aria-label={`Remove ${t.hero}`} onClick={() => update({ tokens: scene.tokens.filter((v) => v.id !== t.id) })}><X size={14} /></button></div>)}
        </div>}
      </fieldset>}
    </div>
    {playing && createPortal(<EditPlayer scenes={scenes} title={title} onExit={() => setPlaying(false)} />, document.body)}
  </div>;
}

function RevealArt({ name }: { name: string }) {
  const sources = [slideshowSplash(name), heroArt(name), heroOfficial(name, "smallmap")].filter(Boolean);
  const [index, setIndex] = useState(0);
  return sources[index] ? <img key={name} className="edit-reveal-art" src={sources[index]} alt="" onError={() => setIndex((i) => i + 1)} /> : null;
}
function EditCanvas({ scene, editable = false, onTokens }: { scene: EditScene; editable?: boolean; onTokens?: (tokens: EditToken[]) => void }) {
  const mapRef = useRef<HTMLDivElement>(null);
  const moveToken = (id: string, x: number, y: number) => onTokens?.(scene.tokens.map((t) => t.id === id ? { ...t, x: position(x), y: position(y) } : t));
  const drag = (e: PointerEvent<HTMLButtonElement>, token: EditToken) => {
    if (!editable || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const r = mapRef.current?.getBoundingClientRect();
    if (r && r.width && r.height) moveToken(token.id, (e.clientX - r.left) / r.width * 100, (e.clientY - r.top) / r.height * 100);
  };
  if (scene.type === "map") return <div className="edit-map-stage"><div className="edit-map-title">{scene.title}</div><div className="edit-map" ref={mapRef}>
    <img src="/maps/strategy-minimap.png" alt="Strategy minimap" draggable={false} />
    {scene.tokens.map((t) => <button type="button" key={t.id} className={`edit-marker edit-marker--${t.team} ${editable ? "edit-marker--drag" : ""}`} style={{ left: `${position(t.x)}%`, top: `${position(t.y)}%` }} aria-label={`${t.label || t.hero}, ${t.team === "ours" ? "our team" : "enemy"}${editable ? ", drag or use arrow keys to move" : ""}`}
      onPointerDown={(e) => { if (editable) { e.currentTarget.setPointerCapture(e.pointerId); e.preventDefault(); } }} onPointerMove={(e) => drag(e, t)}
      onKeyDown={(e) => { if (!editable) return; const delta: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }; const d = delta[e.key]; if (d) { e.preventDefault(); moveToken(t.id, t.x + d[0], t.y + d[1]); } }}>
      <HeroImg name={t.hero} size={42} /><span>{t.label || t.hero}</span></button>)}
  </div></div>;
  if (scene.type === "hero") return <div className="edit-hero-stage" key={scene.id}><div className="edit-hero-glow" />{scene.hero && <RevealArt key={scene.hero} name={scene.hero} />}<div className="edit-hero-copy"><span className="edits-kicker">Hero spotlight</span><h2>{scene.title || scene.hero || "Choose a hero"}</h2>{scene.hero && <p>{scene.hero}</p>}</div></div>;
  const steps = scene.steps.split("\n").map((s) => s.trim()).filter(Boolean).slice(0, 8);
  const active = Math.min(Math.max(0, scene.active), Math.max(0, steps.length - 1));
  return <div className="edit-road-stage" key={scene.id}><div className="edit-road-copy"><span className="edits-kicker">The game plan</span><h2>{scene.title || "Our roadmap"}</h2></div><div className="edit-road"><svg viewBox="0 0 1000 120" preserveAspectRatio="none" aria-hidden="true"><path d="M 20 70 C 210 10 270 115 480 68 S 750 15 980 65" className="edit-road-base" /><path d="M 20 70 C 210 10 270 115 480 68 S 750 15 980 65" className="edit-road-lit" pathLength="100" style={{ strokeDasharray: `${steps.length < 2 ? 100 : (active / (steps.length - 1)) * 100} 100` }} /></svg><div className="edit-road-steps">{steps.map((step, i) => <div className={`edit-road-step ${i <= active ? "edit-road-step--active" : ""}`} key={i}><span>{String(i + 1).padStart(2, "0")}</span><b>{step}</b></div>)}</div></div></div>;
}
function EditPlayer({ scenes, title, onExit }: { scenes: EditScene[]; title: string; onExit: () => void }) {
  const [index, setIndex] = useState(0);
  const [running, setRunning] = useState(true);
  const [voice, setVoice] = useState(false);
  const scene = scenes[index];
  useEffect(() => { if (!running || !scene) return; const t = window.setTimeout(() => { if (index < scenes.length - 1) setIndex(index + 1); else setRunning(false); }, Math.max(3, Math.min(120, scene.seconds)) * 1000); return () => clearTimeout(t); }, [running, index, scene, scenes.length]);
  useEffect(() => {
    if (!("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    if (voice && running && scene?.narration) window.speechSynthesis.speak(new SpeechSynthesisUtterance(scene.narration));
    return () => window.speechSynthesis.cancel();
  }, [voice, running, scene]);
  useEffect(() => { const previous = document.body.style.overflow; document.body.style.overflow = "hidden"; return () => { document.body.style.overflow = previous; }; }, []);
  const exit = () => { if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined); onExit(); };
  useEffect(() => { const key = (e: KeyboardEvent) => { if (e.key === "ArrowRight") setIndex((i) => Math.min(scenes.length - 1, i + 1)); else if (e.key === "ArrowLeft") setIndex((i) => Math.max(0, i - 1)); else if (e.key === " ") { e.preventDefault(); setRunning((v) => !v); } else if (e.key === "Escape" && !document.fullscreenElement) onExit(); }; window.addEventListener("keydown", key); return () => window.removeEventListener("keydown", key); }, [onExit, scenes.length]);
  if (!scene) return null;
  return <div className="edit-player" role="dialog" aria-label={`Playing ${title}`} aria-modal="true"><div className="edit-player-canvas"><EditCanvas scene={scene} />{scene.narration && <div className="edit-player-caption">{scene.narration}</div>}</div><div className="edit-player-bar">
    <span className="edit-player-title">{title} · {index + 1}/{scenes.length}</span><button className="btn-ghost" disabled={index === 0} onClick={() => setIndex(index - 1)}>Previous</button><button className="btn-ghost" onClick={() => setRunning(!running)}>{running ? "Pause" : "Play"}</button><button className="btn-ghost" disabled={index === scenes.length - 1} onClick={() => setIndex(index + 1)}>Next</button>
    {"speechSynthesis" in window && <button className="btn-ghost" aria-pressed={voice} onClick={() => setVoice(!voice)}>{voice ? "Voice on" : "Voice off"}</button>}<button className="btn-ghost" onClick={exit}><X size={15} /> Close</button>
  </div></div>;
}
