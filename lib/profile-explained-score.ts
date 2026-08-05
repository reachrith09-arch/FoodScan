/**
 * Pro: explain how user-entered profile settings change comparison emphasis.
 */
import { getNutritionSensitivity } from "@/lib/scoring";
import type {
  HealthProfile,
  HealthRisk,
  ProductAnalysis,
  ProductResult,
  ScoreDriver,
} from "@/types/food";

export interface ProfileExplanationLine {
  becauseOf: string;
  effect: string;
  severity: "critical" | "warning" | "good" | "info";
}

export interface ProfileExplainedScore {
  headline: string;
  summary: string;
  lines: ProfileExplanationLine[];
  focus: string | null;
}

function firstFocus(profile: HealthProfile | null): string | null {
  if (!profile) return null;
  const first =
    profile.allergies[0] ||
    profile.conditions[0] ||
    profile.goals[0] ||
    profile.dietaryPreferences[0];
  return first?.trim() || null;
}

function riskBecause(risk: HealthRisk, profile: HealthProfile): string | null {
  const msg = risk.message.toLowerCase();
  for (const a of profile.allergies) {
    if (a && msg.includes(a.toLowerCase())) return a;
  }
  for (const c of profile.conditions) {
    if (c && msg.includes(c.toLowerCase())) return c;
  }
  for (const g of profile.goals) {
    if (g && msg.includes(g.toLowerCase())) return g;
  }
  for (const d of profile.dietaryPreferences) {
    if (d && msg.includes(d.toLowerCase())) return d;
  }
  if (risk.category === "allergen" && profile.allergies[0]) {
    return profile.allergies[0];
  }
  if (risk.category === "condition" && profile.conditions[0]) {
    return profile.conditions[0];
  }
  if (risk.category === "goal" && profile.goals[0]) {
    return profile.goals[0];
  }
  return firstFocus(profile);
}

function driverBecause(
  driver: ScoreDriver,
  profile: HealthProfile,
  sensLabels: string[],
): string | null {
  const t = `${driver.label} ${driver.detail ?? ""}`.toLowerCase();
  if (
    (t.includes("sugar") || t.includes("sweet")) &&
    (sensLabels.includes("blood sugar") ||
      profile.goals.some((g) => /sugar|diabetes|blood/i.test(g)))
  ) {
    return (
      profile.conditions.find((c) => /diabetes|blood sugar|pcos/i.test(c)) ||
      profile.goals.find((g) => /sugar|blood/i.test(g)) ||
      "blood sugar goals"
    );
  }
  if (
    (t.includes("sodium") || t.includes("salt")) &&
    (sensLabels.includes("sodium-sensitive") ||
      profile.conditions.some((c) =>
        /blood pressure|hypertension|kidney/i.test(c),
      ))
  ) {
    return (
      profile.conditions.find((c) =>
        /blood pressure|hypertension|kidney|heart/i.test(c),
      ) || "sodium sensitivity"
    );
  }
  if (
    (t.includes("calorie") || t.includes("energy") || t.includes("fat")) &&
    sensLabels.includes("calorie-aware")
  ) {
    return (
      profile.goals.find((g) => /weight|calorie|cholesterol/i.test(g)) ||
      "calorie goals"
    );
  }
  if (t.includes("allerg") && profile.allergies[0]) return profile.allergies[0];
  if (t.includes("additive") || t.includes("ultra")) {
    return profile.goals[0] || profile.conditions[0] || null;
  }
  return null;
}

/**
 * Build Pro-only "because of your X" score explanation.
 */
export function getProfileExplainedScore(
  profile: HealthProfile | null,
  product: ProductResult,
  analysis: ProductAnalysis | null | undefined,
): ProfileExplainedScore | null {
  if (!profile || !analysis) return null;
  const hasProfile =
    profile.allergies.length > 0 ||
    profile.conditions.length > 0 ||
    profile.goals.length > 0 ||
    profile.dietaryPreferences.length > 0;
  if (!hasProfile) return null;

  const focus = firstFocus(profile);
  const sens = getNutritionSensitivity(profile);
  const lines: ProfileExplanationLine[] = [];
  const seen = new Set<string>();

  const push = (line: ProfileExplanationLine) => {
    const key = `${line.becauseOf}|${line.effect}`;
    if (seen.has(key)) return;
    seen.add(key);
    lines.push(line);
  };

  for (const risk of analysis.healthRisks ?? []) {
    if (risk.severity !== "critical" && risk.severity !== "warning") continue;
    const because = riskBecause(risk, profile);
    if (!because) continue;
    push({
      becauseOf: because,
      effect: risk.message,
      severity: risk.severity,
    });
  }

  for (const driver of (analysis.drivers ?? []).slice(0, 6)) {
    if (driver.impact >= 0 && lines.length >= 2) continue;
    const because = driverBecause(driver, profile, sens.labels);
    if (!because) continue;
    const direction =
      driver.impact < 0
        ? `Lowered the score: ${driver.label}`
        : `Supported the score: ${driver.label}`;
    push({
      becauseOf: because,
      effect: driver.detail?.trim()
        ? `${direction}. ${driver.detail}`
        : direction,
      severity: driver.impact < 0 ? "warning" : "good",
    });
  }

  // Nutrient sensitivity without a matching driver
  const nut = product.nutriments;
  const sugar = nut?.sugars_100g ?? nut?.sugars;
  const sodium = nut?.sodium_100g ?? nut?.sodium;
  if (
    sens.labels.includes("blood sugar") &&
    typeof sugar === "number" &&
    sugar >= 10 &&
    !lines.some((l) => /sugar/i.test(l.effect))
  ) {
    push({
      becauseOf:
        profile.conditions.find((c) => /diabetes|blood sugar|pcos/i.test(c)) ||
        "blood sugar goals",
      effect: `Sugar is about ${Math.round(sugar)}g / 100g — weighted more heavily for you.`,
      severity: sugar >= 15 ? "warning" : "info",
    });
  }
  if (
    sens.labels.includes("sodium-sensitive") &&
    typeof sodium === "number" &&
    sodium >= 300 &&
    !lines.some((l) => /sodium|salt/i.test(l.effect))
  ) {
    push({
      becauseOf:
        profile.conditions.find((c) =>
          /blood pressure|hypertension|kidney|heart/i.test(c),
        ) || "sodium sensitivity",
      effect: `Sodium is elevated for your profile (~${Math.round(sodium)} mg / 100g).`,
      severity: sodium >= 500 ? "warning" : "info",
    });
  }

  const score = analysis.overallScore;
  const top = lines.slice(0, 4);

  if (top.length === 0) {
    return {
      headline: focus
        ? `Compared with your ${focus} setting`
        : "Compared with your profile settings",
      summary:
        score >= 65
          ? "No major conflicts were detected from the profile information you entered."
          : "No single factor explains the result—review the ingredients and nutrition details that matter to you.",
      lines: [],
      focus,
    };
  }

  const worst = top.find((l) => l.severity === "critical")
    ? "critical"
    : top.find((l) => l.severity === "warning")
      ? "warning"
      : "info";

  return {
    headline:
      worst === "critical"
        ? "Profile safety flag"
        : worst === "warning"
          ? "Profile setting emphasized"
          : "How your settings affected comparison",
    summary: `Based on the ${top[0].becauseOf} information you entered, ${top[0].effect.charAt(0).toLowerCase()}${top[0].effect.slice(1)} This is educational guidance, not medical advice.`,
    lines: top,
    focus,
  };
}
