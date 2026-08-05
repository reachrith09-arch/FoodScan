import type { HealthProfile } from "@/types/food";

type RecipeWithIngredients = {
  ingredients: readonly { name: string; original: string }[];
};

const INGREDIENT_RESTRICTIONS: readonly [RegExp, RegExp, string][] = [
  [
    /\b(dairy|milk|lactose)\b/i,
    /\b(milk|butter|cheese|cream|yog(?:urt|hourt)|whey|casein|ghee|buttermilk)\b/i,
    "dairy",
  ],
  [/\beggs?\b/i, /\beggs?\b/i, "egg"],
  [/\bpeanuts?\b/i, /\bpeanuts?\b/i, "peanut"],
  [
    /\b(tree nuts?|nuts?)\b/i,
    /\b(almonds?|walnuts?|cashews?|pecans?|pistachios?|hazelnuts?|macadamias?|brazil nuts?|pine nuts?)\b/i,
    "tree nuts",
  ],
  [
    /\b(gluten|wheat|celiac|coeliac)\b/i,
    /\b(wheat|flour|bread|pasta|couscous|barley|rye|breadcrumbs?|seitan|soy sauce)\b/i,
    "gluten or wheat",
  ],
  [/\bsoy(a)?\b/i, /\b(soy|soya|tofu|tempeh|edamame|miso)\b/i, "soy"],
  [
    /\b(fish|seafood)\b/i,
    /\b(salmon|tuna|cod|haddock|trout|anchov(?:y|ies)|sardines?|mackerel|tilapia|fish sauce)\b/i,
    "fish",
  ],
  [
    /\b(shellfish|crustaceans?|molluscs?)\b/i,
    /\b(shrimp|prawn|crab|lobster|scallops?|oysters?|mussels?|clams?)\b/i,
    "shellfish",
  ],
  [/\bsesame\b/i, /\b(sesame|tahini)\b/i, "sesame"],
  [/\bmustard\b/i, /\bmustard\b/i, "mustard"],
  [/\bcelery\b/i, /\bcelery\b/i, "celery"],
  [/\blupin\b/i, /\blupin\b/i, "lupin"],
];

const MEAT_PATTERN =
  /\b(beef|steak|veal|pork|ham|bacon|sausage|lamb|mutton|chicken|turkey|duck|goose|venison|gelatin|lard)\b/i;
const FISH_PATTERN =
  /\b(salmon|tuna|cod|haddock|trout|anchov(?:y|ies)|sardines?|mackerel|tilapia|fish|shrimp|prawn|crab|lobster|scallops?|oysters?|mussels?|clams?)\b/i;
const ANIMAL_PRODUCT_PATTERN =
  /\b(milk|butter|cheese|cream|yog(?:urt|hourt)|whey|casein|ghee|buttermilk|eggs?|honey)\b/i;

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

function ingredientText(recipe: RecipeWithIngredients): string {
  return recipe.ingredients
    .flatMap((ingredient) => [ingredient.name, ingredient.original])
    .join(" ")
    .toLocaleLowerCase();
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Deterministic hard-stop checks for profile restrictions and ingredients. */
export function getRecipeProfileConflicts(
  recipe: RecipeWithIngredients,
  profile: HealthProfile | null,
): string[] {
  if (!profile) return [];
  const ingredients = ingredientText(recipe);
  const conflicts = new Set<string>();
  const restrictions = [
    ...uniqueTrimmed(profile.allergies, 20),
    ...uniqueTrimmed(profile.conditions, 20).filter((condition) =>
      /\b(celiac|coeliac|lactose intolerance)\b/i.test(condition),
    ),
  ];

  for (const restriction of restrictions) {
    const mapped = INGREDIENT_RESTRICTIONS.find(([profilePattern]) =>
      profilePattern.test(restriction),
    );
    if (mapped) {
      if (mapped[1].test(ingredients)) conflicts.add(mapped[2]);
      continue;
    }
    const normalized = restriction
      .toLocaleLowerCase()
      .replace(/\ballerg(?:y|ic|ies)\b/g, "")
      .trim();
    if (
      normalized.length >= 3 &&
      new RegExp(`\\b${escapeRegExp(normalized)}\\b`, "i").test(ingredients)
    ) {
      conflicts.add(restriction);
    }
  }

  const diets = uniqueTrimmed(profile.dietaryPreferences, 20).join(" ");
  if (/\bvegan\b/i.test(diets)) {
    if (
      MEAT_PATTERN.test(ingredients) ||
      FISH_PATTERN.test(ingredients) ||
      ANIMAL_PRODUCT_PATTERN.test(ingredients)
    ) {
      conflicts.add("vegan diet");
    }
  } else if (/\bvegetarian\b/i.test(diets)) {
    if (MEAT_PATTERN.test(ingredients) || FISH_PATTERN.test(ingredients)) {
      conflicts.add("vegetarian diet");
    }
  } else if (/\bpesc[ae]tarian\b/i.test(diets)) {
    if (MEAT_PATTERN.test(ingredients)) conflicts.add("pescetarian diet");
  }
  for (const [dietPattern, ingredientPattern, label] of [
    [/\bdairy[\s-]*free\b/i, INGREDIENT_RESTRICTIONS[0][1], "dairy-free diet"],
    [/\begg[\s-]*free\b/i, INGREDIENT_RESTRICTIONS[1][1], "egg-free diet"],
    [/\bnut[\s-]*free\b/i, INGREDIENT_RESTRICTIONS[3][1], "nut-free diet"],
    [
      /\bgluten[\s-]*free\b/i,
      INGREDIENT_RESTRICTIONS[4][1],
      "gluten-free diet",
    ],
  ] as const) {
    if (dietPattern.test(diets) && ingredientPattern.test(ingredients)) {
      conflicts.add(label);
    }
  }
  if (/\b(halal|kosher|no[\s-]*pork|pork[\s-]*free)\b/i.test(diets)) {
    if (/\b(pork|ham|bacon|lard|prosciutto|pepperoni)\b/i.test(ingredients)) {
      conflicts.add("pork restriction");
    }
  }
  if (
    /\bhalal\b/i.test(diets) &&
    MEAT_PATTERN.test(ingredients) &&
    !/\bhalal\b/i.test(ingredients)
  ) {
    conflicts.add("halal diet");
  }
  if (
    /\bkosher\b/i.test(diets) &&
    /\b(shrimp|prawn|crab|lobster|scallops?|oysters?|mussels?|clams?)\b/i.test(
      ingredients,
    )
  ) {
    conflicts.add("kosher diet");
  }
  if (
    /\bkosher\b/i.test(diets) &&
    MEAT_PATTERN.test(ingredients) &&
    !/\bkosher\b/i.test(ingredients)
  ) {
    conflicts.add("kosher diet");
  }
  return [...conflicts];
}

export function isRecipeCompatibleWithProfile(
  recipe: RecipeWithIngredients,
  profile: HealthProfile | null,
): boolean {
  return getRecipeProfileConflicts(recipe, profile).length === 0;
}
