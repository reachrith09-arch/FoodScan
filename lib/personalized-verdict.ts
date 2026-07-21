import type { HealthProfile, HealthRisk, ProductAnalysis } from "@/types/food";

export type PersonalizedSeverity = "critical" | "warning" | "good" | "info";

export interface PersonalizedVerdict {
  title: string;
  detail: string;
  severity: PersonalizedSeverity;
  /** Top risks to show on the result (critical first). */
  topRisks: HealthRisk[];
}

function profileFocus(profile: HealthProfile | null): string | null {
  if (!profile) return null;
  const first =
    profile.allergies[0] ||
    profile.conditions[0] ||
    profile.goals[0] ||
    profile.dietaryPreferences[0];
  return first?.trim() || null;
}

/**
 * One-screen personalized takeaway for the results hub.
 * Uses profile + already-computed health risks (no new scoring).
 */
export function getPersonalizedVerdict(
  profile: HealthProfile | null,
  analysis: ProductAnalysis | null | undefined,
): PersonalizedVerdict | null {
  const risks = analysis?.healthRisks ?? [];
  const critical = risks.filter((r) => r.severity === "critical");
  const warnings = risks.filter((r) => r.severity === "warning");
  const goods = risks.filter((r) => r.severity === "good");
  const focus = profileFocus(profile);
  const score = analysis?.overallScore;

  const topRisks = [...critical, ...warnings].slice(0, 2);

  if (critical.length > 0) {
    const first = critical[0];
    return {
      title: focus
        ? `Not a fit for your ${focus}`
        : "Important for your profile",
      detail: first.message,
      severity: "critical",
      topRisks,
    };
  }

  if (warnings.length > 0) {
    const first = warnings[0];
    return {
      title: focus ? `Caution for your ${focus}` : "Worth a closer look",
      detail: first.message,
      severity: "warning",
      topRisks,
    };
  }

  if (goods.length > 0 && score != null && score >= 65) {
    return {
      title: focus
        ? `Looks good for your ${focus}`
        : "Aligned with your profile",
      detail: goods[0].message,
      severity: "good",
      topRisks: goods.slice(0, 1),
    };
  }

  if (focus && score != null) {
    return {
      title: `Scored for your ${focus}`,
      detail:
        score >= 65
          ? "No major conflicts with your allergies, conditions, or goals."
          : "Check ingredients and nutrition against what matters to you.",
      severity: score >= 65 ? "info" : "warning",
      topRisks: [],
    };
  }

  return null;
}
