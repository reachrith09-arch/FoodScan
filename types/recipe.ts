import { z } from "zod";

export const spoonacularDietSchema = z.enum([
  "gluten free",
  "ketogenic",
  "vegetarian",
  "lacto-vegetarian",
  "ovo-vegetarian",
  "vegan",
  "pescetarian",
  "paleo",
  "primal",
  "low FODMAP",
  "whole30",
]);

export const spoonacularIntoleranceSchema = z.enum([
  "dairy",
  "egg",
  "gluten",
  "grain",
  "peanut",
  "seafood",
  "sesame",
  "shellfish",
  "soy",
  "sulfite",
  "tree nut",
  "wheat",
]);

export const recipeIngredientSchema = z
  .object({
    id: z.number().int().nonnegative().nullable().default(null),
    name: z.string().trim().min(1).max(180),
    original: z.string().trim().min(1).max(500),
    amount: z.number().finite().nonnegative().nullable().default(null),
    unit: z.string().trim().max(80).default(""),
    aisle: z.string().trim().max(120).nullable().default(null),
    meta: z.array(z.string().trim().max(120)).max(20).default([]),
  })
  .strict();

export const recipeNutrientSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    amount: z.number().finite(),
    unit: z.string().trim().max(40).default(""),
    percentDailyNeeds: z.number().finite().nullable().default(null),
  })
  .strict();

export const normalizedRecipeSchema = z
  .object({
    source: z.enum(["spoonacular", "themealdb", "static"]),
    id: z.number().int().positive(),
    title: z.string().trim().min(1).max(240),
    imageUrl: z.string().url().nullable().default(null),
    sourceUrl: z.string().url().nullable().default(null),
    servings: z.number().int().positive().nullable().default(null),
    readyInMinutes: z.number().int().nonnegative().nullable().default(null),
    summary: z.string().trim().max(5000).default(""),
    diets: z.array(z.string().trim().max(80)).max(30).default([]),
    dishTypes: z.array(z.string().trim().max(80)).max(30).default([]),
    cuisines: z.array(z.string().trim().max(80)).max(30).default([]),
    ingredients: z.array(recipeIngredientSchema).min(1).max(100),
    instructions: z
      .array(z.string().trim().min(1).max(1200))
      .max(100)
      .default([]),
    nutrition: z.array(recipeNutrientSchema).max(100).default([]),
    warnings: z.array(z.string().trim().min(1).max(500)).max(30).default([]),
  })
  .strict();

export const fetchRecipeRequestSchema = z
  .object({
    query: z.string().trim().min(2).max(120),
    diet: spoonacularDietSchema.optional(),
    intolerances: z.array(spoonacularIntoleranceSchema).max(12).default([]),
    limit: z.number().int().min(1).max(10).default(5),
  })
  .strict();

export const fetchRecipeResponseSchema = z
  .object({
    recipes: z.array(normalizedRecipeSchema).max(10),
  })
  .strict();

export const recipeProfileContextSchema = z
  .object({
    allergies: z.array(z.string().trim().min(1).max(80)).max(20).default([]),
    diets: z.array(z.string().trim().min(1).max(80)).max(12).default([]),
    goals: z.array(z.string().trim().min(1).max(100)).max(10).default([]),
  })
  .strict();

export const priorMealContextSchema = z
  .object({
    mealType: z
      .enum(["breakfast", "lunch", "dinner", "snack", "other"])
      .optional(),
    foods: z.array(z.string().trim().min(1).max(120)).max(8).default([]),
  })
  .strict();

export const adaptRecipeRequestSchema = z
  .object({
    baseRecipe: normalizedRecipeSchema,
    profile: recipeProfileContextSchema.default({
      allergies: [],
      diets: [],
      goals: [],
    }),
    priorMeal: priorMealContextSchema.optional(),
  })
  .strict();

export const recipeChangeSchema = z
  .object({
    from: z.string().trim().min(1).max(300),
    to: z.string().trim().min(1).max(300),
    reason: z.string().trim().min(1).max(500),
  })
  .strict();

export const recipeAdaptationSchema = z
  .object({
    baseRecipeId: z.number().int().positive(),
    title: z.string().trim().min(1).max(240),
    ingredients: z.array(recipeIngredientSchema).min(1).max(100),
    instructions: z.array(z.string().trim().min(1).max(1200)).max(100),
    changes: z.array(recipeChangeSchema).max(30).default([]),
    warnings: z.array(z.string().trim().min(1).max(500)).max(30),
    note: z.string().trim().max(1200).default(""),
  })
  .strict();

export const adaptRecipeResponseSchema = z
  .object({
    adaptation: recipeAdaptationSchema,
    usedFallback: z.boolean().default(false),
  })
  .strict();

export const savedRecipeSchema = z
  .object({
    id: z.string().trim().min(1).max(120),
    sourceScanId: z.string().trim().min(1).max(120),
    sourceMealTitle: z.string().trim().min(1).max(240),
    sourceMealScore: z.number().finite().min(0).max(100).nullable(),
    sourceMealType: z
      .enum(["breakfast", "lunch", "dinner", "snack", "other"])
      .nullable(),
    rationale: z.string().trim().min(1).max(1200),
    baseRecipe: normalizedRecipeSchema,
    adaptation: recipeAdaptationSchema,
    usedAiAdaptation: z.boolean(),
    usedStaticFallback: z.boolean(),
    createdAt: z.number().finite().nonnegative(),
    /**
     * Informational/future-only engagement metadata. Defaults keep recipe
     * books written before these fields were introduced valid.
     */
    lastViewedAt: z.number().finite().nonnegative().nullable().default(null),
    cookedAt: z.number().finite().nonnegative().nullable().default(null),
    shoppingListAddedAt: z
      .number()
      .finite()
      .nonnegative()
      .nullable()
      .default(null),
  })
  .strict();

export const savedRecipeBookSchema = z.array(savedRecipeSchema).max(100);

export type SpoonacularDiet = z.infer<typeof spoonacularDietSchema>;
export type SpoonacularIntolerance = z.infer<
  typeof spoonacularIntoleranceSchema
>;
export type RecipeIngredient = z.infer<typeof recipeIngredientSchema>;
export type RecipeNutrient = z.infer<typeof recipeNutrientSchema>;
export type NormalizedRecipe = z.infer<typeof normalizedRecipeSchema>;
export type FetchRecipeRequest = z.input<typeof fetchRecipeRequestSchema>;
export type FetchRecipeResponse = z.infer<typeof fetchRecipeResponseSchema>;
export type RecipeProfileContext = z.infer<typeof recipeProfileContextSchema>;
export type PriorMealContext = z.infer<typeof priorMealContextSchema>;
export type AdaptRecipeRequest = z.input<typeof adaptRecipeRequestSchema>;
export type RecipeAdaptation = z.infer<typeof recipeAdaptationSchema>;
export type AdaptRecipeResponse = z.infer<typeof adaptRecipeResponseSchema>;
export type SavedRecipe = z.infer<typeof savedRecipeSchema>;
