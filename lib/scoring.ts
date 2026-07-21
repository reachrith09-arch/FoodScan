import { SYNERGY_RULES } from "@/data/additive-synergy";
import { getRegulationComparisons } from "@/data/regulations";
import { computeHealthRisks } from "@/lib/health-risks";
import { parseIngredientsList } from "@/lib/ingredients";
import { scoreBand } from "@/lib/score-style";
import type {
  DietCompatibilityResult,
  DietType,
  HealthProfile,
  ProductAnalysis,
  ProductResult,
  RegulationComparison,
  ScoreDataConfidence,
  ScoreDriver,
  Subscores,
  SynergyWarning,
  UltraProcessedScore,
} from "@/types/food";

function clamp01(n: number): number {
  return Math.min(1, Math.max(0, n));
}

function clamp100(n: number): number {
  return Math.round(Math.min(100, Math.max(0, n)));
}

/** Round to 1 decimal for display (avoids floats like 11.889000000000001). */
function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function normalizeText(s: string): string {
  return s.toLowerCase().replace(/\s+/g, " ").trim();
}

function profileBlob(profile: HealthProfile | null): string {
  if (!profile) return "";
  return normalizeText(
    [
      ...(profile.conditions ?? []),
      ...(profile.goals ?? []),
      ...(profile.dietaryPreferences ?? []),
    ].join(" "),
  );
}

function blobHas(blob: string, ...terms: string[]): boolean {
  return terms.some((t) => blob.includes(t));
}

/**
 * Profile-driven multipliers for nutrition penalties / boosts.
 * Conditions and goals amplify the nutrients that matter most for that person.
 */
export function getNutritionSensitivity(profile: HealthProfile | null): {
  sugar: number;
  sodium: number;
  kcal: number;
  proteinBoost: number;
  labels: string[];
} {
  const blob = profileBlob(profile);
  let sugar = 1;
  let sodium = 1;
  let kcal = 1;
  let proteinBoost = 1;
  const labels: string[] = [];

  if (
    blobHas(
      blob,
      "diabetes",
      "diabetic",
      "blood sugar",
      "type 1",
      "type 2",
      "t1d",
      "t2d",
      "pcos",
    )
  ) {
    sugar = Math.max(sugar, 1.65);
    labels.push("blood sugar");
  }
  if (blobHas(blob, "blood sugar control")) {
    sugar = Math.max(sugar, 1.55);
    if (!labels.includes("blood sugar")) labels.push("blood sugar");
  }

  if (
    blobHas(
      blob,
      "hypertension",
      "high blood pressure",
      "blood pressure",
      "high bp",
      "kidney",
      "renal",
      "ckd",
      "heart disease",
      "heart health",
      "lower blood pressure",
    )
  ) {
    sodium = Math.max(sodium, 1.55);
    labels.push("sodium-sensitive");
  }

  if (
    blobHas(
      blob,
      "weight loss",
      "lose weight",
      "fat loss",
      "high cholesterol",
      "lower cholesterol",
      "heart health",
      "heart disease",
    )
  ) {
    kcal = Math.max(kcal, 1.4);
    sugar = Math.max(sugar, 1.25);
    labels.push("calorie-aware");
  }

  if (blobHas(blob, "kidney", "renal", "ckd")) {
    proteinBoost = 0.25;
    labels.push("kidney");
  }

  if (blobHas(blob, "low sugar")) sugar = Math.max(sugar, 1.35);
  if (blobHas(blob, "low sodium")) sodium = Math.max(sodium, 1.35);

  return { sugar, sodium, kcal, proteinBoost, labels };
}

function extractIngredientKeys(product: ProductResult): string[] {
  const keys = new Set<string>();

  for (const tag of product.additives_tags ?? []) {
    keys.add(normalizeText(tag.replace(/^en:/, "")));
  }

  const text = normalizeText(product.ingredients_text ?? "");
  const eMatches = text.match(/\be\s?\d{3,4}[a-z]?\b/g) ?? [];
  for (const m of eMatches) keys.add(normalizeText(m.replace(/\s+/g, "")));

  if (text.includes("ascorbic acid") || text.includes("vitamin c")) {
    keys.add("ascorbic acid");
  }

  return Array.from(keys);
}

function computeSynergyWarnings(keys: string[]): SynergyWarning[] {
  const set = new Set(keys.map(normalizeText));
  const warnings: SynergyWarning[] = [];
  for (const rule of SYNERGY_RULES) {
    const ok = rule.required.every((r) => set.has(normalizeText(r)));
    if (ok) warnings.push(rule.warning);
  }
  return warnings;
}

function computeRegulationComparisons(keys: string[]): RegulationComparison[] {
  return getRegulationComparisons(keys);
}

function productHasGluten(product: ProductResult): boolean {
  const text = normalizeText(
    [product.ingredients_text, product.allergens_from_ingredients]
      .filter(Boolean)
      .join(" "),
  );
  const tags = (product.allergens_tags ?? []).map((t) => normalizeText(t));
  if (
    tags.some(
      (t) =>
        t.includes("gluten") ||
        t.includes("wheat") ||
        t.includes("barley") ||
        t.includes("rye"),
    )
  )
    return true;
  return /gluten|wheat|barley|rye/.test(text);
}

function productHasDairyOrMeat(product: ProductResult): boolean {
  const text = normalizeText(product.ingredients_text ?? "");
  return /milk|cream|butter|whey|cheese|casein|meat|fish|gelatin|honey|egg/.test(
    text,
  );
}

function computeDietCompatibility(
  profile: HealthProfile | null,
  product: ProductResult,
): DietCompatibilityResult[] {
  const text = normalizeText(product.ingredients_text ?? "");
  const sodiumMg =
    product.nutriments?.sodium_100g ?? product.nutriments?.sodium;
  const sugarG = product.nutriments?.sugars_100g ?? product.nutriments?.sugars;
  const carbsG =
    product.nutriments?.carbohydrates_100g ?? product.nutriments?.carbohydrates;

  const make = (
    diet: DietType,
    compatible: boolean,
    reason?: string,
  ): DietCompatibilityResult => ({
    diet,
    compatible,
    reason,
  });

  const results: DietCompatibilityResult[] = [];
  results.push(
    make(
      "vegan",
      !productHasDairyOrMeat(product) &&
        !/gelatin|honey|fish|meat|milk|egg/.test(text),
      productHasDairyOrMeat(product)
        ? "Contains animal-derived ingredients."
        : undefined,
    ),
  );
  results.push(
    make(
      "vegetarian",
      !/meat|fish|gelatin|chicken|beef|pork/.test(text),
      /meat|fish|gelatin|chicken|beef|pork/.test(text)
        ? "Contains meat/fish/gelatin."
        : undefined,
    ),
  );
  results.push(
    make(
      "gluten-free",
      !productHasGluten(product),
      productHasGluten(product)
        ? "Contains gluten indicators (wheat/barley/rye)."
        : undefined,
    ),
  );
  results.push(
    make(
      "dairy-free",
      !/milk|cream|butter|whey|casein|cheese/.test(text),
      /milk|cream|butter|whey|casein|cheese/.test(text)
        ? "Contains dairy ingredients."
        : undefined,
    ),
  );
  results.push(
    make(
      "low-sodium",
      sodiumMg == null ? true : sodiumMg < 120,
      sodiumMg != null && sodiumMg >= 120
        ? "Not low-sodium (per 100g)."
        : sodiumMg == null
          ? "Sodium not available."
          : undefined,
    ),
  );
  results.push(
    make(
      "low-sugar",
      sugarG == null ? true : sugarG < 5,
      sugarG != null && sugarG >= 5
        ? "Not low-sugar (per 100g)."
        : sugarG == null
          ? "Sugar not available."
          : undefined,
    ),
  );
  results.push(
    make(
      "keto",
      carbsG == null ? true : carbsG < 10,
      carbsG != null && carbsG >= 10
        ? "Carbs too high for keto (per 100g)."
        : carbsG == null
          ? "Carbs not available."
          : undefined,
    ),
  );
  const obviousNonHalal =
    /pork|bacon|ham|lard|gelatin|alcohol|wine|beer|rum|whisky|brandy/.test(
      text,
    );
  results.push(
    make(
      "halal",
      !obviousNonHalal,
      obviousNonHalal
        ? "Contains pork/gelatin/alcohol indicators."
        : "Not verified: certification required.",
    ),
  );

  void profile;
  return results;
}

function computeUltraProcessed(
  product: ProductResult,
  ingredientKeys: string[],
): UltraProcessedScore {
  if (product.nova_group != null) {
    const g = product.nova_group;
    if (g === 1)
      return {
        score: 10,
        label: "low",
        rationale: "NOVA group 1 (minimally processed).",
      };
    if (g === 2)
      return {
        score: 35,
        label: "moderate",
        rationale: "NOVA group 2 (processed culinary ingredient).",
      };
    if (g === 3)
      return {
        score: 65,
        label: "high",
        rationale: "NOVA group 3 (processed food).",
      };
    return {
      score: 90,
      label: "ultra",
      rationale: "NOVA group 4 (ultra-processed).",
    };
  }

  const additivesCount =
    product.additives_n ?? product.additives_tags?.length ?? 0;
  const ingredientCount = parseIngredientsList(product.ingredients_text).length;
  const hasManyE = ingredientKeys.filter((k) => /^e\d{3,4}/.test(k)).length;

  const score = clamp100(
    20 + additivesCount * 6 + ingredientCount * 1.5 + hasManyE * 4,
  );
  const label: UltraProcessedScore["label"] =
    score >= 80
      ? "ultra"
      : score >= 60
        ? "high"
        : score >= 35
          ? "moderate"
          : "low";
  return {
    score,
    label,
    rationale:
      "Estimated from additive count, E-number density, and ingredient list complexity (NOVA not available).",
  };
}

/** Key fields that keep incomplete products from scoring as if they were fully known. */
export function computeDataConfidence(
  product: ProductResult,
): ScoreDataConfidence {
  const n = product.nutriments;
  const hasSugar = n?.sugars_100g != null || n?.sugars != null;
  const hasSodium = n?.sodium_100g != null || n?.sodium != null;
  const hasKcal = n?.["energy-kcal_100g"] != null || n?.energy != null;
  const hasNova = product.nova_group != null;
  const hasIngredients = !!(
    product.ingredients_text?.trim() || product.ingredients_text_en?.trim()
  );
  const hasProcessingSignal = hasNova || hasIngredients;

  const checks: { key: string; ok: boolean }[] = [
    { key: "sugar", ok: hasSugar },
    { key: "sodium", ok: hasSodium },
    { key: "calories", ok: hasKcal },
    { key: "processing", ok: hasProcessingSignal },
  ];
  const present = checks.filter((c) => c.ok).length;
  const missing = checks.filter((c) => !c.ok).map((c) => c.key);
  const score = clamp01(present / checks.length);

  let level: ScoreDataConfidence["level"];
  let scoreCap: number;
  if (present >= 4 || (present >= 3 && hasSugar && hasSodium)) {
    level = "high";
    scoreCap = 100;
  } else if (present >= 2) {
    level = "medium";
    scoreCap = 78;
  } else {
    level = "low";
    scoreCap = 62;
  }

  return { score, level, missing, scoreCap };
}

function computeSubscores(
  profile: HealthProfile | null,
  product: ProductResult,
  ultraProcessed: UltraProcessedScore,
  synergyWarnings: SynergyWarning[],
  healthRisks: ReturnType<typeof computeHealthRisks>,
  dietCompat: DietCompatibilityResult[],
  dataConfidence: ScoreDataConfidence,
): { subscores: Subscores; drivers: ScoreDriver[] } {
  const drivers: ScoreDriver[] = [];
  const sens = getNutritionSensitivity(profile);

  const sodiumMg =
    product.nutriments?.sodium_100g ?? product.nutriments?.sodium;
  const sugarG = product.nutriments?.sugars_100g ?? product.nutriments?.sugars;
  const fiberG = product.nutriments?.fiber_100g ?? product.nutriments?.fiber;
  const proteinG =
    product.nutriments?.proteins_100g ?? product.nutriments?.proteins;
  const kcal =
    product.nutriments?.["energy-kcal_100g"] ?? product.nutriments?.energy;
  const fatG = product.nutriments?.fat_100g ?? product.nutriments?.fat;

  const hasCritical = healthRisks.some((r) => r.severity === "critical");
  const allergensScore = hasCritical ? 5 : 95;
  if (hasCritical)
    drivers.push({
      label: "Critical risk",
      impact: -60,
      detail: "One or more critical risks detected (e.g. allergy/gluten).",
    });

  // Nutrition: start lower when core nutrients are missing (don't reward incomplete data).
  let nutrition = 85;
  if (sugarG == null) nutrition -= 6;
  if (sodiumMg == null) nutrition -= 6;
  if (kcal == null) nutrition -= 4;
  if (sugarG == null && sodiumMg == null) nutrition -= 4;

  if (sugarG != null) {
    const base = sugarG > 30 ? 35 : sugarG > 15 ? 20 : sugarG > 5 ? 8 : 0;
    const penalty = Math.round(base * sens.sugar);
    nutrition -= penalty;
    if (penalty) {
      const personal =
        sens.sugar > 1.05
          ? ` Weighted for your profile (${sens.labels.filter((l) => l.includes("blood") || l.includes("calorie") || l === "blood sugar").join(", ") || "sugar-sensitive"}).`
          : "";
      drivers.push({
        label: sens.sugar > 1.05 ? "Sugar (for you)" : "Sugar",
        impact: -penalty,
        detail: `High sugar (${round1(sugarG)}g/100g).${personal}`,
      });
    }
  }
  if (sodiumMg != null) {
    // Stricter bands so salty snacks don't stay "healthy" on nutrition alone.
    const base =
      sodiumMg > 800 ? 34 : sodiumMg > 400 ? 22 : sodiumMg > 120 ? 10 : 0;
    const penalty = Math.round(base * sens.sodium);
    nutrition -= penalty;
    if (penalty) {
      drivers.push({
        label: sens.sodium > 1.05 ? "Sodium (for you)" : "Sodium",
        impact: -penalty,
        detail: `High sodium (${Math.round(sodiumMg)}mg/100g).${
          sens.sodium > 1.05 ? " Weighted for your profile." : ""
        }`,
      });
    }
  }
  if (fiberG != null) {
    const boost = fiberG >= 6 ? 10 : fiberG >= 3 ? 5 : 0;
    nutrition += boost;
    if (boost)
      drivers.push({
        label: "Fiber",
        impact: boost,
        detail: `Good fiber (${round1(fiberG)}g/100g).`,
      });
  }
  if (proteinG != null) {
    const baseBoost = proteinG >= 10 ? 8 : proteinG >= 5 ? 3 : 0;
    const boost = Math.round(baseBoost * sens.proteinBoost);
    nutrition += boost;
    if (boost)
      drivers.push({
        label: "Protein",
        impact: boost,
        detail: `Protein content (${round1(proteinG)}g/100g).`,
      });
    // Kidney: high protein is not a free boost — mild caution instead.
    if (sens.proteinBoost < 0.5 && proteinG >= 10) {
      const caution = 8;
      nutrition -= caution;
      drivers.push({
        label: "Protein (kidney)",
        impact: -caution,
        detail: `Higher protein (${round1(proteinG)}g/100g) — caution with kidney disease.`,
      });
    }
  }
  if (kcal != null) {
    const base = kcal > 500 ? 14 : kcal > 400 ? 10 : kcal > 350 ? 6 : 0;
    const penalty = Math.round(base * sens.kcal);
    nutrition -= penalty;
    if (penalty) {
      drivers.push({
        label: sens.kcal > 1.05 ? "Calories (for you)" : "Calories",
        impact: -penalty,
        detail: `Energy dense (${Math.round(kcal)} kcal/100g).${
          sens.kcal > 1.05 ? " Weighted for your profile." : ""
        }`,
      });
    }
  }
  if (fatG != null) {
    const penalty = fatG > 25 ? 14 : fatG > 17 ? 9 : fatG > 10 ? 4 : 0;
    nutrition -= penalty;
    if (penalty)
      drivers.push({
        label: "Fat",
        impact: -penalty,
        detail: `High fat (${round1(fatG)}g/100g).`,
      });
  }

  // Soft cap on nutrition subscore when data is thin.
  if (dataConfidence.level === "low") nutrition = Math.min(nutrition, 68);
  else if (dataConfidence.level === "medium")
    nutrition = Math.min(nutrition, 82);

  nutrition = clamp100(nutrition);

  const additivesCount =
    product.additives_n ?? product.additives_tags?.length ?? 0;
  // Steeper additive curve — many E-numbers should hurt more.
  const additives = clamp100(
    92 - additivesCount * 9 - synergyWarnings.length * 12,
  );
  if (additivesCount >= 3)
    drivers.push({
      label: "Additives",
      impact: -Math.min(30, 8 + additivesCount * 3),
      detail: `${additivesCount} additives detected.`,
    });
  if (synergyWarnings.length > 0)
    drivers.push({
      label: "Synergy",
      impact: -12 * synergyWarnings.length,
      detail: "Potential additive pairing concerns.",
    });

  const processing = clamp100(100 - ultraProcessed.score);
  if (ultraProcessed.label === "ultra")
    drivers.push({
      label: "Ultra-processed",
      impact: -30,
      detail: ultraProcessed.rationale,
    });
  else if (ultraProcessed.label === "high")
    drivers.push({
      label: "Processed",
      impact: -15,
      detail: ultraProcessed.rationale,
    });

  const prefs = (profile?.dietaryPreferences ?? []).map(normalizeText);
  // Neutral (no prefs) should not inflate the overall score.
  let dietFit = prefs.length ? 88 : 70;
  for (const pref of prefs) {
    const map: Record<string, DietType> = {
      vegan: "vegan",
      vegetarian: "vegetarian",
      halal: "halal",
      keto: "keto",
      "gluten-free": "gluten-free",
      glutenfree: "gluten-free",
      gluten: "gluten-free",
      "dairy-free": "dairy-free",
      dairyfree: "dairy-free",
      "low-sodium": "low-sodium",
      "low-sugar": "low-sugar",
    };
    const dt = map[pref];
    if (!dt) continue;
    const comp = dietCompat.find((d) => d.diet === dt);
    if (comp && !comp.compatible) {
      dietFit -= 20;
      drivers.push({
        label: "Diet mismatch",
        impact: -20,
        detail: comp.reason ?? `Not compatible with ${dt}.`,
      });
    }
  }
  dietFit = clamp100(dietFit);

  const subscores: Subscores = {
    allergens: allergensScore,
    nutrition,
    additives,
    processing,
    dietFit,
  };
  return { subscores, drivers };
}

export function analyzeProduct(
  profile: HealthProfile | null,
  product: ProductResult,
): ProductAnalysis {
  const ingredientKeys = extractIngredientKeys(product);
  const synergyWarnings = computeSynergyWarnings(ingredientKeys);
  const regulationComparisons = computeRegulationComparisons(ingredientKeys);
  const dietCompatibility = computeDietCompatibility(profile, product);
  const healthRisks = profile ? computeHealthRisks(profile, product) : [];
  const ultraProcessed = computeUltraProcessed(product, ingredientKeys);
  const dataConfidence = computeDataConfidence(product);

  const { subscores, drivers } = computeSubscores(
    profile,
    product,
    ultraProcessed,
    synergyWarnings,
    healthRisks,
    dietCompatibility,
    dataConfidence,
  );

  // Weights lean harder on processing + additives so UPF snacks can't look "good"
  // just because sugar is low and there's no allergy match.
  // overall = 0.22×nutrition + 0.23×allergens + 0.22×additives + 0.25×processing + 0.08×diet_fit
  let overall =
    subscores.nutrition * 0.22 +
    subscores.allergens * 0.23 +
    subscores.additives * 0.22 +
    subscores.processing * 0.25 +
    subscores.dietFit * 0.08;

  // Hard ceiling for heavily processed foods — prevents "GOOD" on NOVA 4 snacks.
  if (ultraProcessed.label === "ultra" && overall > 52) {
    drivers.push({
      label: "UPF ceiling",
      impact: -(Math.round(overall) - 52),
      detail:
        "Ultra-processed foods are capped so low additives/nutrition alone can't push them into a strong overall score.",
    });
    overall = 52;
  } else if (ultraProcessed.label === "high" && overall > 68) {
    drivers.push({
      label: "Processing ceiling",
      impact: -(Math.round(overall) - 68),
      detail: "Highly processed foods are capped below excellent.",
    });
    overall = 68;
  }

  if (overall > dataConfidence.scoreCap) {
    drivers.push({
      label: "Limited data",
      impact: -(Math.round(overall) - dataConfidence.scoreCap),
      detail:
        dataConfidence.missing.length > 0
          ? `Incomplete product data (missing ${dataConfidence.missing.join(", ")}). Score capped until more fields are known.`
          : "Incomplete product data. Score capped until more fields are known.",
    });
    overall = dataConfidence.scoreCap;
  }

  const overallScore = clamp100(overall);

  // Stricter bands — shared with UI via `scoreBand` in lib/score-style.ts
  const overallLabel = scoreBand(overallScore);

  const topDrivers = drivers
    .slice()
    .sort((a, b) => Math.abs(b.impact) - Math.abs(a.impact));

  return {
    overallScore,
    overallLabel,
    subscores,
    drivers: topDrivers,
    ultraProcessed,
    dietCompatibility,
    synergyWarnings,
    regulationComparisons,
    healthRisks,
    dataConfidence,
  };
}
