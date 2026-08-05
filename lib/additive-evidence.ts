import type { RegulationComparison, SynergyWarning } from "@/types/food";

export interface AdditiveEvidenceAssessment {
  score: number;
  penalty: number;
  classifiedCount: number;
  unclassifiedCount: number;
  restrictedCount: number;
  bannedCount: number;
  synergyPenalty: number;
}

function clamp100(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

/**
 * Evidence-weighted additive assessment.
 *
 * Additive count carries only a small uncertainty penalty. Most of the effect
 * comes from explicit regulatory restrictions and confidence-rated interaction
 * rules. Regulatory status varies by region, permitted use and dose, so this
 * remains a comparison signal—not a toxicity determination.
 */
export function assessAdditives(
  additivesCount: number,
  regulations: readonly RegulationComparison[],
  synergies: readonly SynergyWarning[],
): AdditiveEvidenceAssessment {
  let regulatoryPenalty = 0;
  let restrictedCount = 0;
  let bannedCount = 0;

  for (const comparison of regulations) {
    const statuses = Object.values(comparison.statusByRegion);
    if (statuses.includes("banned")) {
      bannedCount += 1;
      regulatoryPenalty += 14;
      continue;
    }
    const restrictedRegions = statuses.filter(
      (status) => status === "restricted",
    ).length;
    if (restrictedRegions > 0) {
      restrictedCount += 1;
      regulatoryPenalty += 4 + Math.min(5, restrictedRegions * 1.5);
    }
  }

  const classifiedCount = regulations.length;
  const unclassifiedCount = Math.max(0, additivesCount - classifiedCount);
  // Count of unclassified additives is only a small uncertainty signal —
  // many additives exist for safety, preservation, or functional reasons.
  const unclassifiedPenalty =
    unclassifiedCount > 0
      ? Math.min(4, Math.log2(unclassifiedCount + 1) * 1.2)
      : 0;
  const synergyPenalty = synergies.reduce(
    (sum, warning) =>
      sum +
      (warning.confidence === "high"
        ? 7
        : warning.confidence === "medium"
          ? 4
          : 2),
    0,
  );
  const penalty = regulatoryPenalty + unclassifiedPenalty + synergyPenalty;

  return {
    score: clamp100(100 - penalty),
    penalty: Math.round(penalty),
    classifiedCount,
    unclassifiedCount,
    restrictedCount,
    bannedCount,
    synergyPenalty,
  };
}
