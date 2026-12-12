import { uid } from "./slides";

export type EditSceneType = "roadmap" | "hero" | "map" | "draft" | "text" | "question";
export interface EditToken { id: string; hero: string; label: string; team: "ours" | "enemy"; x: number; y: number; keyframes?: PositionKeyframe[]; styleFrames?: TokenStyleKeyframe[] }
export type RoadCurve = "straight" | "up" | "down";
export interface RoadNode { x: number; y: number; curve: RoadCurve }
export interface TacticalZone { id: string; kind: "danger" | "vision" | "objective"; x: number; y: number; radius: number; label: string }
export interface SceneCaption { id: string; start: number; end: number; text: string }
export interface TokenStyleKeyframe { time: number; scale: number; rotation: number; opacity: number }
export interface CameraKeyframe { time: number; x: number; y: number; zoom: number }
export interface MapArrow { id: string; x1: number; y1: number; x2: number; y2: number; curve: RoadCurve }
export interface DraftAction { id: string; hero: string; side: "ours" | "enemy"; action: "pick" | "ban" }
export interface EditScene { id: string; type: EditSceneType; title: string; narration: string; seconds: number; hero: string; steps: string; active: number; tokens: EditToken[]; stepGroup?: string; roadNodes?: RoadNode[]; draft?: DraftAction[]; arrows?: MapArrow[]; cameraFrames?: CameraKeyframe[]; captions?: SceneCaption[]; zones?: TacticalZone[]; body?: string; answer?: string; textEffect?: "rise" | "fade" | "typewriter" }
export interface StrategyEditData { kind: "strategy-edit"; chapters: []; scenes: EditScene[] }
export function newEditScene(type: EditSceneType): EditScene {
  return { id: uid(), type, title: type === "roadmap" ? "Our game plan" : type === "hero" ? "Hero reveal" : type === "draft" ? "The draft" : type === "text" ? "Key lesson" : type === "question" ? "What would you do?" : "The next move", narration: "", seconds: 8, hero: "", steps: "Draft\nFirst two minutes\nObjectives\nTeamfights", active: 0, tokens: [], draft: [] };
}
export function copyScene(scene: EditScene): EditScene { return { ...structuredClone(scene), id: uid() }; }
export function editData(scenes: EditScene[]): StrategyEditData { return { kind: "strategy-edit", chapters: [], scenes }; }
export function position(x: number): number { return Math.max(3, Math.min(97, Number.isFinite(x) ? x : 50)); }
export function roadmapSteps(scene: EditScene): string[] { return (scene.steps || "").split("\n").map((s) => s.trim()).filter(Boolean).slice(0, 8); }
export function roadmapNodes(scene: EditScene): RoadNode[] {
  return roadmapSteps(scene).map((_, i, steps) => {
    const saved = scene.roadNodes?.[i];
    return { x: position(saved?.x ?? (steps.length === 1 ? 50 : 10 + i * 80 / (steps.length - 1))), y: position(saved?.y ?? (i % 2 ? 62 : 48)), curve: saved?.curve === "up" || saved?.curve === "down" ? saved.curve : "straight" };
  });
}
export function roadPath(a: RoadNode, b: RoadNode): string {
  if (b.curve === "straight") return `M ${a.x} ${a.y} L ${b.x} ${b.y}`;
  const bend = b.curve === "up" ? -16 : 16;
  return `M ${a.x} ${a.y} Q ${(a.x + b.x) / 2} ${position((a.y + b.y) / 2 + bend)} ${b.x} ${b.y}`;
}

/** Position keyframes are measured in seconds relative to their own map scene. */
export interface PositionKeyframe { time: number; x: number; y: number }
/** The unkeyed token position is always the implicit starting point at zero. */
export function tokenAt(token: EditToken, seconds: number): EditToken {
  const time = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const frames = [{ time: 0, x: token.x, y: token.y }, ...(token.keyframes ?? []).filter((f) => Number.isFinite(f.time) && f.time > 0 && Number.isFinite(f.x) && Number.isFinite(f.y))].sort((a, b) => a.time - b.time);
  let previous = frames[0];
  for (const frame of frames.slice(1)) {
    if (time <= frame.time) {
      const ratio = (time - previous.time) / (frame.time - previous.time);
      return { ...token, x: position(previous.x + (frame.x - previous.x) * ratio), y: position(previous.y + (frame.y - previous.y) * ratio) };
    }
    previous = frame;
  }
  return { ...token, x: position(previous.x), y: position(previous.y) };
}
/** Upsert a keyframe without modifying the source object. Zero edits the starting position. */
export function setTokenKeyframe(token: EditToken, seconds: number, x: number, y: number): EditToken {
  const time = Math.max(0, Math.round(seconds * 10) / 10);
  if (time === 0) return { ...token, x: position(x), y: position(y) };
  const keyframes = [...(token.keyframes ?? []).filter((f) => Math.abs(f.time - time) > .001), { time, x: position(x), y: position(y) }].sort((a, b) => a.time - b.time);
  return { ...token, keyframes };
}
export function removeTokenKeyframe(token: EditToken, seconds: number): EditToken {
  return { ...token, keyframes: (token.keyframes ?? []).filter((f) => Math.abs(f.time - seconds) > .001) };
}

export function arrowPath(arrow: MapArrow): string {
  return roadPath({ x: arrow.x1, y: arrow.y1, curve: "straight" }, { x: arrow.x2, y: arrow.y2, curve: arrow.curve });
}

/** Portable project files are deliberately imported as private copies. */
export function exportProject(title: string, scenes: EditScene[]) {
  return { format: "9clover-strategy-edit", version: 1, title, scenes };
}
export function readProject(value: unknown): { title: string; scenes: EditScene[] } {
  const fail = (): never => { throw new Error("Invalid or unsupported strategy project file."); };
  const obj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
  const text = (v: unknown, max: number) => typeof v === "string" && v.length <= max;
  const num = (v: unknown, min: number, max: number) => typeof v === "number" && Number.isFinite(v) && v >= min && v <= max;
  const id = (v: unknown) => typeof v === "string" && /^[\w-]{1,80}$/.test(v);
  if (!obj(value) || value.format !== "9clover-strategy-edit" || value.version !== 1 || !text(value.title, 160) || !(value.title as string).trim() || !Array.isArray(value.scenes) || value.scenes.length < 1 || value.scenes.length > 80) return fail();
  const sceneIds = new Set<string>();
  for (const item of value.scenes) {
    if (!obj(item) || !id(item.id) || sceneIds.has(item.id as string) || !["roadmap", "hero", "map", "draft", "text", "question"].includes(item.type as string) || !text(item.title, 160) || !text(item.narration, 1500) || !num(item.seconds, 3, 120) || !text(item.hero, 100) || !text(item.steps, 500) || !num(item.active, 0, 8) || !Array.isArray(item.tokens) || item.tokens.length > 20) return fail();
    sceneIds.add(item.id as string);
    if (item.answer !== undefined && !text(item.answer, 2000)) return fail();
    if (item.body !== undefined && !text(item.body, 3000)) return fail();
    if (item.textEffect !== undefined && !["rise", "fade", "typewriter"].includes(item.textEffect as string)) return fail();
    if (item.stepGroup !== undefined && !text(item.stepGroup, 160)) return fail();
    const tokenIds = new Set<string>();
    for (const t of item.tokens) {
      if (!obj(t) || !id(t.id) || tokenIds.has(t.id as string) || !text(t.hero, 100) || !text(t.label, 30) || !["ours", "enemy"].includes(t.team as string) || !num(t.x, 0, 100) || !num(t.y, 0, 100)) return fail();
      tokenIds.add(t.id as string);
      if (t.styleFrames !== undefined) {
        if (!Array.isArray(t.styleFrames) || t.styleFrames.length > 1200) return fail();
        const times = new Set<number>();
        for (const f of t.styleFrames) {
          if (!obj(f) || !num(f.time, 0, 120) || !num(f.scale, .3, 3) || !num(f.rotation, -180, 180) || !num(f.opacity, 0, 1) || times.has(f.time as number)) return fail();
          times.add(f.time as number);
        }
      }
      if (t.keyframes !== undefined) {
        if (!Array.isArray(t.keyframes) || t.keyframes.length > 1200) return fail();
        const times = new Set<number>();
        for (const f of t.keyframes) {
          if (!obj(f) || !num(f.time, .1, 120) || !num(f.x, 0, 100) || !num(f.y, 0, 100) || times.has(f.time as number)) return fail();
          times.add(f.time as number);
        }
      }
    }
    if (item.zones !== undefined && (!Array.isArray(item.zones) || item.zones.length > 20 || item.zones.some((z: unknown) => !obj(z) || !id(z.id) || !["danger", "vision", "objective"].includes(z.kind as string) || !num(z.x, 0, 100) || !num(z.y, 0, 100) || !num(z.radius, 2, 45) || !text(z.label, 40)))) return fail();
    if (item.captions !== undefined && (!Array.isArray(item.captions) || item.captions.length > 30 || item.captions.some((c: unknown) => !obj(c) || !id(c.id) || !num(c.start, 0, 120) || !num(c.end, .1, 120) || (c.start as number) >= (c.end as number) || !text(c.text, 500)))) return fail();
    if (item.cameraFrames !== undefined) {
      if (!Array.isArray(item.cameraFrames) || item.cameraFrames.length > 1200) return fail();
      const times = new Set<number>();
      for (const f of item.cameraFrames) {
        if (!obj(f) || !num(f.time, 0, 120) || !num(f.x, -50, 50) || !num(f.y, -50, 50) || !num(f.zoom, 1, 3) || times.has(f.time as number)) return fail();
        times.add(f.time as number);
      }
    }
    if (item.roadNodes !== undefined && (!Array.isArray(item.roadNodes) || item.roadNodes.length > 8 || item.roadNodes.some((n: unknown) => !obj(n) || !num(n.x, 0, 100) || !num(n.y, 0, 100) || !["straight", "up", "down"].includes(n.curve as string)))) return fail();
    if (item.arrows !== undefined && (!Array.isArray(item.arrows) || item.arrows.length > 30 || item.arrows.some((a: unknown) => !obj(a) || !id(a.id) || !num(a.x1, 0, 100) || !num(a.y1, 0, 100) || !num(a.x2, 0, 100) || !num(a.y2, 0, 100) || !["straight", "up", "down"].includes(a.curve as string)))) return fail();
    if (item.draft !== undefined && (!Array.isArray(item.draft) || item.draft.length > 20 || item.draft.some((a: unknown) => !obj(a) || !id(a.id) || !text(a.hero, 100) || !["ours", "enemy"].includes(a.side as string) || !["pick", "ban"].includes(a.action as string)))) return fail();
  }
  // Account conservatively for the backend's JSON escaping of non-ASCII text.
  const serialized = JSON.stringify(value.scenes);
  if (serialized.length + (serialized.match(/[^\x00-\x7f]/g)?.length ?? 0) * 5 > 1_300_000) throw new Error("This project is too large to import.");
  return { title: value.title as string, scenes: value.scenes as EditScene[] };
}

/** Camera coordinates are percentages of the map; zoom is relative to its fitted size. */
export function cameraAt(scene: EditScene, seconds: number): CameraKeyframe {
  const time = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const saved = (scene.cameraFrames ?? []).filter((f) => Number.isFinite(f.time) && f.time >= 0 && Number.isFinite(f.x) && Number.isFinite(f.y) && Number.isFinite(f.zoom)).slice().sort((a, b) => a.time - b.time);
  const frames = saved[0]?.time === 0 ? saved : [{ time: 0, x: 0, y: 0, zoom: 1 }, ...saved];
  let previous = frames[0];
  for (const next of frames.slice(1)) {
    if (time <= next.time) {
      const ratio = (time - previous.time) / (next.time - previous.time);
      return { time, x: previous.x + (next.x - previous.x) * ratio, y: previous.y + (next.y - previous.y) * ratio, zoom: previous.zoom + (next.zoom - previous.zoom) * ratio };
    }
    previous = next;
  }
  return { ...previous, time };
}
export function setCameraKeyframe(scene: EditScene, time: number, camera: Pick<CameraKeyframe, "x" | "y" | "zoom">): CameraKeyframe[] {
  const t = Math.max(0, Math.min(120, Math.round(time * 10) / 10));
  const clamp = (n: number, lo: number, hi: number, fallback: number) => Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : fallback;
  const next = { time: t, x: clamp(camera.x, -50, 50, 0), y: clamp(camera.y, -50, 50, 0), zoom: clamp(camera.zoom, 1, 3, 1) };
  return [...(scene.cameraFrames ?? []).filter((f) => Math.abs(f.time - t) > .001), next].sort((a, b) => a.time - b.time);
}

/** Timed captions override the untimed narration text when at least one is present. */
export function captionsAt(scene: EditScene, time: number): string {
  if (!scene.captions?.length) return scene.narration || "";
  return scene.captions.filter((c) => c.start <= time && time < c.end).map((c) => c.text).filter(Boolean).join("\n");
}
export function draftRevealTime(index: number, count: number, seconds: number): number {
  return .3 + index * Math.min(.8, Math.max(.1, seconds * .65 / Math.max(count, 1)));
}

/** Hero appearance is a separate track from position. */
export function tokenStyleAt(token: EditToken, seconds: number): TokenStyleKeyframe {
  const time = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const saved = (token.styleFrames ?? []).filter((f) => Number.isFinite(f.time) && f.time >= 0 && Number.isFinite(f.scale) && Number.isFinite(f.rotation) && Number.isFinite(f.opacity)).slice().sort((a, b) => a.time - b.time);
  const frames = saved[0]?.time === 0 ? saved : [{ time: 0, scale: 1, rotation: 0, opacity: 1 }, ...saved];
  let previous = frames[0];
  for (const next of frames.slice(1)) {
    if (time <= next.time) {
      const r = (time - previous.time) / (next.time - previous.time);
      return { time, scale: previous.scale + (next.scale - previous.scale) * r, rotation: previous.rotation + (next.rotation - previous.rotation) * r, opacity: previous.opacity + (next.opacity - previous.opacity) * r };
    }
    previous = next;
  }
  return { ...previous, time };
}
export function setTokenStyleKeyframe(token: EditToken, seconds: number, style: Pick<TokenStyleKeyframe, "scale" | "rotation" | "opacity">): EditToken {
  const time = Math.max(0, Math.min(120, Math.round(seconds * 10) / 10));
  const clamp = (n: number, lo: number, hi: number, fallback: number) => Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : fallback;
  const frame = { time, scale: clamp(style.scale, .3, 3, 1), rotation: clamp(style.rotation, -180, 180, 0), opacity: clamp(style.opacity, 0, 1, 1) };
  return { ...token, styleFrames: [...(token.styleFrames ?? []).filter((f) => Math.abs(f.time - time) > .001), frame].sort((a, b) => a.time - b.time) };
}

export type AppearancePreset = "fade-in" | "pulse" | "spin-in";
/** Insert a short, editable set of appearance keyframes without touching position. */
export function appearancePreset(token: EditToken, preset: AppearancePreset, start: number, duration: number): EditToken {
  const startTick = Math.max(0, Math.round(start * 10));
  const endTick = Math.min(Math.floor(duration * 10), startTick + 16);
  if (endTick - startTick < 2) return token;
  const from = startTick / 10, end = endTick / 10;
  const middle = Math.round((startTick + endTick) / 2) / 10;
  const base = tokenStyleAt(token, from);
  let next: EditToken = { ...token, styleFrames: (token.styleFrames ?? []).filter((f) => f.time < from || f.time > end) };
  if (preset === "fade-in") {
    next = setTokenStyleKeyframe(next, from, { ...base, opacity: 0 });
    next = setTokenStyleKeyframe(next, end, base);
  } else if (preset === "pulse") {
    next = setTokenStyleKeyframe(next, from, base);
    next = setTokenStyleKeyframe(next, middle, { ...base, scale: Math.min(3, base.scale * 1.35) });
    next = setTokenStyleKeyframe(next, end, base);
  } else if (preset === "spin-in") {
    next = setTokenStyleKeyframe(next, from, { ...base, scale: Math.max(.3, base.scale * .5), rotation: Math.max(-180, base.rotation - 90), opacity: 0 });
    next = setTokenStyleKeyframe(next, end, base);
  }
  return next;
}

/** Pure text reveal used for seekable typewriter playback. */
export function revealedText(text: string, time: number, duration = 2): string {
  const chars = Array.from(text);
  const ratio = Math.max(0, Math.min(1, (Number.isFinite(time) ? time : 0) / Math.max(.1, duration)));
  return chars.slice(0, Math.floor(chars.length * ratio)).join("");
}

export type StudioTemplate = "roadmap" | "rotation" | "draft";
/** Starter projects are editable examples, not game recommendations. */
export function templateScenes(template: StudioTemplate): EditScene[] {
  const road = newEditScene("roadmap");
  if (template === "rotation") {
    road.steps = "Starting positions\nRotation\nReview";
    const map = newEditScene("map");
    map.title = "Example rotation";
    map.stepGroup = "Starting positions";
    map.tokens = [{ id: uid(), hero: "Tigreal", label: "Our hero", team: "ours", x: 24, y: 75, keyframes: [{ time: 4, x: 50, y: 53 }] }, { id: uid(), hero: "Masha", label: "Enemy hero", team: "enemy", x: 72, y: 24 }];
    const follow = copyScene(road); follow.active = 1; follow.stepGroup = "Rotation";
    const lesson = newEditScene("text"); lesson.title = "What did we learn?"; lesson.body = "Replace this example with your team's plan."; lesson.stepGroup = "Review";
    return [road, map, follow, lesson];
  }
  if (template === "draft") {
    road.steps = "Draft\nHero spotlight\nGame plan";
    const draft = newEditScene("draft"); draft.title = "Example draft"; draft.stepGroup = "Draft";
    draft.draft = [{ id: uid(), hero: "Masha", side: "enemy", action: "ban" }, { id: uid(), hero: "Tigreal", side: "ours", action: "pick" }];
    const spotlight = newEditScene("hero"); spotlight.title = "Hero spotlight"; spotlight.hero = "Tigreal"; spotlight.stepGroup = "Hero spotlight";
    const map = newEditScene("map"); map.title = "Show the plan"; map.stepGroup = "Game plan";
    return [road, draft, spotlight, map];
  }
  return [road];
}
