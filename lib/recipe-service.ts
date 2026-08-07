import AsyncStorage from "@react-native-async-storage/async-storage";
import { MEAL_RECIPES, type MealRecipe } from "@/data/meal-recipes";
import { getAiThirdPartySharingConsent } from "@/lib/ai-third-party-consent";
import {
  getRecipeProfileConflicts,
  isRecipeCompatibleWithProfile,
} from "@/lib/recipe-compatibility";
import {
  filterIngredientsForMeal,
  filterRecipeForMeal,
  healthierRecipeSearchQuery,
  pickBestRecipe,
} from "@/lib/recipe-selection";
import { getScanResultTitle, isScannedMeal } from "@/lib/scan-display";
import { supabase } from "@/lib/supabase";
import type { HealthProfile, ScanResult } from "@/types/food";
import {
  type AdaptRecipeResponse,
  adaptRecipeRequestSchema,
  adaptRecipeResponseSchema,
  type FetchRecipeRequest,
  type FetchRecipeResponse,
  fetchRecipeRequestSchema,
  fetchRecipeResponseSchema,
  type NormalizedRecipe,
  type PriorMealContext,
  type RecipeAdaptation,
  type RecipeProfileContext,
  type SavedRecipe,
  type SpoonacularDiet,
  type SpoonacularIntolerance,
  savedRecipeBookSchema,
} from "@/types/recipe";

const RECIPE_BOOK_KEY = "RECIPE_BOOK_V1";
const MAX_RECIPE_BOOK_SIZE = 100;

export {
  getRecipeProfileConflicts,
  isRecipeCompatibleWithProfile,
} from "@/lib/recipe-compatibility";
export { selectRecipeSourceMeals } from "@/lib/recipe-history";

export type SavedRecipeMetadataPatch = Partial<
  Pick<SavedRecipe, "lastViewedAt" | "cookedAt" | "shoppingListAddedAt">
>;

const DIET_MAP: readonly [RegExp, SpoonacularDiet][] = [
  [/\blow[\s-]*fodmap\b/i, "low FODMAP"],
  [/\bgluten[\s-]*free\b/i, "gluten free"],
  [/\bketogenic\b|\bketo\b/i, "ketogenic"],
  [/\bpesc[ae]tarian\b/i, "pescetarian"],
  [/\blacto[\s-]*vegetarian\b/i, "lacto-vegetarian"],
  [/\bovo[\s-]*vegetarian\b/i, "ovo-vegetarian"],
  [/\bvegetarian\b/i, "vegetarian"],
  [/\bvegan\b/i, "vegan"],
  [/\bwhole[\s-]*30\b/i, "whole30"],
  [/\bpaleo\b/i, "paleo"],
  [/\bprimal\b/i, "primal"],
];

const INTOLERANCE_MAP: readonly [RegExp, SpoonacularIntolerance][] = [
  [
    /\b(tree nuts?|almonds?|cashews?|walnuts?|pecans?|pistachios?)\b/i,
    "tree nut",
  ],
  [/\bpeanuts?\b/i, "peanut"],
  [/\b(shellfish|shrimp|prawns?|crab|lobster)\b/i, "shellfish"],
  [/\bseafood\b|\bfish\b/i, "seafood"],
  [/\b(dairy|milk|lactose)\b/i, "dairy"],
  [/\b(eggs?)\b/i, "egg"],
  [/\b(gluten|celiac|coeliac)\b/i, "gluten"],
  [/\bwheat\b/i, "wheat"],
  [/\bsoy(a)?\b/i, "soy"],
  [/\bsesame\b/i, "sesame"],
  [/\bsulfites?\b/i, "sulfite"],
  [/\bgrains?\b/i, "grain"],
];

function uniqueTrimmed(values: readonly string[] | undefined, limit: number) {
  return [
    ...new Set(
      (values ?? [])
        .map((value) => value.trim())
        .filter(Boolean)
        .map((value) => value.slice(0, 100)),
    ),
  ].slice(0, limit);
}

function mapFirst<T>(
  values: readonly string[],
  mappings: readonly (readonly [RegExp, T])[],
): T[] {
  const mapped: T[] = [];
  for (const value of values) {
    const match = mappings.find(([pattern]) => pattern.test(value));
    if (match && !mapped.includes(match[1])) mapped.push(match[1]);
  }
  return mapped;
}

/**
 * Maps free-form FoodScan profile values to Spoonacular's fixed allowlists.
 * Unrecognized values are intentionally omitted instead of being guessed.
 */
export function mapHealthProfileToRecipeFilters(
  profile: HealthProfile | null,
): {
  diet?: SpoonacularDiet;
  intolerances: SpoonacularIntolerance[];
} {
  if (!profile) return { intolerances: [] };
  const diets = mapFirst(
    uniqueTrimmed(profile.dietaryPreferences, 20),
    DIET_MAP,
  );
  const restrictionValues = [
    ...uniqueTrimmed(profile.allergies, 20),
    ...uniqueTrimmed(profile.conditions, 20).filter((condition) =>
      /\b(celiac|coeliac|lactose intolerance)\b/i.test(condition),
    ),
  ];
  return {
    diet: diets[0],
    intolerances: mapFirst(restrictionValues, INTOLERANCE_MAP).slice(0, 12),
  };
}

/** Minimal, bounded profile context suitable for the adaptation function. */
export function mapHealthProfileToRecipeContext(
  profile: HealthProfile | null,
): RecipeProfileContext {
  if (!profile) return { allergies: [], diets: [], goals: [] };
  return {
    allergies: uniqueTrimmed(profile.allergies, 20),
    diets: uniqueTrimmed(profile.dietaryPreferences, 12),
    goals: uniqueTrimmed(profile.goals, 10),
  };
}

function requiredWarnings(
  recipe: NormalizedRecipe,
  context: RecipeProfileContext,
): string[] {
  const allergyWarnings = context.allergies.map(
    (allergy) =>
      `Allergy warning: ${allergy}. Verify all ingredient labels and cross-contact risk before serving.`,
  );
  return [...new Set([...recipe.warnings, ...allergyWarnings])];
}

export function createSafeRecipeAdaptation(
  recipe: NormalizedRecipe,
  context: RecipeProfileContext,
): RecipeAdaptation {
  return {
    baseRecipeId: recipe.id,
    title: recipe.title,
    ingredients: recipe.ingredients,
    instructions: recipe.instructions,
    changes: [],
    warnings: requiredWarnings(recipe, context),
    note: "Shown as a practical healthier home-cook option. The recipe could not be safely AI-adapted, so the original ingredients were preserved.",
  };
}

function requireSupabase() {
  if (!supabase) {
    throw new Error("Recipe service requires Supabase configuration.");
  }
  return supabase;
}

export async function fetchRecipes(
  request: FetchRecipeRequest,
): Promise<FetchRecipeResponse> {
  const payload = fetchRecipeRequestSchema.parse(request);
  const { data, error } = await requireSupabase().functions.invoke(
    "fetch-recipe",
    { body: payload },
  );
  if (error) throw new Error(`Recipe lookup failed: ${error.message}`);
  const parsed = fetchRecipeResponseSchema.safeParse(data);
  if (!parsed.success) throw new Error("Recipe lookup returned invalid data.");
  return parsed.data;
}

export async function fetchRecipesForProfile(
  query: string,
  profile: HealthProfile | null,
  limit = 5,
): Promise<FetchRecipeResponse> {
  const filters = mapHealthProfileToRecipeFilters(profile);
  const response = await fetchRecipes({ query, limit, ...filters });
  return {
    ...response,
    recipes: response.recipes.filter((recipe) =>
      isRecipeCompatibleWithProfile(recipe, profile),
    ),
  };
}

type MealDbMeal = Record<string, string | null | undefined>;

function mealDbSearchQueries(title: string): string[] {
  const clean = title.trim().replace(/\s+/g, " ").slice(0, 120);
  const category =
    clean.match(
      /\b(pasta|chicken|curry|soup|salad|rice|burger|pizza|salmon|beef|pork|taco|noodles?|stew|lentils?)\b/i,
    )?.[0] ?? "";
  const shorter = clean.split(/\bwith\b|,|—|-/i)[0]?.trim() ?? "";
  const healthyCategory = category ? `healthy ${category}` : "";
  return [
    ...new Set(
      [clean, shorter, healthyCategory, category].filter(
        (value) => value.length >= 2,
      ),
    ),
  ];
}

function mealDbInstructions(value: string): string[] {
  const clean = value.replace(/\r/g, "\n").trim();
  if (!clean) return [];
  const lines = clean
    .split(/\n+|(?<=[.!?])\s+(?=[A-Z0-9])/)
    .map((line) => line.replace(/^\s*(?:step\s*)?\d+[.):\-\s]*/i, "").trim())
    .filter((line) => line.length >= 4);
  return lines.length > 0 ? lines.slice(0, 100) : [clean];
}

function normalizeMealDbRecipe(meal: MealDbMeal): NormalizedRecipe | null {
  const id = Number.parseInt(meal.idMeal ?? "", 10);
  const title = meal.strMeal?.trim() ?? "";
  if (!Number.isFinite(id) || id <= 0 || !title) return null;

  const ingredients = Array.from({ length: 20 }, (_, index) => {
    const position = index + 1;
    const name = meal[`strIngredient${position}`]?.trim() ?? "";
    const measure = meal[`strMeasure${position}`]?.trim() ?? "";
    if (!name) return null;
    return {
      id: null,
      name,
      original: [measure, name].filter(Boolean).join(" "),
      amount: null,
      unit: "",
      aisle: null,
      meta: [],
    };
  }).filter(
    (ingredient): ingredient is NonNullable<typeof ingredient> =>
      ingredient != null,
  );
  if (ingredients.length === 0) return null;

  const sourceUrl =
    meal.strSource?.trim() || `https://www.themealdb.com/meal/${id}`;
  const context = [meal.strArea?.trim(), meal.strCategory?.trim()].filter(
    Boolean,
  );
  return {
    source: "themealdb",
    id,
    title,
    imageUrl: meal.strMealThumb?.trim() || null,
    sourceUrl,
    servings: null,
    readyInMinutes: null,
    summary:
      context.length > 0
        ? `${context.join(" · ")} recipe sourced online.`
        : "Recipe sourced online.",
    diets: [],
    dishTypes: meal.strCategory?.trim() ? [meal.strCategory.trim()] : [],
    cuisines: meal.strArea?.trim() ? [meal.strArea.trim()] : [],
    ingredients,
    instructions: mealDbInstructions(meal.strInstructions ?? ""),
    nutrition: [],
    warnings: [
      "This recipe comes from an independent online source. Verify ingredients, allergens, quantities, and safe cooking temperatures before use.",
    ],
  };
}

/**
 * Keyless online fallback that returns a complete third-party recipe rather
 * than substituting a short bundled template when Spoonacular is unavailable.
 */
export async function fetchDetailedPublicRecipe(
  title: string,
  mealFoods: readonly string[] = [],
): Promise<NormalizedRecipe | null> {
  const candidates: NormalizedRecipe[] = [];
  for (const query of mealDbSearchQueries(title)) {
    try {
      const response = await fetch(
        `https://www.themealdb.com/api/json/v1/1/search.php?s=${encodeURIComponent(query)}`,
      );
      if (!response.ok) continue;
      const body = (await response.json()) as { meals?: MealDbMeal[] | null };
      for (const meal of body.meals ?? []) {
        const normalized = normalizeMealDbRecipe(meal);
        if (normalized) candidates.push(normalized);
      }
      if (candidates.length >= 5) break;
    } catch {
      // Try the next query, then let the caller use the bundled offline fallback.
    }
  }
  return pickBestRecipe(candidates, title, mealFoods);
}

export async function adaptRecipe(
  baseRecipe: NormalizedRecipe,
  profile: HealthProfile | null,
  priorMeal?: PriorMealContext,
): Promise<AdaptRecipeResponse> {
  if (!isRecipeCompatibleWithProfile(baseRecipe, profile)) {
    throw new Error(
      "No recipe was recommended because its ingredients conflict with your profile.",
    );
  }
  const context = mapHealthProfileToRecipeContext(profile);
  const payload = adaptRecipeRequestSchema.parse({
    baseRecipe,
    profile: context,
    priorMeal,
  });
  const fallback = (): AdaptRecipeResponse => ({
    adaptation: createSafeRecipeAdaptation(baseRecipe, context),
    usedFallback: true,
  });

  try {
    const { data, error } = await requireSupabase().functions.invoke(
      "adapt-recipe",
      { body: payload },
    );
    if (error) return fallback();
    const parsed = adaptRecipeResponseSchema.safeParse(data);
    if (
      !parsed.success ||
      parsed.data.adaptation.baseRecipeId !== baseRecipe.id ||
      !isRecipeCompatibleWithProfile(parsed.data.adaptation, profile)
    ) {
      return fallback();
    }
    return {
      ...parsed.data,
      adaptation: {
        ...parsed.data.adaptation,
        warnings: [
          ...new Set([
            ...parsed.data.adaptation.warnings,
            ...requiredWarnings(baseRecipe, context),
          ]),
        ],
      },
    };
  } catch {
    return fallback();
  }
}

/** Optional bridge for future screens that still use bundled meal recipes. */
export function getStaticRecipeFallback(title: string): MealRecipe | null {
  return MEAL_RECIPES[title] ?? null;
}

function stablePositiveId(value: string): number {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0 || 1;
}

function staticRecipeForMeal(scan: ScanResult): NormalizedRecipe {
  const mealTitle = getScanResultTitle(scan);
  const mealTokens = new Set(
    mealTitle
      .toLocaleLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .trim()
      .split(" ")
      .filter((token) => token.length > 2),
  );
  const defaults: Record<string, string> = {
    breakfast: "Veggie omelette + side salad",
    lunch: "Lentil + veggie bowl with olive oil",
    dinner: "Sheet-pan chicken, potatoes, and Brussels sprouts",
    snack: "Carrot sticks + hummus",
    other: "Build a plate: protein + vegetables + whole grain",
  };
  const ranked = Object.entries(MEAL_RECIPES)
    .map(([title, recipe]) => ({
      title,
      recipe,
      overlap: title
        .toLocaleLowerCase()
        .replace(/[^\p{L}\p{N}]+/gu, " ")
        .trim()
        .split(" ")
        .filter((token) => mealTokens.has(token)).length,
    }))
    .sort((a, b) => b.overlap - a.overlap);
  const best =
    ranked[0]?.overlap > 0
      ? ranked[0]
      : (() => {
          const title = defaults[scan.mealType ?? "other"];
          return { title, recipe: MEAL_RECIPES[title] };
        })();

  return {
    source: "static",
    id: stablePositiveId(`static:${best.title}`),
    title: best.title,
    imageUrl: null,
    sourceUrl: null,
    servings: Number.parseInt(best.recipe.servings, 10) || null,
    readyInMinutes: Number.parseInt(best.recipe.time, 10) || null,
    summary: `A practical recipe option inspired by your ${mealTitle} scan.`,
    diets: [],
    dishTypes: scan.mealType ? [scan.mealType] : [],
    cuisines: [],
    ingredients: best.recipe.ingredients.map((original, index) => ({
      id: stablePositiveId(`${best.title}:ingredient:${index}`),
      name: original,
      original,
      amount: null,
      unit: "",
      aisle: null,
      meta: [],
    })),
    instructions: best.recipe.steps,
    nutrition: [],
    warnings: [
      "Ingredient amounts and nutrition are general estimates. Adjust portions and verify doneness.",
    ],
  };
}

export async function getSavedRecipes(): Promise<SavedRecipe[]> {
  try {
    const raw = await AsyncStorage.getItem(RECIPE_BOOK_KEY);
    if (!raw) return [];
    const parsed = savedRecipeBookSchema.safeParse(JSON.parse(raw) as unknown);
    return parsed.success
      ? parsed.data.sort((a, b) => b.createdAt - a.createdAt)
      : [];
  } catch {
    return [];
  }
}

export async function getSavedRecipe(
  recipeId: string,
): Promise<SavedRecipe | null> {
  const recipes = await getSavedRecipes();
  return recipes.find((recipe) => recipe.id === recipeId) ?? null;
}

async function saveRecipe(recipe: SavedRecipe): Promise<void> {
  const recipes = await getSavedRecipes();
  const next = [
    recipe,
    ...recipes.filter(
      (item) =>
        item.id !== recipe.id && item.sourceScanId !== recipe.sourceScanId,
    ),
  ].slice(0, MAX_RECIPE_BOOK_SIZE);
  await AsyncStorage.setItem(RECIPE_BOOK_KEY, JSON.stringify(next));
}

export async function removeSavedRecipe(recipeId: string): Promise<void> {
  const recipes = await getSavedRecipes();
  await AsyncStorage.setItem(
    RECIPE_BOOK_KEY,
    JSON.stringify(recipes.filter((recipe) => recipe.id !== recipeId)),
  );
}

export async function clearSavedRecipes(): Promise<void> {
  // The outcomes live inside each recipe, so the existing clear resets them too.
  await AsyncStorage.removeItem(RECIPE_BOOK_KEY);
}

/**
 * Persists informational/future-only recipe outcomes. These timestamps are
 * deliberately isolated from scoring and recipe adaptation.
 */
export async function updateSavedRecipeMetadata(
  recipeId: string,
  patch: SavedRecipeMetadataPatch,
): Promise<SavedRecipe | null> {
  const recipes = await getSavedRecipes();
  const index = recipes.findIndex((recipe) => recipe.id === recipeId);
  if (index < 0) return null;

  const updated: SavedRecipe = { ...recipes[index], ...patch };
  const next = [...recipes];
  next[index] = updated;
  await AsyncStorage.setItem(RECIPE_BOOK_KEY, JSON.stringify(next));
  return updated;
}

export function recordRecipeViewed(
  recipeId: string,
  viewedAt = Date.now(),
): Promise<SavedRecipe | null> {
  return updateSavedRecipeMetadata(recipeId, { lastViewedAt: viewedAt });
}

export function recordRecipeShoppingListAdded(
  recipeId: string,
  addedAt = Date.now(),
): Promise<SavedRecipe | null> {
  return updateSavedRecipeMetadata(recipeId, {
    shoppingListAddedAt: addedAt,
  });
}

export function setRecipeCooked(
  recipeId: string,
  cooked: boolean,
  cookedAt = Date.now(),
): Promise<SavedRecipe | null> {
  return updateSavedRecipeMetadata(recipeId, {
    cookedAt: cooked ? cookedAt : null,
  });
}

export async function createRecipeFromMeal(
  scan: ScanResult,
  profile: HealthProfile | null,
): Promise<SavedRecipe> {
  if (!isScannedMeal(scan)) {
    throw new Error("Recipes can only be created from a photo meal scan.");
  }
  const existing = (await getSavedRecipes()).find(
    (recipe) => recipe.sourceScanId === scan.id,
  );
  // Keep detailed online recipes stable, but allow older bundled placeholders
  // to upgrade automatically when an online source becomes available.
  if (
    existing &&
    !existing.usedStaticFallback &&
    isRecipeCompatibleWithProfile(existing.adaptation, profile)
  ) {
    return existing;
  }

  const mealTitle = getScanResultTitle(scan);
  const mealFoods = (scan.mealIngredients ?? [])
    .map((item) => item.name)
    .slice(0, 8);
  const searchQuery = healthierRecipeSearchQuery(mealTitle, mealFoods);
  let baseRecipe: NormalizedRecipe | null = null;
  let usedStaticFallback = false;
  try {
    const response = await fetchRecipesForProfile(searchQuery, profile, 8);
    baseRecipe = pickBestRecipe(response.recipes, mealTitle, mealFoods);
  } catch {
    // Offline or unconfigured recipe lookup falls through to bundled recipes.
  }
  if (!baseRecipe) {
    const publicRecipe = await fetchDetailedPublicRecipe(mealTitle, mealFoods);
    baseRecipe =
      publicRecipe && isRecipeCompatibleWithProfile(publicRecipe, profile)
        ? publicRecipe
        : null;
  }
  if (!baseRecipe) {
    const staticRecipe = staticRecipeForMeal(scan);
    if (!isRecipeCompatibleWithProfile(staticRecipe, profile)) {
      const conflicts = getRecipeProfileConflicts(staticRecipe, profile);
      throw new Error(
        `No recipe was recommended because available options conflict with your ${conflicts.join(" or ")}.`,
      );
    }
    baseRecipe = staticRecipe;
    usedStaticFallback = true;
  }

  baseRecipe = filterRecipeForMeal(baseRecipe, mealTitle, mealFoods);

  const priorMeal: PriorMealContext = {
    mealType: scan.mealType,
    foods: mealFoods,
  };
  const hasAiConsent = await getAiThirdPartySharingConsent();
  const result = hasAiConsent
    ? await adaptRecipe(baseRecipe, profile, priorMeal)
    : {
        adaptation: createSafeRecipeAdaptation(
          baseRecipe,
          mapHealthProfileToRecipeContext(profile),
        ),
        usedFallback: true,
      };
  const filteredIngredients = filterIngredientsForMeal(
    result.adaptation.ingredients,
    mealTitle,
    mealFoods,
  );
  const adaptation = {
    ...result.adaptation,
    ingredients:
      filteredIngredients.length > 0
        ? filteredIngredients
        : result.adaptation.ingredients,
  };
  if (!isRecipeCompatibleWithProfile(adaptation, profile)) {
    throw new Error(
      "No recipe was recommended because the adapted ingredients conflict with your profile.",
    );
  }
  const score = scan.analysis?.overallScore ?? null;
  const ready =
    baseRecipe.readyInMinutes != null
      ? ` About ${baseRecipe.readyInMinutes} minutes.`
      : "";
  const recipe: SavedRecipe = {
    id: `meal-${scan.id}-${baseRecipe.id}`,
    sourceScanId: scan.id,
    sourceMealTitle: mealTitle,
    sourceMealScore: score,
    sourceMealType: scan.mealType ?? null,
    rationale:
      score == null
        ? `A healthier, easy home-cooked alternative inspired by your ${mealTitle} scan.${ready}`
        : `A healthier, easy alternative to your ${mealTitle} scan (${Math.round(score)}/100), chosen for practical weeknight cooking and clearer ingredients.${ready}`,
    baseRecipe,
    adaptation,
    usedAiAdaptation: hasAiConsent && !result.usedFallback,
    usedStaticFallback,
    createdAt: Date.now(),
    lastViewedAt: null,
    cookedAt: null,
    shoppingListAddedAt: null,
  };
  await saveRecipe(recipe);
  return recipe;
}
