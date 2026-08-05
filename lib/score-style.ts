import { THEME } from "@/lib/theme";
import type { ProductAnalysis } from "@/types/food";

/** Keep in sync with `analyzeProduct` label bands in `lib/scoring.ts`. */
export type ScoreBand = ProductAnalysis["overallLabel"];

export type ScorePalette = {
  from: string;
  to: string;
  soft: string;
  softDark: string;
  chip: string;
  chipLight: string;
  chipText: string;
  /** Solid accent for text / bar fills */
  solid: string;
};

export function scoreBand(score: number): ScoreBand {
  if (score >= 80) return "excellent";
  if (score >= 65) return "good";
  if (score >= 40) return "caution";
  return "avoid";
}

export function scoreBandLabel(score: number): string {
  const band = scoreBand(score);
  if (band === "excellent") return "STRONGER MATCH";
  if (band === "good") return "GOOD MATCH";
  if (band === "caution") return "MIXED MATCH";
  return "WEAKER MATCH";
}

/** Shared color language for gauges, badges, and bars. */
export function scorePalette(score: number): ScorePalette {
  const band = scoreBand(score);
  if (band === "excellent") {
    return {
      from: "#4ade80",
      to: THEME.primary,
      soft: "rgba(34,197,94,0.22)",
      softDark: "rgba(34,197,94,0.28)",
      chip: "rgba(34,197,94,0.16)",
      chipLight: "rgba(22,163,74,0.12)",
      chipText: THEME.primaryBright,
      solid: THEME.primaryBright,
    };
  }
  if (band === "good") {
    return {
      from: "#86efac",
      to: "#16a34a",
      soft: "rgba(22,163,74,0.18)",
      softDark: "rgba(22,163,74,0.24)",
      chip: "rgba(22,163,74,0.14)",
      chipLight: "rgba(22,163,74,0.1)",
      chipText: "#4ade80",
      solid: "#22c55e",
    };
  }
  if (band === "caution") {
    return {
      from: "#fde68a",
      to: "#f59e0b",
      soft: "rgba(245,158,11,0.2)",
      softDark: "rgba(245,158,11,0.26)",
      chip: "rgba(245,158,11,0.16)",
      chipLight: "rgba(245,158,11,0.12)",
      chipText: "#fbbf24",
      solid: "#f59e0b",
    };
  }
  return {
    from: "#fca5a5",
    to: "#ef4444",
    soft: "rgba(239,68,68,0.18)",
    softDark: "rgba(239,68,68,0.26)",
    chip: "rgba(239,68,68,0.14)",
    chipLight: "rgba(239,68,68,0.1)",
    chipText: "#f87171",
    solid: "#ef4444",
  };
}

/** Comparative title used in insights and result summaries. */
export function scoreBandTitle(score: number): string {
  const b = scoreBand(score);
  if (b === "excellent") return "Stronger match";
  if (b === "good") return "Good match";
  if (b === "caution") return "Mixed match";
  return "Weaker match";
}
