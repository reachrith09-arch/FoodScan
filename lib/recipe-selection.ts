import type { NormalizedRecipe, RecipeIngredient } from "@/types/recipe";

const STOP = new Set([
  "and",
  "the",
  "with",
  "from",
  "style",
  "homemade",
  "recipe",
  "meal",
  "bowl",
  "plate",
  "dish",
  "food",
  "for",
  "over",
]);

/** Snack/garnish tokens that rarely belong in a healthier home alternative. */
const JUNK_GARNISH =
  /\b(pretzel|pretzels|dorito|chip|chips|cracker|crackers|candy|oreo|marshmallow|gummy|cookie|cookies|ice cream|soda|cola)\b/i;

/** Everyday pantry staples we keep even if not named in the scan. */
const STAPLE =
  /\b(salt|pepper|oil|olive oil|vinegar|garlic|onion|lemon|lime|soy sauce|tamari|ginger|herb|herbs|spice|spices|water|stock|broth|rice|noodle|noodles|pasta|flour|egg|eggs|butter|yogurt|tofu|bean|beans|lentil|chickpea|tomato|lettuce|spinach|cabbage|carrot|cucumber|avocado|chicken|beef|pork|fish|salmon|shrimp|tofu)\b/i;

const REPUTABLE_HOST =
  /\b(bbcgoodfood\.com|nytimes\.com|cooking\.nytimes\.com|eatingwell\.com|bonappetit\.com|seriouseats\.com|simplyrecipes\.com|loveandlemons\.com|cookieandkate\.com|minimalistbaker\.com|foodnetwork\.com|americastestkitchen\.com|cooksillustrated\.com|thekitchn\.com|budgetbytes\.com|themealdb\.com)\b/i;

function tokens(value: string): string[] {
  return value
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .split(/\s+/)
    .filter((token) => token.length > 2 && !STOP.has(token));
}

function overlapScore(candidate: string, referenceTokens: readonly string[]): number {
  if (referenceTokens.length === 0) return 0;
  const hay = new Set(tokens(candidate));
  let hits = 0;
  for (const token of referenceTokens) {
    if (hay.has(token)) hits += 1;
  }
  return hits / referenceTokens.length;
}

/**
 * Search query biased toward easy healthier alternatives of the scanned meal,
 * not an exact reprint of whatever was eaten.
 */
export function healthierRecipeSearchQuery(
  mealTitle: string,
  mealFoods: readonly string[] = [],
): string {
  const titleCore = mealTitle
    .trim()
    .replace(/\s+/g, " ")
    .replace(/\b(mcdonald'?s|wendy'?s|burger king|kfc|taco bell|chipotle)\b/gi, "")
    .replace(/\s+/g, " ")
    .trim();
  const foodHint = mealFoods
    .map((food) => food.trim())
    .filter(Boolean)
    .slice(0, 3)
    .join(" ");
  const base = (titleCore || foodHint || "vegetable bowl").slice(0, 80);
  return `healthy easy ${base}`.replace(/\s+/g, " ").trim().slice(0, 120);
}

export function scoreRecipeCandidate(
  recipe: NormalizedRecipe,
  mealTitle: string,
  mealFoods: readonly string[],
): number {
  const mealTokens = [
    ...new Set([...tokens(mealTitle), ...mealFoods.flatMap((food) => tokens(food))]),
  ];
  const ingredientBlob = recipe.ingredients
    .map((ingredient) => `${ingredient.name} ${ingredient.original}`)
    .join(" ");
  const titleOverlap = overlapScore(recipe.title, mealTokens);
  const ingredientOverlap = overlapScore(ingredientBlob, mealTokens);

  let score = titleOverlap * 45 + ingredientOverlap * 35;

  const minutes = recipe.readyInMinutes;
  if (minutes != null) {
    if (minutes <= 30) score += 12;
    else if (minutes <= 45) score += 8;
    else if (minutes <= 60) score += 3;
    else score -= 10;
  }

  const ingredientCount = recipe.ingredients.length;
  if (ingredientCount > 0 && ingredientCount <= 10) score += 8;
  else if (ingredientCount <= 14) score += 4;
  else if (ingredientCount >= 20) score -= 8;

  const steps = recipe.instructions.length;
  if (steps > 0 && steps <= 8) score += 5;
  else if (steps >= 14) score -= 5;

  if (recipe.sourceUrl && REPUTABLE_HOST.test(recipe.sourceUrl)) score += 10;
  if (recipe.source === "spoonacular") score += 2;

  const diets = recipe.diets.join(" ").toLowerCase();
  if (/\b(vegetarian|vegan|mediterranean)\b/.test(diets)) score += 3;

  // Penalize snack/garnish ingredients that are not part of the scanned meal.
  const mealBlob = `${mealTitle} ${mealFoods.join(" ")}`.toLowerCase();
  if (JUNK_GARNISH.test(ingredientBlob) && !JUNK_GARNISH.test(mealBlob)) {
    score -= 40;
  }

  return score;
}

export function pickBestRecipe(
  recipes: readonly NormalizedRecipe[],
  mealTitle: string,
  mealFoods: readonly string[],
): NormalizedRecipe | null {
  if (recipes.length === 0) return null;
  const ranked = [...recipes].sort(
    (a, b) =>
      scoreRecipeCandidate(b, mealTitle, mealFoods) -
      scoreRecipeCandidate(a, mealTitle, mealFoods),
  );
  return ranked[0] ?? null;
}

/**
 * Drop snack/garnish lines that clearly don't belong on a healthier home cook
 * of the scanned meal (e.g. "To serve pretzels" on a noodle bowl). Keep normal
 * cook ingredients even when they differ — alternatives are intentional.
 */
export function filterIngredientsForMeal(
  ingredients: readonly RecipeIngredient[],
  mealTitle: string,
  mealFoods: readonly string[],
): RecipeIngredient[] {
  const mealBlob = `${mealTitle} ${mealFoods.join(" ")}`.toLowerCase();
  const kept = ingredients.filter((ingredient) => {
    const blob = `${ingredient.name} ${ingredient.original}`.toLowerCase();
    const instructional =
      /^(to serve|for serving|serve with|to garnish|for garnish|garnish(?:ed)? with|optional)\b/i.test(
        ingredient.original.trim(),
      );
    if (JUNK_GARNISH.test(blob) && !JUNK_GARNISH.test(mealBlob)) return false;
    if (instructional && !STAPLE.test(blob) && !JUNK_GARNISH.test(mealBlob)) {
      // Keep instructional lines only when they look like real meal food.
      const mealTokens = [
        ...new Set([
          ...tokens(mealTitle),
          ...mealFoods.flatMap((food) => tokens(food)),
        ]),
      ];
      return overlapScore(ingredient.name, mealTokens) > 0;
    }
    return true;
  });
  return kept.length > 0 ? kept : [...ingredients];
}

export function filterRecipeForMeal(
  recipe: NormalizedRecipe,
  mealTitle: string,
  mealFoods: readonly string[],
): NormalizedRecipe {
  return {
    ...recipe,
    ingredients: filterIngredientsForMeal(
      recipe.ingredients,
      mealTitle,
      mealFoods,
    ),
  };
}
