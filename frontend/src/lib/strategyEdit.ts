import { uid } from "./slides";

export type EditSceneType = "roadmap" | "hero" | "map" | "draft";
export interface EditToken { id: string; hero: string; label: string; team: "ours" | "enemy"; x: number; y: number; keyframes?: PositionKeyframe[] }
export type RoadCurve = "straight" | "up" | "down";
export interface RoadNode { x: number; y: number; curve: RoadCurve }
export interface MapArrow { id: string; x1: number; y1: number; x2: number; y2: number; curve: RoadCurve }
export interface DraftAction { id: string; hero: string; side: "ours" | "enemy"; action: "pick" | "ban" }
export interface EditScene { id: string; type: EditSceneType; title: string; narration: string; seconds: number; hero: string; steps: string; active: number; tokens: EditToken[]; stepGroup?: string; roadNodes?: RoadNode[]; draft?: DraftAction[]; arrows?: MapArrow[] }
export interface StrategyEditData { kind: "strategy-edit"; chapters: []; scenes: EditScene[] }
export function newEditScene(type: EditSceneType): EditScene {
  return { id: uid(), type, title: type === "roadmap" ? "Our game plan" : type === "hero" ? "Hero reveal" : type === "draft" ? "The draft" : "The next move", narration: "", seconds: 8, hero: "", steps: "Draft\nFirst two minutes\nObjectives\nTeamfights", active: 0, tokens: [], draft: [] };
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
