/**
 * Resume helper: fill underrepresented Nutri-Score grades into latest.json
 * and rewrite the summary report.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { analyzeProduct } from "../lib/scoring";
import type { ProductResult } from "../types/food";

const USER_AGENT =
  "FoodScanBenchmark/1.0 (research comparison; https://github.com/openfoodfacts)";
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

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function num(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function nutriOrdinal(grade: string): number {
  const map: Record<string, number> = { a: 5, b: 4, c: 3, d: 2, e: 1 };
  return map[grade] ?? 0;
}

function thresholds(value: number, cuts: number[]): number {
  let points = 0;
  for (let i = 0; i < cuts.length; i++) if (value > cuts[i]) points = i + 1;
  return points;
}

function approximateHsrStars(product: ProductResult): number {
  const n = product.nutriments ?? {};
  const energyKj = (n["energy-kcal_100g"] ?? 0) * 4.184;
  const satFat = n["saturated-fat_100g"] ?? 0;
  const sugars = n.sugars_100g ?? 0;
  const sodiumMg = n.sodium_100g ?? 0;
  const protein = n.proteins_100g ?? 0;
  const fiber = n.fiber_100g ?? 0;
  const baseline =
    thresholds(energyKj, [335, 670, 1005, 1340, 1675, 2010, 2345, 2680, 3015, 3350]) +
    thresholds(satFat, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]) +
    thresholds(sugars, [5, 9, 13.5, 18, 22.5, 27, 31, 36, 40, 45]) +
    thresholds(sodiumMg, [90, 180, 270, 360, 450, 540, 630, 720, 810, 900]);
  const fiberPoints = thresholds(fiber, [
    0.9, 1.9, 2.8, 3.7, 4.7, 5.4, 6.3, 7.3, 8.2, 9.2,
  ]);
  const proteinPoints =
    baseline < 13
      ? thresholds(protein, [1.6, 3.2, 4.8, 6.4, 8.0, 9.6, 11.2, 12.8, 14.4, 16.0])
      : 0;
  const finalPoints = Math.max(0, baseline - fiberPoints - proteinPoints);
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

function toProduct(raw: Record<string, unknown>): ProductResult | null {
  const code = String(raw.code ?? "").trim();
  if (!code) return null;
  const nr =
    raw.nutriments && typeof raw.nutriments === "object"
      ? (raw.nutriments as Record<string, unknown>)
      : {};
  const energyKcal =
    num(nr["energy-kcal_100g"]) ?? num(nr["energy-kcal"]);
  const sugars = num(nr.sugars_100g) ?? num(nr.sugars);
  const sodiumG =
    num(nr.sodium_100g) ??
    (num(nr.salt_100g) != null ? (num(nr.salt_100g) as number) * 0.4 : null);
  const sodiumMg = sodiumG != null ? sodiumG * 1000 : null;
  if (energyKcal == null && sugars == null && sodiumMg == null) return null;
  return {
    code,
    product_name: String(raw.product_name ?? ""),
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
    nutriments: {
      "energy-kcal_100g": energyKcal ?? undefined,
      sugars_100g: sugars ?? undefined,
      sodium_100g: sodiumMg ?? undefined,
      proteins_100g: num(nr.proteins_100g) ?? undefined,
      carbohydrates_100g: num(nr.carbohydrates_100g) ?? undefined,
      fat_100g: num(nr.fat_100g) ?? undefined,
      fiber_100g: num(nr.fiber_100g) ?? undefined,
      "saturated-fat_100g": num(nr["saturated-fat_100g"]) ?? undefined,
      salt_100g: num(nr.salt_100g) ?? undefined,
    },
  };
}

async function fetchPage(grade: string, page: number) {
  for (let attempt = 0; attempt < 8; attempt++) {
    const url = new URL("https://world.openfoodfacts.org/cgi/search.pl");
    url.searchParams.set("action", "process");
    url.searchParams.set("json", "1");
    url.searchParams.set("page", String(page));
    url.searchParams.set("page_size", "50");
    url.searchParams.set("fields", [
      "code",
      "product_name",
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
    ].join(","));
    url.searchParams.set("tagtype_0", "nutrition_grades");
    url.searchParams.set("tag_contains_0", "contains");
    url.searchParams.set("tag_0", grade);
    url.searchParams.set("sort_by", "unique_scans_n");
    const res = await fetch(url, {
      headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
    });
    if (res.status === 401 || res.status === 429 || res.status >= 500) {
      const wait = 2500 * 2 ** attempt;
      console.warn(`HTTP ${res.status}; wait ${wait}ms`);
      await sleep(wait);
      continue;
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as { products?: unknown[] };
    return Array.isArray(data.products)
      ? data.products.filter(
          (p): p is Record<string, unknown> => !!p && typeof p === "object",
        )
      : [];
  }
  return [];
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

function mean(values: number[]) {
  return values.length ? values.reduce((a, b) => a + b, 0) / values.length : NaN;
}
function round(n: number, d = 3) {
  if (!Number.isFinite(n)) return n;
  const f = 10 ** d;
  return Math.round(n * f) / f;
}
function foodscanBand(score: number): NutriGrade {
  if (score >= 80) return "a";
  if (score >= 65) return "b";
  if (score >= 50) return "c";
  if (score >= 35) return "d";
  return "e";
}

function rewriteReport(rows: Row[]) {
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
  const nutriX = rows.map((r) => r.nutriOrdinal);
  const hsrX = rows.map((r) => r.hsrOrdinal);
  const overallY = rows.map((r) => r.foodscanOverall);
  const nutritionY = rows.map((r) => r.foodscanNutrition);
  let exactN = 0;
  let withinN = 0;
  let exactO = 0;
  let withinO = 0;
  for (const row of rows) {
    const nb = foodscanBand(row.foodscanNutrition);
    const ob = foodscanBand(row.foodscanOverall);
    if (nb === row.nutriGrade) exactN += 1;
    if (ob === row.nutriGrade) exactO += 1;
    if (Math.abs(GRADES.indexOf(nb) - GRADES.indexOf(row.nutriGrade)) <= 1)
      withinN += 1;
    if (Math.abs(GRADES.indexOf(ob) - GRADES.indexOf(row.nutriGrade)) <= 1)
      withinO += 1;
  }
  const report = {
    generatedAt: new Date().toISOString(),
    foodscanScoringVersion: 3,
    sampleSize: rows.length,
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
        exact: round(exactN / rows.length, 4),
        withinOneGrade: round(withinN / rows.length, 4),
      },
      overallScore_vs_nutriGrade: {
        exact: round(exactO / rows.length, 4),
        withinOneGrade: round(withinO / rows.length, 4),
      },
    },
  };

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
`;

  const outDir = join(process.cwd(), "scripts", "benchmark-output");
  writeFileSync(join(outDir, "latest.json"), JSON.stringify({ report, rows }));
  writeFileSync(join(outDir, "latest-report.md"), md);
  console.log(md);
}

async function main() {
  const latestPath = join(process.cwd(), "scripts", "benchmark-output", "latest.json");
  const latest = JSON.parse(readFileSync(latestPath, "utf8")) as {
    rows: Row[];
  };
  const existing = new Set(latest.rows.map((r) => r.code));
  const target = 500;
  const counts: Record<string, number> = { a: 0, b: 0, c: 0, d: 0, e: 0 };
  for (const row of latest.rows) counts[row.nutriGrade] += 1;
  console.log("Starting counts", counts);

  for (const grade of GRADES) {
    let page = 1;
    let guard = 0;
    while ((counts[grade] || 0) < target && guard < 30) {
      guard += 1;
      process.stdout.write(
        `\rFill ${grade} page ${page} n=${counts[grade]} total=${latest.rows.length}`,
      );
      const products = await fetchPage(grade, page);
      if (!products.length) break;
      for (const raw of products) {
        if ((counts[grade] || 0) >= target) break;
        const product = toProduct(raw);
        if (!product || existing.has(product.code)) continue;
        const g = String(product.nutriscore_grade || grade).toLowerCase();
        if (g !== grade) continue;
        const analysis = analyzeProduct(null, product);
        const hsr = approximateHsrStars(product);
        latest.rows.push({
          code: product.code,
          name: product.product_name ?? "",
          nutriGrade: grade,
          nutriOrdinal: nutriOrdinal(grade),
          foodscanOverall: analysis.overallScore,
          foodscanNutrition: analysis.subscores.nutrition,
          foodscanProcessing: analysis.subscores.processing,
          foodscanAdditives: analysis.subscores.additives,
          hsrStars: hsr,
          hsrOrdinal: Math.round(hsr * 2),
          novaGroup: product.nova_group ?? null,
        });
        existing.add(product.code);
        counts[grade] += 1;
      }
      page += 1;
      await sleep(1800);
    }
    await sleep(2500);
  }
  process.stdout.write("\n");
  console.log("Final counts", counts, "total", latest.rows.length);
  rewriteReport(latest.rows);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
