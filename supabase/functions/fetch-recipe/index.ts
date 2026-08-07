import {
  fetchRecipeRequestSchema,
  fetchRecipeResponseSchema,
  type NormalizedRecipe,
  normalizedRecipeSchema,
} from "../../../types/recipe.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(data: unknown, init: ResponseInit = {}) {
  return new Response(JSON.stringify(data), {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...corsHeaders,
      ...(init.headers ?? {}),
    },
  });
}

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function text(value: unknown, max = 500): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function finite(value: unknown): number | null {
  const number = typeof value === "number" ? value : Number(value);
  return Number.isFinite(number) ? number : null;
}

function stringList(value: unknown, limit = 30): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => text(item, 80))
    .filter(Boolean)
    .slice(0, limit);
}

function stripHtml(value: unknown, max = 5000): string {
  return text(value, max * 2)
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

function normalizeRecipe(
  raw: unknown,
  intolerances: readonly string[],
): NormalizedRecipe | null {
  const recipe = record(raw);
  if (!recipe) return null;

  const ingredients = (
    Array.isArray(recipe.extendedIngredients) ? recipe.extendedIngredients : []
  )
    .map((value) => {
      const ingredient = record(value);
      if (!ingredient) return null;
      const name = text(
        ingredient.nameClean ?? ingredient.name ?? ingredient.originalName,
        180,
      );
      const original = text(
        ingredient.original ?? ingredient.originalString,
        500,
      );
      if (!name || !original) return null;
      const id = finite(ingredient.id);
      const amount = finite(ingredient.amount);
      return {
        id: id != null && id >= 0 ? Math.trunc(id) : null,
        name,
        original,
        amount: amount != null && amount >= 0 ? amount : null,
        unit: text(ingredient.unit, 80),
        aisle: text(ingredient.aisle, 120) || null,
        meta: stringList(ingredient.meta, 20),
      };
    })
    .filter((value): value is NonNullable<typeof value> => value !== null)
    .slice(0, 100);

  const analyzed = Array.isArray(recipe.analyzedInstructions)
    ? recipe.analyzedInstructions
    : [];
  const instructions = analyzed
    .flatMap((section) => {
      const steps = record(section)?.steps;
      return Array.isArray(steps) ? steps : [];
    })
    .map((step) => text(record(step)?.step, 1200))
    .filter(Boolean)
    .slice(0, 100);
  if (instructions.length === 0) {
    const plain = stripHtml(recipe.instructions, 10000);
    if (plain) instructions.push(...plain.split(/\s+(?=\d+\.)/).slice(0, 100));
  }

  const nutritionRecord = record(recipe.nutrition);
  const nutrients = (
    Array.isArray(nutritionRecord?.nutrients) ? nutritionRecord.nutrients : []
  )
    .map((value) => {
      const nutrient = record(value);
      if (!nutrient) return null;
      const name = text(nutrient.name, 120);
      const amount = finite(nutrient.amount);
      if (!name || amount == null) return null;
      return {
        name,
        amount,
        unit: text(nutrient.unit, 40),
        percentDailyNeeds: finite(nutrient.percentOfDailyNeeds),
      };
    })
    .filter((value): value is NonNullable<typeof value> => value !== null)
    .slice(0, 100);

  const id = finite(recipe.id);
  const servings = finite(recipe.servings);
  const readyInMinutes = finite(recipe.readyInMinutes);
  const candidate = {
    source: "spoonacular" as const,
    id: id != null ? Math.trunc(id) : 0,
    title: text(recipe.title, 240),
    imageUrl: text(recipe.image, 2000) || null,
    sourceUrl:
      text(recipe.sourceUrl ?? recipe.spoonacularSourceUrl, 2000) || null,
    servings: servings != null && servings > 0 ? Math.trunc(servings) : null,
    readyInMinutes:
      readyInMinutes != null && readyInMinutes >= 0
        ? Math.trunc(readyInMinutes)
        : null,
    summary: stripHtml(recipe.summary),
    diets: stringList(recipe.diets),
    dishTypes: stringList(recipe.dishTypes),
    cuisines: stringList(recipe.cuisines),
    ingredients,
    instructions,
    nutrition: nutrients,
    warnings: intolerances.map(
      (item) =>
        `Intolerance filter applied for ${item}; verify labels and cross-contact risk before serving.`,
    ),
  };
  const parsed = normalizedRecipeSchema.safeParse(candidate);
  return parsed.success ? parsed.data : null;
}

async function spoonacularJson(url: URL): Promise<unknown> {
  const response = await fetch(url, { signal: AbortSignal.timeout(12_000) });
  if (!response.ok) {
    const error = new Error(`Spoonacular request failed (${response.status})`);
    (error as Error & { status?: number }).status = response.status;
    throw error;
  }
  return response.json();
}

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (request.method !== "POST") {
    return json({ error: "Method not allowed" }, { status: 405 });
  }

  try {
    const parsed = fetchRecipeRequestSchema.safeParse(await request.json());
    if (!parsed.success) {
      return json(
        { error: "Invalid recipe query", issues: parsed.error.issues },
        { status: 400 },
      );
    }
    const apiKey = Deno.env.get("SPOONACULAR_API_KEY")?.trim();
    if (!apiKey) {
      return json(
        { error: "SPOONACULAR_API_KEY is not configured." },
        { status: 500 },
      );
    }

    const searchUrl = new URL(
      "https://api.spoonacular.com/recipes/complexSearch",
    );
    searchUrl.searchParams.set("apiKey", apiKey);
    searchUrl.searchParams.set("query", parsed.data.query);
    // Fetch a few extras so the client can rank for easy + reputable fits.
    searchUrl.searchParams.set(
      "number",
      String(Math.min(10, Math.max(parsed.data.limit, parsed.data.limit + 3))),
    );
    searchUrl.searchParams.set("instructionsRequired", "true");
    searchUrl.searchParams.set("addRecipeInformation", "true");
    // Prefer quicker, healthier home-cook options over elaborate restaurant copies.
    searchUrl.searchParams.set("maxReadyTime", "45");
    searchUrl.searchParams.set("sort", "healthiness");
    searchUrl.searchParams.set("sortDirection", "desc");
    if (parsed.data.diet) searchUrl.searchParams.set("diet", parsed.data.diet);
    if (parsed.data.intolerances.length) {
      searchUrl.searchParams.set(
        "intolerances",
        parsed.data.intolerances.join(","),
      );
    }

    const searchData = record(await spoonacularJson(searchUrl));
    const ids = (Array.isArray(searchData?.results) ? searchData.results : [])
      .map((result) => finite(record(result)?.id))
      .filter((id): id is number => id != null && id > 0)
      .map(Math.trunc)
      .slice(0, parsed.data.limit);

    const settled = await Promise.allSettled(
      ids.map((id) => {
        const detailUrl = new URL(
          `https://api.spoonacular.com/recipes/${id}/information`,
        );
        detailUrl.searchParams.set("apiKey", apiKey);
        detailUrl.searchParams.set("includeNutrition", "true");
        return spoonacularJson(detailUrl);
      }),
    );
    const recipes = settled
      .filter(
        (result): result is PromiseFulfilledResult<unknown> =>
          result.status === "fulfilled",
      )
      .map((result) => normalizeRecipe(result.value, parsed.data.intolerances))
      .filter((recipe): recipe is NormalizedRecipe => recipe !== null);

    if (ids.length > 0 && recipes.length === 0) {
      return json(
        { error: "Recipe details were unavailable." },
        { status: 502 },
      );
    }
    return json(fetchRecipeResponseSchema.parse({ recipes }));
  } catch (error) {
    const status = (error as Error & { status?: number }).status;
    if (status === 402 || status === 429) {
      return json(
        { error: "Recipe provider quota exceeded." },
        { status: 429 },
      );
    }
    if (error instanceof SyntaxError) {
      return json(
        { error: "Request body must be valid JSON." },
        { status: 400 },
      );
    }
    console.error("fetch-recipe failed", error);
    return json({ error: "Recipe lookup failed." }, { status: 502 });
  }
});
