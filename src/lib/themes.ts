import { HeatmapThemeId } from "@/types/tracker";

export interface HeatmapTheme {
  id: HeatmapThemeId;
  name: string;
  description: string;
  levels: [string, string, string, string, string]; // 0 (empty) -> 4 (max)
  accentHex: string;
}

export const HEATMAP_LEVEL_DEFINITIONS = [
  { level: 0, label: "Level 0", description: "0% · No scheduled habits met" },
  { level: 1, label: "Level 1", description: "1–49% · Started minimum" },
  { level: 2, label: "Level 2", description: "50–99% · Half or more" },
  { level: 3, label: "Level 3", description: "100% · All minimums met" },
  { level: 4, label: "Level 4", description: "100% + Stretch goal hit" },
] as const;

export const HEATMAP_THEMES: Record<HeatmapThemeId, HeatmapTheme> = {
  "github-green": {
    id: "github-green",
    name: "GitHub Green",
    description: "Classic contribution graph emerald palette",
    levels: [
      "var(--hm-empty)",
      "light-dark(#9be9a8, #0e4429)",
      "light-dark(#40c463, #006d32)",
      "light-dark(#30a14e, #26a641)",
      "light-dark(#216e39, #39d353)",
    ],
    accentHex: "#39d353",
  },
  "ocean-blue": {
    id: "ocean-blue",
    name: "Ocean Blue",
    description: "Arctic to deep cobalt gradient",
    levels: [
      "var(--hm-empty)",
      "light-dark(#b6e3ff, #0a3069)",
      "light-dark(#54aeff, #0969da)",
      "light-dark(#0969da, #218bff)",
      "light-dark(#0550ae, #54aeff)",
    ],
    accentHex: "#54aeff",
  },
  "amber-fire": {
    id: "amber-fire",
    name: "Amber Fire",
    description: "Warm solar streak intensity",
    levels: [
      "var(--hm-empty)",
      "light-dark(#fae17d, #5a2d0c)",
      "light-dark(#f2a600, #9a4a0e)",
      "light-dark(#bc4c00, #d97706)",
      "light-dark(#953800, #fbbf24)",
    ],
    accentHex: "#fbbf24",
  },
};
