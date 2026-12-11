import catalog from "./splash-catalog.json";

// Snapshot of Sparkies01/Splash; pinned so names in saved slides stay reproducible.
const revision = "3e8e842e09dc77e5fccc2665389001c935f7b87b";
const normalize = (name: string) => name.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]/g, "");
const entries = catalog as Record<string, string[]>;

export function splashOptions(hero: string | undefined): string[] {
  const folder = Object.keys(entries).find((name) => normalize(name) === normalize(hero ?? ""));
  return folder ? entries[folder] : [];
}

export function slideshowSplash(hero: string | undefined, skin?: string): string {
  const folder = Object.keys(entries).find((name) => normalize(name) === normalize(hero ?? ""));
  if (!folder) return "";
  const files = entries[folder];
  // Old slides have no skin choice; prefer a classic splash where one exists.
  const file = files.includes(skin ?? "") ? skin! : files.find((f) => /classic/i.test(f)) ?? files[0];
  if (!file) return "";
  return `https://raw.githubusercontent.com/Sparkies01/Splash/${revision}/${encodeURIComponent(folder)}/${encodeURIComponent(file)}`;
}
