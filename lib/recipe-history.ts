import { getScanResultTitle, isScannedMeal } from "@/lib/scan-display";
import type { ScanResult } from "@/types/food";

function normalizedDishKey(title: string): string {
  return title
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/**
 * Returns distinct photo meals worth acting on first. Mid-range scores lead,
 * followed by lower scores, while already-strong meals remain available last.
 */
export function selectRecipeSourceMeals(
  history: readonly ScanResult[],
  limit = 12,
): ScanResult[] {
  const seen = new Set<string>();
  return history
    .slice()
    .filter(isScannedMeal)
    .sort((a, b) => {
      const scoreA = a.analysis?.overallScore ?? 100;
      const scoreB = b.analysis?.overallScore ?? 100;
      const priority = (score: number) =>
        score >= 40 && score < 75 ? 0 : score < 40 ? 1 : score < 85 ? 2 : 3;
      return priority(scoreA) - priority(scoreB) || b.timestamp - a.timestamp;
    })
    .filter((scan) => {
      const key = normalizedDishKey(getScanResultTitle(scan));
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, Math.max(1, limit));
}
