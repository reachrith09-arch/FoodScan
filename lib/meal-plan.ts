import { MEAL_RECIPES, type MealRecipe } from "@/data/meal-recipes";
import type { HealthProfile } from "@/types/food";

export type { MealRecipe };

export type MealSlot = "breakfast" | "lunch" | "dinner" | "snack";

export interface MealIdea {
  name: string;
  why: string;
  recipe?: MealRecipe;
  /** Allergen keys this idea typically contains (for filtering). */
  allergens?: string[];
  /** False = incompatible with that diet style. */
  vegan?: boolean;
  vegetarian?: boolean;
  pescatarian?: boolean;
  keto?: boolean;
  glutenFree?: boolean;
  dairyFree?: boolean;
  lowFodmap?: boolean;
  lowSodium?: boolean;
  lowSugar?: boolean;
}

export interface MealPlanSection {
  slot: MealSlot;
  label: string;
  ideas: MealIdea[];
}

export interface MealPlan {
  title: string;
  focus: string;
  /** Human-readable date this plan is for, e.g. "Monday, Jul 20". */
  dateLabel: string;
  goals: string[];
  avoids: string[];
  meals: MealPlanSection[];
  tips: string[];
}

type GoalKey =
  | "weight_loss"
  | "heart"
  | "gut"
  | "anti_inflam"
  | "blood_sugar"
  | "muscle"
  | "energy"
  | "cholesterol"
  | "blood_pressure"
  | "clean"
  | "general";

function norm(s: string): string {
  return s.toLowerCase().replace(/\s+/g, " ").trim();
}

function matchAny(values: string[], ...needles: string[]): boolean {
  return values.some((v) => {
    const n = norm(v);
    return needles.some((needle) => n.includes(needle));
  });
}

function detectGoals(goals: string[]): GoalKey[] {
  const keys: GoalKey[] = [];
  if (matchAny(goals, "weight loss", "lose weight", "fat loss"))
    keys.push("weight_loss");
  if (matchAny(goals, "heart health", "cardiovascular")) keys.push("heart");
  if (matchAny(goals, "gut health", "digestion", "digestive")) keys.push("gut");
  if (matchAny(goals, "anti-inflam", "inflammation", "anti inflam"))
    keys.push("anti_inflam");
  if (matchAny(goals, "blood sugar", "sugar control", "glycemic"))
    keys.push("blood_sugar");
  if (matchAny(goals, "muscle", "protein", "bulk", "gain")) keys.push("muscle");
  if (matchAny(goals, "energy", "stamina", "endurance")) keys.push("energy");
  if (matchAny(goals, "cholesterol")) keys.push("cholesterol");
  if (matchAny(goals, "blood pressure", "hypertension"))
    keys.push("blood_pressure");
  if (matchAny(goals, "cleaner", "clean eating", "whole food"))
    keys.push("clean");
  if (keys.length === 0 && goals.length > 0) keys.push("general");
  return keys;
}

const GOAL_FOCUS: Record<GoalKey, string> = {
  weight_loss:
    "Higher protein + fiber, controlled portions, fewer liquid calories.",
  heart:
    "More plants, fiber, and unsaturated fats; less sodium and fried food.",
  gut: "Fiber variety, fermented foods when tolerated, fewer ultra-processed snacks.",
  anti_inflam:
    "Colorful plants, omega-3s, and less ultra-processed / sugary food.",
  blood_sugar:
    "Protein + fiber at each meal, fewer sugary drinks and refined carbs.",
  muscle: "Protein at every meal, enough carbs around activity, whole foods.",
  energy: "Steady meals with protein, complex carbs, and hydration.",
  cholesterol: "Soluble fiber, nuts, and less saturated fat.",
  blood_pressure:
    "Lower sodium, more potassium-rich produce, less processed meat.",
  clean: "Short ingredient lists, whole foods, fewer additives.",
  general: "Balanced plates built around your goals and restrictions.",
};

/** Pool of ideas per slot, tagged for filtering. */
const IDEA_POOL: Record<MealSlot, MealIdea[]> = {
  breakfast: [
    {
      name: "Greek yogurt bowl with berries + chia",
      why: "High protein, fiber, and steady energy.",
      allergens: ["dairy"],
      vegan: false,
      vegetarian: true,
      pescatarian: true,
      keto: false,
      glutenFree: true,
      dairyFree: false,
      lowSugar: true,
    },
    {
      name: "Veggie omelette + side salad",
      why: "Protein-forward start with low added sugar.",
      allergens: ["eggs"],
      vegan: false,
      vegetarian: true,
      pescatarian: true,
      keto: true,
      glutenFree: true,
      dairyFree: true,
      lowFodmap: true,
      lowSodium: true,
      lowSugar: true,
    },
    {
      name: "Overnight oats with banana + peanut butter",
      why: "Fiber and slow carbs for lasting energy.",
      allergens: ["peanuts", "wheat"],
      vegan: true,
      vegetarian: true,
      pescatarian: true,
      keto: false,
      glutenFree: false,
      dairyFree: true,
      lowSugar: true,
    },
    {
      name: "Tofu scramble with spinach + tomatoes",
      why: "Plant protein breakfast without dairy.",
      allergens: ["soy"],
      vegan: true,
      vegetarian: true,
      pescatarian: true,
      keto: true,
      glutenFree: true,
      dairyFree: true,
      lowSodium: true,
      lowSugar: true,
    },
    {
      name: "Cottage cheese + cucumber + cherry tomatoes",
      why: "High protein, low sugar, quick to assemble.",
      allergens: ["dairy"],
      vegan: false,
      vegetarian: true,
      pescatarian: true,
      keto: true,
      glutenFree: true,
      dairyFree: false,
      lowFodmap: true,
      lowSugar: true,
    },
    {
      name: "Smoothie: spinach, berries, protein powder, almond milk",
      why: "Fast protein + produce when mornings are rushed.",
      allergens: ["nuts", "tree nuts"],
      vegan: true,
      vegetarian: true,
      pescatarian: true,
      keto: false,
      glutenFree: true,
      dairyFree: true,
      lowSugar: true,
    },
    {
      name: "Chia pudding with coconut milk + kiwi",
      why: "Make-ahead fiber bowl with gentle sweetness.",
      vegan: true,
      vegetarian: true,
      pescatarian: true,
      keto: false,
      glutenFree: true,
      dairyFree: true,
      lowSodium: true,
      lowSugar: true,
    },
    {
      name: "Smoked salmon on rice cakes + cucumber",
      why: "Omega-3 breakfast with almost no prep.",
      allergens: ["fish"],
      vegan: false,
      vegetarian: false,
      pescatarian: true,
      keto: true,
      glutenFree: true,
      dairyFree: true,
      lowFodmap: true,
      lowSugar: true,
    },
    {
      name: "Buckwheat porridge with cinnamon + blueberries",
      why: "Gluten-friendly warm breakfast with steady carbs.",
      vegan: true,
      vegetarian: true,
      pescatarian: true,
      keto: false,
      glutenFree: true,
      dairyFree: true,
      lowSodium: true,
      lowSugar: true,
    },
    {
      name: "Egg muffins with spinach + peppers (batch cook)",
      why: "Portable protein you can reheat all week.",
      allergens: ["eggs"],
      vegan: false,
      vegetarian: true,
      pescatarian: true,
      keto: true,
      glutenFree: true,
      dairyFree: true,
      lowSodium: true,
      lowSugar: true,
    },
  ],
  lunch: [
    {
      name: "Grilled chicken salad with olive oil + greens",
      why: "Lean protein, fiber, and heart-friendly fats.",
      vegan: false,
      vegetarian: false,
      pescatarian: false,
      keto: true,
      glutenFree: true,
      dairyFree: true,
      lowFodmap: true,
      lowSodium: true,
      lowSugar: true,
    },
    {
      name: "Lentil + veggie bowl with olive oil",
      why: "Plant protein, fiber, and filling carbs.",
      vegan: true,
      vegetarian: true,
      pescatarian: true,
      keto: false,
      glutenFree: true,
      dairyFree: true,
      lowSodium: true,
      lowSugar: true,
    },
    {
      name: "Salmon + quinoa + roasted broccoli",
      why: "Omega-3s and balanced macros for heart and energy.",
      allergens: ["fish"],
      vegan: false,
      vegetarian: false,
      pescatarian: true,
      keto: false,
      glutenFree: true,
      dairyFree: true,
      lowSodium: true,
      lowSugar: true,
    },
    {
      name: "Turkey lettuce wraps with hummus + veggies",
      why: "Lower-carb, high-protein midday option.",
      allergens: ["sesame"],
      vegan: false,
      vegetarian: false,
      pescatarian: false,
      keto: true,
      glutenFree: true,
      dairyFree: true,
      lowSugar: true,
    },
    {
      name: "Chickpea salad sandwich on whole-grain bread",
      why: "Fiber-rich plant lunch that travels well.",
      allergens: ["wheat"],
      vegan: true,
      vegetarian: true,
      pescatarian: true,
      keto: false,
      glutenFree: false,
      dairyFree: true,
      lowSugar: true,
    },
    {
      name: "Tuna + avocado over mixed greens",
      why: "Protein and healthy fats with minimal prep.",
      allergens: ["fish"],
      vegan: false,
      vegetarian: false,
      pescatarian: true,
      keto: true,
      glutenFree: true,
      dairyFree: true,
      lowFodmap: true,
      lowSodium: true,
      lowSugar: true,
    },
    {
      name: "Buddha bowl: brown rice, roasted veggies, tahini",
      why: "Colorful plant lunch that keeps you full.",
      allergens: ["sesame"],
      vegan: true,
      vegetarian: true,
      pescatarian: true,
      keto: false,
      glutenFree: true,
      dairyFree: true,
      lowSugar: true,
    },
    {
      name: "Chicken soup with vegetables + side fruit",
      why: "Light, hydrating midday meal with easy protein.",
      vegan: false,
      vegetarian: false,
      pescatarian: false,
      keto: false,
      glutenFree: true,
      dairyFree: true,
      lowSugar: true,
    },
    {
      name: "Caprese-style tomato + mozzarella + basil (light oil)",
      why: "Simple Mediterranean plate — keep portions modest.",
      allergens: ["dairy"],
      vegan: false,
      vegetarian: true,
      pescatarian: true,
      keto: true,
      glutenFree: true,
      dairyFree: false,
      lowSugar: true,
    },
    {
      name: "Soba noodle bowl with edamame + greens",
      why: "Satisfying noodles with plant protein.",
      allergens: ["soy", "wheat"],
      vegan: true,
      vegetarian: true,
      pescatarian: true,
      keto: false,
      glutenFree: false,
      dairyFree: true,
      lowSugar: true,
    },
  ],
  dinner: [
    {
      name: "Baked salmon, sweet potato, steamed greens",
      why: "Omega-3s, complex carbs, and a calm dinner plate.",
      allergens: ["fish"],
      vegan: false,
      vegetarian: false,
      pescatarian: true,
      keto: false,
      glutenFree: true,
      dairyFree: true,
      lowSodium: true,
      lowSugar: true,
    },
    {
      name: "Stir-fried tofu, mixed vegetables, brown rice",
      why: "Plant-forward plate with fiber and steady energy.",
      allergens: ["soy"],
      vegan: true,
      vegetarian: true,
      pescatarian: true,
      keto: false,
      glutenFree: true,
      dairyFree: true,
      lowSugar: true,
    },
    {
      name: "Turkey chili with beans + side salad",
      why: "High protein and fiber; easy batch-cook dinner.",
      vegan: false,
      vegetarian: false,
      pescatarian: false,
      keto: false,
      glutenFree: true,
      dairyFree: true,
      lowSugar: true,
    },
    {
      name: "Zucchini noodles with turkey meatballs + tomato",
      why: "Lower-carb comfort dinner with solid protein.",
      vegan: false,
      vegetarian: false,
      pescatarian: false,
      keto: true,
      glutenFree: true,
      dairyFree: true,
      lowSugar: true,
    },
    {
      name: "Black bean tacos on corn tortillas + salsa + cabbage",
      why: "Fiber-rich, customizable, and naturally dairy-free.",
      vegan: true,
      vegetarian: true,
      pescatarian: true,
      keto: false,
      glutenFree: true,
      dairyFree: true,
      lowSugar: true,
    },
    {
      name: "Grilled shrimp + cauliflower rice + asparagus",
      why: "Light protein dinner that fits lower-carb goals.",
      allergens: ["shellfish"],
      vegan: false,
      vegetarian: false,
      pescatarian: true,
      keto: true,
      glutenFree: true,
      dairyFree: true,
      lowFodmap: true,
      lowSodium: true,
      lowSugar: true,
    },
    {
      name: "Sheet-pan chicken, potatoes, and Brussels sprouts",
      why: "One-pan dinner with protein and fiber.",
      vegan: false,
      vegetarian: false,
      pescatarian: false,
      keto: false,
      glutenFree: true,
      dairyFree: true,
      lowSugar: true,
    },
    {
      name: "Miso-glazed eggplant + jasmine rice + cucumber salad",
      why: "Savory plant dinner with a fresh side.",
      allergens: ["soy"],
      vegan: true,
      vegetarian: true,
      pescatarian: true,
      keto: false,
      glutenFree: true,
      dairyFree: true,
      lowSugar: true,
    },
    {
      name: "Cod baked with lemon, olive oil + green beans",
      why: "Light fish dinner that’s easy on digestion.",
      allergens: ["fish"],
      vegan: false,
      vegetarian: false,
      pescatarian: true,
      keto: true,
      glutenFree: true,
      dairyFree: true,
      lowFodmap: true,
      lowSodium: true,
      lowSugar: true,
    },
    {
      name: "Stuffed peppers with lean beef + cauliflower rice",
      why: "Hearty lower-carb dinner with built-in veggies.",
      vegan: false,
      vegetarian: false,
      pescatarian: false,
      keto: true,
      glutenFree: true,
      dairyFree: true,
      lowSugar: true,
    },
  ],
  snack: [
    {
      name: "Apple + a handful of almonds",
      why: "Fiber + healthy fats to bridge meals.",
      allergens: ["nuts", "tree nuts"],
      vegan: true,
      vegetarian: true,
      pescatarian: true,
      keto: false,
      glutenFree: true,
      dairyFree: true,
      lowSodium: true,
      lowSugar: true,
    },
    {
      name: "Carrot sticks + hummus",
      why: "Crunchy, filling, and lower sugar than packaged snacks.",
      allergens: ["sesame"],
      vegan: true,
      vegetarian: true,
      pescatarian: true,
      keto: false,
      glutenFree: true,
      dairyFree: true,
      lowSugar: true,
    },
    {
      name: "Hard-boiled eggs",
      why: "Simple high-protein snack with almost no prep.",
      allergens: ["eggs"],
      vegan: false,
      vegetarian: true,
      pescatarian: true,
      keto: true,
      glutenFree: true,
      dairyFree: true,
      lowFodmap: true,
      lowSodium: true,
      lowSugar: true,
    },
    {
      name: "Plain popcorn (air-popped) + spices",
      why: "Whole-grain volume snack without much sugar.",
      vegan: true,
      vegetarian: true,
      pescatarian: true,
      keto: false,
      glutenFree: true,
      dairyFree: true,
      lowSugar: true,
    },
    {
      name: "Edamame with sea salt (light)",
      why: "Plant protein snack that supports muscle goals.",
      allergens: ["soy"],
      vegan: true,
      vegetarian: true,
      pescatarian: true,
      keto: true,
      glutenFree: true,
      dairyFree: true,
      lowSugar: true,
    },
    {
      name: "Rice cakes + mashed avocado",
      why: "Light, gluten-friendly option when nuts are off-limits.",
      vegan: true,
      vegetarian: true,
      pescatarian: true,
      keto: false,
      glutenFree: true,
      dairyFree: true,
      lowFodmap: true,
      lowSugar: true,
    },
    {
      name: "Berry cup + a few walnuts",
      why: "Antioxidants and crunch without a sugar crash.",
      allergens: ["nuts", "tree nuts"],
      vegan: true,
      vegetarian: true,
      pescatarian: true,
      keto: false,
      glutenFree: true,
      dairyFree: true,
      lowSodium: true,
      lowSugar: true,
    },
    {
      name: "Turkey roll-ups with mustard + pickle",
      why: "Savory protein snack under 5 minutes.",
      vegan: false,
      vegetarian: false,
      pescatarian: false,
      keto: true,
      glutenFree: true,
      dairyFree: true,
      lowSugar: true,
    },
    {
      name: "Roasted chickpeas (light salt + spices)",
      why: "Crunchy plant snack that beats chips.",
      vegan: true,
      vegetarian: true,
      pescatarian: true,
      keto: false,
      glutenFree: true,
      dairyFree: true,
      lowSugar: true,
    },
    {
      name: "Skyr or plain yogurt with cinnamon",
      why: "High-protein sweet-tooth fix without dessert sugar.",
      allergens: ["dairy"],
      vegan: false,
      vegetarian: true,
      pescatarian: true,
      keto: true,
      glutenFree: true,
      dairyFree: false,
      lowSugar: true,
    },
  ],
};

const SLOT_LABELS: Record<MealSlot, string> = {
  breakfast: "Breakfast",
  lunch: "Lunch",
  dinner: "Dinner",
  snack: "Snacks",
};

function allergyKeys(profile: HealthProfile): Set<string> {
  const set = new Set<string>();
  for (const a of profile.allergies ?? []) {
    const n = norm(a);
    if (n.includes("peanut")) set.add("peanuts");
    if (
      n.includes("tree nut") ||
      (n.includes("nut") && !n.includes("peanut"))
    ) {
      set.add("nuts");
      set.add("tree nuts");
    }
    if (n.includes("dairy") || n.includes("milk") || n.includes("lactose"))
      set.add("dairy");
    if (n.includes("egg")) set.add("eggs");
    if (n.includes("soy")) set.add("soy");
    if (n.includes("wheat") || n.includes("gluten") || n.includes("celiac"))
      set.add("wheat");
    if (n.includes("sesame")) set.add("sesame");
    if (n.includes("shellfish") || n.includes("shrimp") || n.includes("crab"))
      set.add("shellfish");
    if (n.includes("fish") && !n.includes("shell")) set.add("fish");
  }
  // Conditions that act like restrictions
  for (const c of profile.conditions ?? []) {
    const n = norm(c);
    if (n.includes("celiac")) set.add("wheat");
    if (n.includes("lactose")) set.add("dairy");
  }
  return set;
}

function dietFlags(profile: HealthProfile) {
  const d = (profile.dietaryPreferences ?? []).map(norm);
  return {
    vegan: d.some((x) => x.includes("vegan")),
    vegetarian: d.some((x) => x.includes("vegetarian") && !x.includes("pesce")),
    pescatarian: d.some((x) => x.includes("pescatarian")),
    keto: d.some((x) => x.includes("keto")),
    glutenFree:
      d.some((x) => x.includes("gluten")) ||
      (profile.conditions ?? []).some((c) => norm(c).includes("celiac")),
    dairyFree:
      d.some((x) => x.includes("dairy-free") || x.includes("dairy free")) ||
      (profile.allergies ?? []).some((a) => {
        const n = norm(a);
        return (
          n.includes("dairy") || n.includes("milk") || n.includes("lactose")
        );
      }),
    lowFodmap: d.some((x) => x.includes("fodmap")),
    lowSodium:
      d.some((x) => x.includes("low sodium") || x.includes("low-salt")) ||
      matchAny(profile.goals ?? [], "blood pressure") ||
      (profile.conditions ?? []).some((c) =>
        /blood pressure|hypertension/i.test(c),
      ),
    lowSugar:
      d.some((x) => x.includes("low sugar")) ||
      matchAny(profile.goals ?? [], "blood sugar", "weight loss") ||
      (profile.conditions ?? []).some((c) => /diabetes/i.test(c)),
  };
}

function ideaAllowed(
  idea: MealIdea,
  bannedAllergens: Set<string>,
  diets: ReturnType<typeof dietFlags>,
): boolean {
  for (const a of idea.allergens ?? []) {
    if (bannedAllergens.has(a)) return false;
  }
  if (diets.vegan && idea.vegan === false) return false;
  if (diets.vegetarian && idea.vegetarian === false) return false;
  if (diets.pescatarian && idea.pescatarian === false) return false;
  if (diets.keto && idea.keto === false) return false;
  if (diets.glutenFree && idea.glutenFree === false) return false;
  if (diets.dairyFree && idea.dairyFree === false) return false;
  if (diets.lowFodmap && idea.lowFodmap === false) return false;
  if (diets.lowSodium && idea.lowSodium === false) return false;
  if (diets.lowSugar && idea.lowSugar === false) return false;
  return true;
}

/** Prefer ideas that better match active goals (soft nudge only). */
function scoreIdea(idea: MealIdea, goals: GoalKey[]): number {
  let score = 1;
  const name = norm(idea.name);
  for (const g of goals) {
    if (
      g === "muscle" &&
      /protein|egg|yogurt|cottage|turkey|chicken|tofu|edamame|salmon|tuna/.test(
        name,
      )
    )
      score += 2;
    if (
      g === "weight_loss" &&
      idea.lowSugar !== false &&
      /salad|lettuce|veggie|greek|omelette|chili/.test(name)
    )
      score += 2;
    if (
      g === "heart" &&
      /salmon|olive|oat|lentil|avocado|greens|quinoa/.test(name)
    )
      score += 2;
    if (g === "gut" && /oat|lentil|bean|yogurt|veggie|berry|chia/.test(name))
      score += 2;
    if (
      g === "blood_sugar" &&
      idea.lowSugar !== false &&
      /egg|yogurt|salad|chicken|salmon|tofu/.test(name)
    )
      score += 2;
    if (
      g === "anti_inflam" &&
      /salmon|berry|olive|greens|avocado|broccoli/.test(name)
    )
      score += 2;
    if (
      g === "cholesterol" &&
      /oat|bean|lentil|avocado|salmon|olive/.test(name)
    )
      score += 2;
    if (
      g === "blood_pressure" &&
      idea.lowSodium !== false &&
      /salad|steamed|baked|greens|avocado/.test(name)
    )
      score += 2;
    if (g === "energy" && /oat|banana|quinoa|rice|egg|yogurt/.test(name))
      score += 1;
    if (g === "clean" && idea.why.toLowerCase().includes("ultra") === false)
      score += 1;
  }
  return score;
}

/** Deterministic PRNG so the same seed always yields the same plan. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function seededShuffle<T>(items: T[], seed: number): T[] {
  const out = [...items];
  const rand = mulberry32(seed);
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}

function pickIdeas(
  slot: MealSlot,
  profile: HealthProfile,
  goals: GoalKey[],
  count: number,
  seed: number,
): MealIdea[] {
  const banned = allergyKeys(profile);
  const diets = dietFlags(profile);
  const pool = IDEA_POOL[slot].filter((idea) =>
    ideaAllowed(idea, banned, diets),
  );
  if (pool.length === 0) {
    return [
      withRecipe({
        name: "Build a plate: protein + vegetables + whole grain",
        why: "We filtered common allergens/diets — keep it simple and scan packaged foods to check fit.",
      }),
    ];
  }

  // Day seed drives the shuffle so foods rotate every calendar day.
  const slotSeed = (seed ^ (hashStr(slot) * 0x9e3779b9)) >>> 0;
  const shuffled = seededShuffle(pool, slotSeed);

  // Soft goal nudge inside today's shuffled order — never override daily variety.
  const windowSize = Math.min(shuffled.length, Math.max(count * 3, count + 2));
  const window = shuffled.slice(0, windowSize);
  const order = new Map(window.map((idea, i) => [idea.name, i]));
  window.sort((a, b) => {
    const goalDiff = scoreIdea(b, goals) - scoreIdea(a, goals);
    // Only reorder for a clear goal edge; otherwise keep day shuffle order.
    if (Math.abs(goalDiff) >= 3) return goalDiff;
    return (order.get(a.name) ?? 0) - (order.get(b.name) ?? 0);
  });

  return window.slice(0, Math.min(count, window.length)).map(withRecipe);
}

function withRecipe(idea: MealIdea): MealIdea {
  const recipe = MEAL_RECIPES[idea.name] ?? idea.recipe;
  return recipe ? { ...idea, recipe } : idea;
}

function hashStr(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

function buildAvoids(profile: HealthProfile): string[] {
  const avoids: string[] = [];
  for (const a of profile.allergies ?? []) {
    if (a.trim()) avoids.push(`Avoid ${a.trim()}`);
  }
  for (const d of profile.dietaryPreferences ?? []) {
    if (d.trim()) avoids.push(`Follow ${d.trim()}`);
  }
  for (const c of profile.conditions ?? []) {
    const n = norm(c);
    if (n.includes("diabetes"))
      avoids.push("Limit sugary drinks and refined carbs");
    if (n.includes("gerd") || n.includes("reflux"))
      avoids.push("Go easy on fried, spicy, and late heavy meals");
    if (n.includes("gout"))
      avoids.push("Limit organ meats and very high-purine foods");
    if (n.includes("kidney"))
      avoids.push("Watch sodium and discuss protein with your clinician");
    if (n.includes("ibs") || n.includes("fodmap"))
      avoids.push("Mind trigger foods; prefer gentler fiber sources");
  }
  return [...new Set(avoids)].slice(0, 8);
}

function buildTips(profile: HealthProfile, goals: GoalKey[]): string[] {
  const tips: string[] = [
    "Scan packaged foods before you buy — scores adapt to your profile.",
    "Aim for protein + fiber at most meals to stay full longer.",
  ];
  if (goals.includes("weight_loss"))
    tips.push("Use a smaller plate and pause for drinks between bites.");
  if (goals.includes("muscle"))
    tips.push("Include a protein source in every meal and snack.");
  if (goals.includes("blood_sugar") || goals.includes("energy"))
    tips.push("Pair carbs with protein or fat to blunt sugar spikes.");
  if (goals.includes("blood_pressure") || goals.includes("heart"))
    tips.push("Cook more at home so you control salt.");
  if (goals.includes("gut"))
    tips.push(
      "Add one fermented food you tolerate (yogurt, kefir, sauerkraut).",
    );
  if ((profile.allergies ?? []).length > 0)
    tips.push("When in doubt, check the ingredients screen for allergen hits.");
  return [...new Set(tips)].slice(0, 5);
}

/**
 * Build a simple day-of meal plan from goals + allergies/diet/conditions.
 * Foods rotate each calendar day (same day = same plan unless seed is bumped).
 * Returns null when the user has not set any goals.
 */
export function buildMealPlan(
  profile: HealthProfile | null | undefined,
  seed = daySeed(),
): MealPlan | null {
  if (!profile?.goals?.length) return null;

  const goalKeys = detectGoals(profile.goals);
  const focusParts = goalKeys.map((k) => GOAL_FOCUS[k]);
  const focus = focusParts[0] ?? GOAL_FOCUS.general;

  const meals: MealPlanSection[] = (
    ["breakfast", "lunch", "dinner", "snack"] as MealSlot[]
  ).map((slot) => ({
    slot,
    label: SLOT_LABELS[slot],
    ideas: pickIdeas(
      slot,
      profile,
      goalKeys,
      slot === "snack" ? 2 : 2,
      seed + hashStr(slot),
    ),
  }));

  const title =
    profile.goals.length === 1
      ? `Plan for ${profile.goals[0]}`
      : "Your personal eat plan";

  return {
    title,
    focus,
    dateLabel: formatPlanDate(),
    goals: profile.goals,
    avoids: buildAvoids(profile),
    meals,
    tips: buildTips(profile, goalKeys),
  };
}

/** Stable daily seed so the plan feels fresh each day without random flicker. */
export function daySeed(d = new Date()): number {
  return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
}

/** Label for a daySeed (or any YYYYMMDD-ish int); falls back to today. */
export function formatPlanDate(seed?: number): string {
  let d = new Date();
  if (seed != null && seed >= 20000101 && seed <= 21001231) {
    const y = Math.floor(seed / 10000);
    const m = Math.floor((seed % 10000) / 100) - 1;
    const day = seed % 100;
    const parsed = new Date(y, m, day);
    if (!Number.isNaN(parsed.getTime())) d = parsed;
  }
  return d.toLocaleDateString(undefined, {
    weekday: "long",
    month: "short",
    day: "numeric",
  });
}

export function hasMealPlanGoals(
  profile: HealthProfile | null | undefined,
): boolean {
  return (profile?.goals?.length ?? 0) > 0;
}
