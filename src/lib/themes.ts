import { HeatmapThemeId } from "@/types/tracker";

export interface HeatmapTheme {
  id: HeatmapThemeId;
  name: string;
  description: string;
  levels: [string, string, string, string, string]; // 0 (empty) -> 4 (max)
  accentHex: string;
}

export const HEATMAP_THEMES: Record<HeatmapThemeId, HeatmapTheme> = {
  "github-green": {
    id: "github-green",
    name: "GitHub Green",
    description: "Classic contribution graph emerald palette",
    levels: [
      "var(--hm-empty)",
      "#0e4429",
      "#006d32",
      "#26a641",
      "#39d353",
    ],
    accentHex: "#39d353",
  },
  "ocean-blue": {
    id: "ocean-blue",
    name: "Ocean Blue",
    description: "Deep arctic to electric cyan gradient",
    levels: [
      "var(--hm-empty)",
      "#0a3069",
      "#0969da",
      "#218bff",
      "#54aeff",
    ],
    accentHex: "#54aeff",
  },
  "amber-fire": {
    id: "amber-fire",
    name: "Amber Fire",
    description: "Warm solar streak intensity",
    levels: [
      "var(--hm-empty)",
      "#5a2d0c",
      "#9a4a0e",
      "#d97706",
      "#fbbf24",
    ],
    accentHex: "#fbbf24",
  },
};
