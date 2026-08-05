# FoodScan vs Nutri-Score / HSR benchmark

Generated: 2026-08-05T00:47:17.144Z  
Sample size: **1787** Open Food Facts products (stratified by Nutri-Score A–E)  
FoodScan scoring version: **3**

## How to reproduce

```bash
pnpm run benchmark:scores -- --per-grade 500 --page-size 50
```

Optional resume/fill helper (when OFF rate-limits mid-run):

```bash
pnpm exec tsx scripts/benchmark-fill-grades.ts
```

## Notes

- Nutri-Score grades come from Open Food Facts (official / computed by OFF).
- Health Star Rating values are an **FSANZ-style approximation** from per-100g nutrients (not the full official category-specific HSR calculator; OFF rarely exposes official HSR globally).
- The fairest Nutri-Score comparison uses FoodScan’s **nutrition subscore** (nutrition-only), not the full multi-factor overall score (which also includes allergens, additives, processing, diet fit).
- Profile is `null`: no personalization in this benchmark.
- Open Food Facts returned intermittent HTTP 503/401 during collection; grade **E** is under-sampled (n=49). Correlations remain informative but grade-agreement for E should be interpreted cautiously.

## Sample by Nutri-Score grade

| Grade | n | Mean FoodScan overall | Mean FoodScan nutrition |
|------|---:|---:|---:|
| A | 484 | 83.37 | 83.33 |
| B | 337 | 79.61 | 76.84 |
| C | 483 | 74.66 | 69.13 |
| D | 434 | 69.06 | 57.42 |
| E | 49 | 63.37 | 43.88 |

Monotonic pattern: worse Nutri-Score grades → lower mean FoodScan scores (expected direction).

## Correlations

Higher FoodScan / higher Nutri ordinal / higher HSR = better.

| Pair | Pearson | Spearman |
|------|--------:|---------:|
| FoodScan nutrition vs Nutri-Score | 0.683 | **0.674** |
| FoodScan overall vs Nutri-Score | 0.693 | **0.698** |
| FoodScan nutrition vs HSR approx | 0.746 | **0.739** |
| FoodScan overall vs HSR approx | 0.650 | 0.654 |
| Nutri-Score vs HSR approx | 0.633 | 0.665 |

## Grade agreement

FoodScan scores banded to A–E for comparison (`≥80 A`, `≥65 B`, `≥50 C`, `≥35 D`, else E).

### Nutrition subscore vs Nutri-Score

- Exact agreement: **40.2%**
- Within one grade: **87.5%**

### Overall score vs Nutri-Score

- Exact agreement: **30.7%**
- Within one grade: **74.4%**

Lower exact agreement for the overall score is expected: FoodScan is intentionally multi-factor (processing/additives/allergens), while Nutri-Score is a nutrition-quality label.

## Interpretation

1. FoodScan **tracks** Nutri-Score and HSR-style nutrient ranking in the right direction (Spearman ~0.67–0.74).
2. It is **not interchangeable** with Nutri-Score (exact grade match ~40% on nutrition alone).
3. Stronger alignment with the HSR approximation on the nutrition subscore suggests FoodScan’s nutrient penalties behave similarly to established nutrient-profiling ideas.
4. This supports describing FoodScan as an **algorithmic comparison tool informed by nutrition science**, not a validated clinical instrument or a Nutri-Score clone.

## Artifacts

- `scripts/benchmark-output/latest.json` (full rows + report object; gitignored)
- `scripts/benchmark-output/latest-report.md` (this file)
- Timestamped CSV/JSON from the last full fetch run (gitignored)
