import { uid } from "./slides";

export type EditSceneType = "roadmap" | "hero" | "map" | "draft";
export interface EditToken { id: string; hero: string; label: string; team: "ours" | "enemy"; x: number; y: number }
export type RoadCurve = "straight" | "up" | "down";
export interface RoadNode { x: number; y: number; curve: RoadCurve }
export interface DraftAction { id: string; hero: string; side: "ours" | "enemy"; action: "pick" | "ban" }
export interface EditScene { id: string; type: EditSceneType; title: string; narration: string; seconds: number; hero: string; steps: string; active: number; tokens: EditToken[]; stepGroup?: string; roadNodes?: RoadNode[]; draft?: DraftAction[] }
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
