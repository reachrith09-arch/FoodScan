/**
 * One clear next move after a scan — free for everyone.
 */
import { getLocalSwapTips, type LocalSwapTip } from "@/lib/swaps";
import type { HealthProfile, ProductAnalysis, ProductResult } from "@/types/food";

export type ResultActionKind = "skip" | "swap" | "portion" | "ok";

export interface ResultAction {
  kind: ResultActionKind;
  /** Short imperative, e.g. "Skip this one" */
  title: string;
  /** One-line why */
  detail: string;
  /** Primary button label */
  ctaLabel: string;
  /** Top local swap tip when kind is swap (or soft suggestion). */
  tip: LocalSwapTip | null;
  storeHint: string | null;
}

function scoreBand(score: number | null | undefined): "low" | "mid" | "high" {
  if (score == null) return "mid";
  if (score < 45) return "low";
  if (score < 70) return "mid";
  return "high";
}

/**
 * Pick a single actionable recommendation for the result hub.
 */
export function getResultAction(
  product: ProductResult,
  analysis: ProductAnalysis | null | undefined,
  _profile: HealthProfile | null,
  storeDisplayName?: string | null,
): ResultAction {
  const score = analysis?.overallScore ?? null;
  const band = scoreBand(score);
  const critical =
    analysis?.healthRisks?.some((r) => r.severity === "critical") ?? false;
  const warning =
    analysis?.healthRisks?.some((r) => r.severity === "warning") ?? false;
  const tips = getLocalSwapTips(product);
  const tip = tips[0] ?? null;
  const storeHint = storeDisplayName?.trim()
    ? `Prefer ${storeDisplayName.trim()} brands when you can`
    : null;

  if (critical) {
    return {
      kind: "skip",
      title: "Skip this one",
      detail:
        analysis?.healthRisks?.find((r) => r.severity === "critical")?.message ??
        "This conflicts with something important in your profile.",
      ctaLabel: tip ? "See safer swaps" : "Review health notes",
      tip,
      storeHint,
    };
  }

  if (band === "low" || (warning && band !== "high")) {
    return {
      kind: "swap",
      title: tip ? `Swap for ${tip.suggestion}` : "Find a healthier swap",
      detail: tip?.reason ?? "A better option in the same aisle usually scores higher.",
      ctaLabel: "Browse swaps",
      tip,
      storeHint,
    };
  }

  if (band === "mid") {
    const sugar = product.nutriments?.sugars_100g ?? product.nutriments?.sugars;
    const sodium =
      product.nutriments?.sodium_100g ?? product.nutriments?.sodium;
    const portionHeavy =
      (typeof sugar === "number" && sugar >= 12) ||
      (typeof sodium === "number" && sodium >= 400);
    if (portionHeavy) {
      return {
        kind: "portion",
        title: "OK in a smaller portion",
        detail:
          "Fine occasionally — keep the serving modest or pair with something lighter.",
        ctaLabel: tip ? "Or see swaps" : "Got it",
        tip,
        storeHint,
      };
    }
    return {
      kind: "swap",
      title: tip ? `Even better: ${tip.suggestion}` : "Room to improve",
      detail: tip?.reason ?? "A small swap can lift your weekly average.",
      ctaLabel: "See swaps",
      tip,
      storeHint,
    };
  }

  return {
    kind: "ok",
    title: "Looks like a solid pick",
    detail: "No major red flags for a typical serving.",
    ctaLabel: tip ? "Still curious about swaps?" : "Done",
    tip,
    storeHint,
  };
}
