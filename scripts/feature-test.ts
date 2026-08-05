import assert from "node:assert/strict";
import { getMergedMealProduct } from "../lib/meal-score";
import { getRecipeProfileConflicts } from "../lib/recipe-compatibility";
import { selectRecipeSourceMeals } from "../lib/recipe-history";
import { analyzeProduct } from "../lib/scoring";
import {
  normalizeShoppingListName,
  shoppingListDedupeKey,
} from "../lib/shopping-list-normalize";
import type { ScanResult } from "../types/food";
import { savedRecipeSchema } from "../types/recipe";

function meal(
  id: string,
  title: string,
  score: number,
  timestamp: number,
): ScanResult {
  return {
    id,
    timestamp,
    source: "photo",
    product: { code: id, product_name: title },
    healthRisks: [],
    mealDishSummary: title,
    mealIngredients: [{ name: "ingredient", cookingMethod: "baked" }],
    analysis: { overallScore: score } as ScanResult["analysis"],
  };
}

assert.equal(normalizeShoppingListName("  brown   rice  "), "brown rice");
assert.equal(
  shoppingListDedupeKey("Brown Rice"),
  shoppingListDedupeKey(" brown  rice "),
);

const history = [
  meal("excellent", "Vegetable bowl", 90, 4),
  meal("low", "Creamy pasta", 30, 3),
  meal("mid", "Tomato pasta", 60, 2),
  meal("duplicate", " tomato   pasta ", 55, 1),
];
const originalOrder = history.map((item) => item.id);
const selected = selectRecipeSourceMeals(history);
assert.deepEqual(
  history.map((item) => item.id),
  originalOrder,
);
assert.deepEqual(
  selected.map((item) => item.id),
  ["mid", "low", "excellent"],
);

const ingredient = {
  id: null,
  name: "tomato",
  original: "2 tomatoes",
  amount: 2,
  unit: "",
  aisle: null,
  meta: [],
};
const baseRecipe = {
  source: "static" as const,
  id: 1,
  title: "Tomato pasta",
  imageUrl: null,
  sourceUrl: null,
  servings: 2,
  readyInMinutes: 20,
  summary: "",
  diets: [],
  dishTypes: [],
  cuisines: [],
  ingredients: [ingredient],
  instructions: ["Cook."],
  nutrition: [],
  warnings: [],
};
const parsed = savedRecipeSchema.parse({
  id: "saved-1",
  sourceScanId: "scan-1",
  sourceMealTitle: "Pasta",
  sourceMealScore: 60,
  sourceMealType: "dinner",
  rationale: "A practical alternative.",
  baseRecipe,
  adaptation: {
    baseRecipeId: 1,
    title: "Tomato pasta",
    ingredients: [ingredient],
    instructions: ["Cook."],
    changes: [],
    warnings: [],
    note: "",
  },
  usedAiAdaptation: false,
  usedStaticFallback: true,
  createdAt: 1,
});
assert.equal(parsed.lastViewedAt, null);
assert.equal(parsed.cookedAt, null);
assert.equal(parsed.shoppingListAddedAt, null);

const lowEnergy = {
  code: "low",
  product_name: "Low energy",
  nutriments: { "energy-kcal_100g": 100 },
};
const highEnergy = {
  code: "high",
  product_name: "High energy",
  nutriments: { "energy-kcal_100g": 500 },
};
const mergedWithFirstConfidence = getMergedMealProduct([
  { product: lowEnergy, portionGrams: 100, confidence: 10 },
  { product: highEnergy, portionGrams: 100, confidence: 100 },
]);
const mergedWithSwappedConfidence = getMergedMealProduct([
  { product: lowEnergy, portionGrams: 100, confidence: 100 },
  { product: highEnergy, portionGrams: 100, confidence: 10 },
]);
assert.equal(
  mergedWithFirstConfidence.nutriments?.["energy-kcal_100g"],
  mergedWithSwappedConfidence.nutriments?.["energy-kcal_100g"],
);

const nutritiousUltraProcessed = analyzeProduct(null, {
  code: "nova-four",
  product_name: "Fortified test food",
  nova_group: 4,
  ingredients_text: "whole grain, fiber, protein",
  additives_tags: [],
  nutriments: {
    "energy-kcal_100g": 100,
    sugars_100g: 0,
    sodium_100g: 0,
    fiber_100g: 10,
    proteins_100g: 10,
    fat_100g: 1,
  },
});
assert.ok(
  nutritiousUltraProcessed.overallScore > 70,
  "NOVA must influence the weighted score without imposing a hard ceiling",
);
assert.equal(nutritiousUltraProcessed.scoringVersion, 3);
assert.ok(
  nutritiousUltraProcessed.subscores.processing >= 30,
  "Ultra-processed mapping should remain a moderate continuous factor",
);

const restrictedAdditive = analyzeProduct(null, {
  code: "restricted-additive",
  product_name: "Restricted additive test",
  ingredients_text: "water, E102",
  additives_tags: ["en:e102"],
  additives_n: 1,
  nutriments: { "energy-kcal_100g": 10, sugars_100g: 0, sodium_100g: 0 },
});
const unclassifiedAdditive = analyzeProduct(null, {
  code: "unclassified-additive",
  product_name: "Unclassified additive test",
  ingredients_text: "water, E330",
  additives_tags: ["en:e330"],
  additives_n: 1,
  nutriments: { "energy-kcal_100g": 10, sugars_100g: 0, sodium_100g: 0 },
});
assert.ok(
  restrictedAdditive.subscores.additives <
    unclassifiedAdditive.subscores.additives,
  "Regulatory evidence should matter more than additive count alone",
);

const chickenRecipe = {
  ingredients: [
    {
      name: "chicken breast",
      original: "2 chicken breasts",
    },
  ],
};
assert.deepEqual(
  getRecipeProfileConflicts(chickenRecipe, {
    allergies: [],
    conditions: [],
    dietaryPreferences: ["vegan"],
    goals: [],
  }),
  ["vegan diet"],
);
assert.deepEqual(
  getRecipeProfileConflicts(chickenRecipe, {
    allergies: [],
    conditions: [],
    dietaryPreferences: ["halal"],
    goals: [],
  }),
  ["halal diet"],
);
assert.deepEqual(
  getRecipeProfileConflicts(
    {
      ingredients: [
        { name: "peanut butter", original: "2 tbsp peanut butter" },
      ],
    },
    {
      allergies: ["peanuts"],
      conditions: [],
      dietaryPreferences: [],
      goals: [],
    },
  ),
  ["peanut"],
);
assert.deepEqual(
  getRecipeProfileConflicts(baseRecipe, {
    allergies: ["peanuts"],
    conditions: [],
    dietaryPreferences: ["vegetarian"],
    goals: [],
  }),
  [],
);

console.log("Feature contract checks passed.");
