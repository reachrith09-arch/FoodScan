# FoodScan vs Nutri-Score / HSR benchmark

Generated: 2026-08-05T01:13:19.978Z
Sample size: **1304** Open Food Facts products (stratified by Nutri-Score A–E)
FoodScan scoring version: **3**

## Notes
- Nutri-Score grades come from Open Food Facts (official / computed by OFF).
- Health Star Rating values are an FSANZ-style approximation from per-100g nutrients (not official category-specific HSR).
- Fairer Nutri-Score comparison uses FoodScan nutrition subscore (nutrition-only), not the full multi-factor overall score.
- Profile is null: no personalization in this benchmark.

## Sample by Nutri-Score grade
| Grade | n | Mean FoodScan overall | Mean FoodScan nutrition |
|------|---:|---:|---:|
| A | 484 | 83.37 | 83.33 |
| B | 483 | 79.76 | 77.2 |
| C | 98 | 74.82 | 69.17 |
| D | 95 | 68.42 | 56.32 |
| E | 144 | 62.15 | 42.3 |

## Correlations (higher FoodScan / higher Nutri ordinal / higher HSR = better)
| Pair | Pearson | Spearman |
|------|--------:|---------:|
| FoodScan nutrition vs Nutri-Score | 0.762 | 0.629 |
| FoodScan overall vs Nutri-Score | 0.743 | 0.642 |
| FoodScan nutrition vs HSR approx | 0.835 | 0.738 |
| FoodScan overall vs HSR approx | 0.731 | 0.643 |
| Nutri-Score vs HSR approx | 0.717 | 0.59 |

## Grade agreement (FoodScan nutrition banded A–E vs Nutri-Score)
- Exact agreement: **48.8%**
- Within one grade: **92.6%**

## Grade agreement (FoodScan overall banded A–E vs Nutri-Score)
- Exact agreement: **45.8%**
- Within one grade: **82.3%**

## Artifacts
- `/Users/santhoshkumarkandasamy/Downloads/FoodScan/scripts/benchmark-output/benchmark-2026-08-05T01-13-19-993Z.json`
- `/Users/santhoshkumarkandasamy/Downloads/FoodScan/scripts/benchmark-output/benchmark-2026-08-05T01-13-19-993Z.csv`
