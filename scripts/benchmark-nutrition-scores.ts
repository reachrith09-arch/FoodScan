/**
 * Benchmark FoodScan scores against Nutri-Score (from Open Food Facts)
 * and an FSANZ-style Health Star Rating approximation computed from the
 * same per-100g nutrients.
 *
 * Usage:
 *   pnpm run benchmark:scores
 *   pnpm exec tsx scripts/benchmark-nutrition-scores.ts --per-grade 600
 *
 * Polite to OFF: User-Agent set, paced requests, compact `fields`.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { analyzeProduct } from "../lib/scoring";
import type { ProductResult } from "../types/food";

const USER_AGENT =
  "FoodScanBenchmark/1.0 (research comparison; https://github.com/openfoodfacts)";
const OFF_SEARCH = "https://world.openfoodfacts.org/api/v2/search";
const FIELDS = [
  "code",
  "product_name",
  "brands",
  "nutriments",
  "nutriscore_grade",
  "nutrition_grades",
  "nova_group",
  "ingredients_text",
  "ingredients_text_en",
  "additives_tags",
  "additives_n",
  "allergens_tags",
  "categories_tags",
  "countries_tags",
].join(",");

const GRADES = ["a", "b", "c", "d", "e"] as const;
type NutriGrade = (typeof GRADES)[number];

type Row = {
  code: string;
  name: string;
  nutriGrade: NutriGrade;
  nutriOrdinal: number;
  foodscanOverall: number;
  foodscanNutrition: number;
  foodscanProcessing: number;
  foodscanAdditives: number;
  hsrStars: number;
  hsrOrdinal: number;
  novaGroup: number | null;
};

function parseArgs() {
  const argv = process.argv.slice(2);
  let perGrade = 600;
  let pageSize = 100;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--per-grade" && argv[i + 1]) {
      perGrade = Math.max(50, Number(argv[++i]) || 600);
    }
    if (argv[i] === "--page-size" && argv[i + 1]) {
      pageSize = Math.min(100, Math.max(20, Number(argv[++i]) || 100));
    }
  }
  return { perGrade, pageSize };
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function nutriOrdinal(grade: string): number | null {
  const g = grade.trim().toLowerCase();
  if (g === "a") return 5;
  if (g === "b") return 4;
  if (g === "c") return 3;
  if (g === "d") return 2;
  if (g === "e") return 1;
  return null;
}

function num(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

/** Map OFF raw product → FoodScan ProductResult (sodium in mg/100g). */
function toProductResult(raw: Record<string, unknown>): ProductResult | null {
  const code = String(raw.code ?? "").trim();
  if (!code) return null;
  const nutrimentsRaw =
    raw.nutriments && typeof raw.nutriments === "object"
      ? (raw.nutriments as Record<string, unknown>)
      : {};
  const energyKcal =
    num(nutrimentsRaw["energy-kcal_100g"]) ?? num(nutrimentsRaw["energy-kcal"]);
  const sugars = num(nutrimentsRaw.sugars_100g) ?? num(nutrimentsRaw.sugars);
  const sodiumG =
    num(nutrimentsRaw.sodium_100g) ??
    (num(nutrimentsRaw.salt_100g) != null
      ? (num(nutrimentsRaw.salt_100g) as number) * 0.4
      : null);
  const sodiumMg = sodiumG != null ? sodiumG * 1000 : null;
  if (energyKcal == null && sugars == null && sodiumMg == null) return null;

  return {
    code,
    product_name: String(raw.product_name ?? ""),
    brands: typeof raw.brands === "string" ? raw.brands : undefined,
    ingredients_text:
      typeof raw.ingredients_text === "string"
        ? raw.ingredients_text
        : typeof raw.ingredients_text_en === "string"
          ? raw.ingredients_text_en
          : undefined,
    additives_tags: Array.isArray(raw.additives_tags)
      ? (raw.additives_tags as string[])
      : undefined,
    additives_n: num(raw.additives_n) ?? undefined,
    allergens_tags: Array.isArray(raw.allergens_tags)
      ? (raw.allergens_tags as string[])
      : undefined,
    nutriscore_grade:
      typeof raw.nutriscore_grade === "string"
        ? raw.nutriscore_grade
        : typeof raw.nutrition_grades === "string"
          ? raw.nutrition_grades
          : undefined,
    nova_group: num(raw.nova_group) ?? undefined,
    categories_tags: Array.isArray(raw.categories_tags)
      ? (raw.categories_tags as string[])
      : undefined,
    countries_tags: Array.isArray(raw.countries_tags)
      ? (raw.countries_tags as string[])
      : undefined,
    nutriments: {
      "energy-kcal_100g": energyKcal ?? undefined,
      sugars_100g: sugars ?? undefined,
      sodium_100g: sodiumMg ?? undefined,
      proteins_100g:
        num(nutrimentsRaw.proteins_100g) ?? num(nutrimentsRaw.proteins) ?? undefined,
      carbohydrates_100g:
        num(nutrimentsRaw.carbohydrates_100g) ??
        num(nutrimentsRaw.carbohydrates) ??
        undefined,
      fat_100g: num(nutrimentsRaw.fat_100g) ?? num(nutrimentsRaw.fat) ?? undefined,
      fiber_100g:
        num(nutrimentsRaw.fiber_100g) ?? num(nutrimentsRaw.fiber) ?? undefined,
      "saturated-fat_100g":
        num(nutrimentsRaw["saturated-fat_100g"]) ??
        num(nutrimentsRaw["saturated-fat"]) ??
        undefined,
      salt_100g: num(nutrimentsRaw.salt_100g) ?? undefined,
    },
  };
}

/**
 * Compact FSANZ-style Health Star Rating approximation for general/non-dairy
 * foods from per-100g nutrients. Not the full category-specific calculator
 * (no FVNL % or oil/cheese/beverage tables). Used only for relative benchmarking
 * when official HSR is unavailable on OFF.
 */
function approximateHsrStars(product: ProductResult): number {
  const n = product.nutriments ?? {};
  const energyKcal = n["energy-kcal_100g"] ?? 0;
  const energyKj = energyKcal * 4.184;
  const satFat = n["saturated-fat_100g"] ?? 0;
  const sugars = n.sugars_100g ?? 0;
  const sodiumMg = n.sodium_100g ?? 0;
  const protein = n.proteins_100g ?? 0;
  const fiber = n.fiber_100g ?? 0;

  const energyPoints = thresholds(energyKj, [
    335, 670, 1005, 1340, 1675, 2010, 2345, 2680, 3015, 3350,
  ]);
  const satFatPoints = thresholds(satFat, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  const sugarPoints = thresholds(sugars, [
    5, 9, 13.5, 18, 22.5, 27, 31, 36, 40, 45,
  ]);
  const sodiumPoints = thresholds(sodiumMg, [
    90, 180, 270, 360, 450, 540, 630, 720, 810, 900,
  ]);
  const baseline = energyPoints + satFatPoints + sugarPoints + sodiumPoints;

  const fiberPoints = thresholds(fiber, [
    0.9, 1.9, 2.8, 3.7, 4.7, 5.4, 6.3, 7.3, 8.2, 9.2,
  ]);
  // Protein modifying points apply when baseline < 13 (simplified FSANZ rule).
  const proteinPoints =
    baseline < 13
      ? thresholds(protein, [1.6, 3.2, 4.8, 6.4, 8.0, 9.6, 11.2, 12.8, 14.4, 16.0])
      : 0;
  const finalPoints = Math.max(0, baseline - fiberPoints - proteinPoints);

  // Map final points → stars (general foods table, simplified).
  if (finalPoints <= -1) return 5;
  if (finalPoints === 0) return 4.5;
  if (finalPoints <= 2) return 4;
  if (finalPoints <= 4) return 3.5;
  if (finalPoints <= 6) return 3;
  if (finalPoints <= 8) return 2.5;
  if (finalPoints <= 10) return 2;
  if (finalPoints <= 12) return 1.5;
  if (finalPoints <= 15) return 1;
  return 0.5;
}

function thresholds(value: number, cuts: number[]): number {
  let points = 0;
  for (let i = 0; i < cuts.length; i++) {
    if (value > cuts[i]) points = i + 1;
  }
  return points;
}

function hsrOrdinal(stars: number): number {
  // 0.5..5 → 1..10 so higher is better, matching Nutri-Score ordinal direction.
  return Math.round(stars * 2);
}

async function fetchGradePage(
  grade: NutriGrade,
  page: number,
  pageSize: number,
): Promise<Record<string, unknown>[]> {
  const url = new URL(OFF_SEARCH);
  url.searchParams.set("nutrition_grades_tags", grade);
  url.searchParams.set("page", String(page));
  url.searchParams.set("page_size", String(pageSize));
  url.searchParams.set("fields", FIELDS);
  url.searchParams.set("sort_by", "unique_scans_n");

  let lastError: unknown;
  for (let attempt = 0; attempt < 6; attempt++) {
    try {
      const response = await fetch(url, {
        headers: {
          "User-Agent": USER_AGENT,
          Accept: "application/json",
        },
      });
      if (
        response.status === 401 ||
        response.status === 429 ||
        response.status >= 500
      ) {
        const wait = 1200 * 2 ** attempt;
        console.warn(
          `\nOFF HTTP ${response.status} grade=${grade} page=${page}; waiting ${wait}ms`,
        );
        await sleep(wait);
        continue;
      }
      if (!response.ok) {
        throw new Error(
          `OFF HTTP ${response.status} for grade=${grade} page=${page}`,
        );
      }
      const data = (await response.json()) as { products?: unknown[] };
      return Array.isArray(data.products)
        ? data.products.filter(
            (p): p is Record<string, unknown> => !!p && typeof p === "object",
          )
        : [];
    } catch (error) {
      lastError = error;
      const wait = 1000 * 2 ** attempt;
      console.warn(`\nFetch error; waiting ${wait}ms: ${String(error)}`);
      await sleep(wait);
    }
  }
  throw lastError instanceof Error
    ? lastError
    : new Error(`OFF fetch failed for grade=${grade} page=${page}`);
}

async function collectProducts(
  perGrade: number,
  pageSize: number,
): Promise<Map<string, { product: ProductResult; grade: NutriGrade }>> {
  const collected = new Map<
    string,
    { product: ProductResult; grade: NutriGrade }
  >();

  for (const grade of GRADES) {
    let page = 1;
    let guard = 0;
    while (
      [...collected.values()].filter((v) => v.grade === grade).length < perGrade &&
      guard < 40
    ) {
      guard += 1;
      process.stdout.write(
        `\rFetching Nutri-Score ${grade.toUpperCase()} page ${page}… (${collected.size} total)`,
      );
      let products: Record<string, unknown>[] = [];
      try {
        products = await fetchGradePage(grade, page, pageSize);
      } catch (error) {
        console.warn(
          `\nGiving up on grade=${grade} page=${page}: ${String(error)}`,
        );
        break;
      }
      if (products.length === 0) break;

      for (const raw of products) {
        const product = toProductResult(raw);
        if (!product) continue;
        const gradeFromProduct = (
          product.nutriscore_grade ?? grade
        ).toLowerCase() as NutriGrade;
        if (!GRADES.includes(gradeFromProduct)) continue;
        if (collected.has(product.code)) continue;
        if (
          [...collected.values()].filter((v) => v.grade === gradeFromProduct)
            .length >= perGrade
        ) {
          continue;
        }
        collected.set(product.code, {
          product,
          grade: gradeFromProduct,
        });
      }
      page += 1;
      await sleep(900);
    }
    await sleep(1200);
  }
  process.stdout.write("\n");
  return collected;
}

function pearson(xs: number[], ys: number[]): number {
  const n = xs.length;
  if (n < 3) return Number.NaN;
  const meanX = xs.reduce((a, b) => a + b, 0) / n;
  const meanY = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let denX = 0;
  let denY = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - meanX;
    const dy = ys[i] - meanY;
    num += dx * dy;
    denX += dx * dx;
    denY += dy * dy;
  }
  if (denX <= 0 || denY <= 0) return Number.NaN;
  return num / Math.sqrt(denX * denY);
}

function spearman(xs: number[], ys: number[]): number {
  const n = xs.length;
  if (n < 3) return Number.NaN;
  const rank = (values: number[]) => {
    const sorted = values
      .map((value, index) => ({ value, index }))
      .sort((a, b) => a.value - b.value);
    const ranks = new Array<number>(n);
    let i = 0;
    while (i < n) {
      let j = i;
      while (j + 1 < n && sorted[j + 1].value === sorted[i].value) j += 1;
      const avg = (i + j + 2) / 2;
      for (let k = i; k <= j; k++) ranks[sorted[k].index] = avg;
      i = j + 1;
    }
    return ranks;
  };
  return pearson(rank(xs), rank(ys));
}

function mean(values: number[]): number {
  return values.length
    ? values.reduce((a, b) => a + b, 0) / values.length
    : Number.NaN;
}

function round(n: number, digits = 3): number {
  if (!Number.isFinite(n)) return n;
  const f = 10 ** digits;
  return Math.round(n * f) / f;
}

function foodscanBand(score: number): NutriGrade {
  if (score >= 80) return "a";
  if (score >= 65) return "b";
  if (score >= 50) return "c";
  if (score >= 35) return "d";
  return "e";
}

function confusion(
  rows: Row[],
  actual: (row: Row) => string,
  predicted: (row: Row) => string,
  labels: readonly string[],
) {
  const matrix: Record<string, Record<string, number>> = {};
  for (const a of labels) {
    matrix[a] = {};
    for (const p of labels) matrix[a][p] = 0;
  }
  let exact = 0;
  let withinOne = 0;
  for (const row of rows) {
    const a = actual(row);
    const p = predicted(row);
    matrix[a][p] += 1;
    if (a === p) exact += 1;
    const ai = labels.indexOf(a);
    const pi = labels.indexOf(p);
    if (ai >= 0 && pi >= 0 && Math.abs(ai - pi) <= 1) withinOne += 1;
  }
  return {
    matrix,
    exactAgreement: exact / rows.length,
    withinOneGrade: withinOne / rows.length,
  };
}

async function main() {
  const { perGrade, pageSize } = parseArgs();
  const target = perGrade * GRADES.length;
  console.log(
    `FoodScan nutrition-framework benchmark\nTarget ≈ ${target} products (${perGrade}/Nutri-Score grade), page_size=${pageSize}`,
  );

  const collected = await collectProducts(perGrade, pageSize);
  console.log(`Scoring ${collected.size} products with FoodScan v3…`);

  const rows: Row[] = [];
  let i = 0;
  for (const { product, grade } of collected.values()) {
    i += 1;
    if (i % 250 === 0 || i === collected.size) {
      process.stdout.write(`\rScored ${i}/${collected.size}`);
    }
    const analysis = analyzeProduct(null, product);
    const hsrStars = approximateHsrStars(product);
    rows.push({
      code: product.code,
      name: product.product_name ?? "",
      nutriGrade: grade,
      nutriOrdinal: nutriOrdinal(grade) ?? 0,
      foodscanOverall: analysis.overallScore,
      foodscanNutrition: analysis.subscores.nutrition,
      foodscanProcessing: analysis.subscores.processing,
      foodscanAdditives: analysis.subscores.additives,
      hsrStars,
      hsrOrdinal: hsrOrdinal(hsrStars),
      novaGroup: product.nova_group ?? null,
    });
  }
  process.stdout.write("\n");

  const nutriX = rows.map((r) => r.nutriOrdinal);
  const hsrX = rows.map((r) => r.hsrOrdinal);
  const overallY = rows.map((r) => r.foodscanOverall);
  const nutritionY = rows.map((r) => r.foodscanNutrition);

  const byGrade: Record<string, { n: number; meanOverall: number; meanNutrition: number }> =
    {};
  for (const grade of GRADES) {
    const subset = rows.filter((r) => r.nutriGrade === grade);
    byGrade[grade] = {
      n: subset.length,
      meanOverall: round(mean(subset.map((r) => r.foodscanOverall)), 2),
      meanNutrition: round(mean(subset.map((r) => r.foodscanNutrition)), 2),
    };
  }

  const nutriConfusion = confusion(
    rows,
    (r) => r.nutriGrade,
    (r) => foodscanBand(r.foodscanNutrition),
    GRADES,
  );
  const overallConfusion = confusion(
    rows,
    (r) => r.nutriGrade,
    (r) => foodscanBand(r.foodscanOverall),
    GRADES,
  );

  const report = {
    generatedAt: new Date().toISOString(),
    foodscanScoringVersion: 3,
    sampleSize: rows.length,
    perGradeTarget: perGrade,
    notes: [
      "Nutri-Score grades come from Open Food Facts (official / computed by OFF).",
      "Health Star Rating values are an FSANZ-style approximation from per-100g nutrients (not official category-specific HSR).",
      "Fairer Nutri-Score comparison uses FoodScan nutrition subscore (nutrition-only), not the full multi-factor overall score.",
      "Profile is null: no personalization in this benchmark.",
    ],
    countsByNutriGrade: byGrade,
    correlations: {
      foodscanNutrition_vs_nutriScore: {
        pearson: round(pearson(nutritionY, nutriX)),
        spearman: round(spearman(nutritionY, nutriX)),
      },
      foodscanOverall_vs_nutriScore: {
        pearson: round(pearson(overallY, nutriX)),
        spearman: round(spearman(overallY, nutriX)),
      },
      foodscanNutrition_vs_hsrApprox: {
        pearson: round(pearson(nutritionY, hsrX)),
        spearman: round(spearman(nutritionY, hsrX)),
      },
      foodscanOverall_vs_hsrApprox: {
        pearson: round(pearson(overallY, hsrX)),
        spearman: round(spearman(overallY, hsrX)),
      },
      nutriScore_vs_hsrApprox: {
        pearson: round(pearson(nutriX, hsrX)),
        spearman: round(spearman(nutriX, hsrX)),
      },
    },
    agreement: {
      nutritionSubscore_vs_nutriGrade: {
        exact: round(nutriConfusion.exactAgreement, 4),
        withinOneGrade: round(nutriConfusion.withinOneGrade, 4),
        confusionMatrix: nutriConfusion.matrix,
      },
      overallScore_vs_nutriGrade: {
        exact: round(overallConfusion.exactAgreement, 4),
        withinOneGrade: round(overallConfusion.withinOneGrade, 4),
        confusionMatrix: overallConfusion.matrix,
      },
    },
    meanHsrStarsByNutriGrade: Object.fromEntries(
      GRADES.map((grade) => [
        grade,
        round(
          mean(rows.filter((r) => r.nutriGrade === grade).map((r) => r.hsrStars)),
          2,
        ),
      ]),
    ),
  };

  const outDir = join(process.cwd(), "scripts", "benchmark-output");
  mkdirSync(outDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const jsonPath = join(outDir, `benchmark-${stamp}.json`);
  const csvPath = join(outDir, `benchmark-${stamp}.csv`);
  const latestJson = join(outDir, "latest.json");
  const reportMd = join(outDir, "latest-report.md");

  writeFileSync(jsonPath, JSON.stringify({ report, rows }, null, 2));
  writeFileSync(latestJson, JSON.stringify({ report, rows }, null, 2));
  writeFileSync(
    csvPath,
    [
      "code,name,nutri_grade,nutri_ordinal,foodscan_overall,foodscan_nutrition,foodscan_processing,foodscan_additives,hsr_stars_approx,hsr_ordinal,nova_group",
      ...rows.map((r) =>
        [
          r.code,
          JSON.stringify(r.name),
          r.nutriGrade,
          r.nutriOrdinal,
          r.foodscanOverall,
          r.foodscanNutrition,
          r.foodscanProcessing,
          r.foodscanAdditives,
          r.hsrStars,
          r.hsrOrdinal,
          r.novaGroup ?? "",
        ].join(","),
      ),
    ].join("\n"),
  );

  const md = `# FoodScan vs Nutri-Score / HSR benchmark

Generated: ${report.generatedAt}
Sample size: **${report.sampleSize}** Open Food Facts products (stratified by Nutri-Score A–E)
FoodScan scoring version: **${report.foodscanScoringVersion}**

## Notes
${report.notes.map((n) => `- ${n}`).join("\n")}

## Sample by Nutri-Score grade
| Grade | n | Mean FoodScan overall | Mean FoodScan nutrition |
|------|---:|---:|---:|
${GRADES.map(
  (g) =>
    `| ${g.toUpperCase()} | ${byGrade[g].n} | ${byGrade[g].meanOverall} | ${byGrade[g].meanNutrition} |`,
).join("\n")}

## Correlations (higher FoodScan / higher Nutri ordinal / higher HSR = better)
| Pair | Pearson | Spearman |
|------|--------:|---------:|
| FoodScan nutrition vs Nutri-Score | ${report.correlations.foodscanNutrition_vs_nutriScore.pearson} | ${report.correlations.foodscanNutrition_vs_nutriScore.spearman} |
| FoodScan overall vs Nutri-Score | ${report.correlations.foodscanOverall_vs_nutriScore.pearson} | ${report.correlations.foodscanOverall_vs_nutriScore.spearman} |
| FoodScan nutrition vs HSR approx | ${report.correlations.foodscanNutrition_vs_hsrApprox.pearson} | ${report.correlations.foodscanNutrition_vs_hsrApprox.spearman} |
| FoodScan overall vs HSR approx | ${report.correlations.foodscanOverall_vs_hsrApprox.pearson} | ${report.correlations.foodscanOverall_vs_hsrApprox.spearman} |
| Nutri-Score vs HSR approx | ${report.correlations.nutriScore_vs_hsrApprox.pearson} | ${report.correlations.nutriScore_vs_hsrApprox.spearman} |

## Grade agreement (FoodScan nutrition banded A–E vs Nutri-Score)
- Exact agreement: **${(report.agreement.nutritionSubscore_vs_nutriGrade.exact * 100).toFixed(1)}%**
- Within one grade: **${(report.agreement.nutritionSubscore_vs_nutriGrade.withinOneGrade * 100).toFixed(1)}%**

## Grade agreement (FoodScan overall banded A–E vs Nutri-Score)
- Exact agreement: **${(report.agreement.overallScore_vs_nutriGrade.exact * 100).toFixed(1)}%**
- Within one grade: **${(report.agreement.overallScore_vs_nutriGrade.withinOneGrade * 100).toFixed(1)}%**

## Artifacts
- \`${jsonPath}\`
- \`${csvPath}\`
`;

  writeFileSync(reportMd, md);

  console.log("\n=== Benchmark summary ===");
  console.log(`Products: ${rows.length}`);
  console.log(
    `Nutrition subscore ↔ Nutri-Score Spearman: ${report.correlations.foodscanNutrition_vs_nutriScore.spearman}`,
  );
  console.log(
    `Overall score ↔ Nutri-Score Spearman: ${report.correlations.foodscanOverall_vs_nutriScore.spearman}`,
  );
  console.log(
    `Nutrition subscore ↔ HSR approx Spearman: ${report.correlations.foodscanNutrition_vs_hsrApprox.spearman}`,
  );
  console.log(
    `Nutrition vs Nutri exact / ±1 grade: ${(report.agreement.nutritionSubscore_vs_nutriGrade.exact * 100).toFixed(1)}% / ${(report.agreement.nutritionSubscore_vs_nutriGrade.withinOneGrade * 100).toFixed(1)}%`,
  );
  console.log(`Report: ${reportMd}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
