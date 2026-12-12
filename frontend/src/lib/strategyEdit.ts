import { uid } from "./slides";

export type EditSceneType = "roadmap" | "hero" | "map";
export interface EditToken { id: string; hero: string; label: string; team: "ours" | "enemy"; x: number; y: number }
export interface EditScene { id: string; type: EditSceneType; title: string; narration: string; seconds: number; hero: string; steps: string; active: number; tokens: EditToken[] }
export interface StrategyEditData { kind: "strategy-edit"; chapters: []; scenes: EditScene[] }
export function newEditScene(type: EditSceneType): EditScene {
  return { id: uid(), type, title: type === "roadmap" ? "Our game plan" : type === "hero" ? "Hero reveal" : "The next move", narration: "", seconds: 8, hero: "", steps: "Draft\nFirst two minutes\nObjectives\nTeamfights", active: 0, tokens: [] };
}
export function copyScene(scene: EditScene): EditScene { return { ...structuredClone(scene), id: uid() }; }
export function editData(scenes: EditScene[]): StrategyEditData { return { kind: "strategy-edit", chapters: [], scenes }; }
export function position(x: number): number { return Math.max(3, Math.min(97, Number.isFinite(x) ? x : 50)); }
