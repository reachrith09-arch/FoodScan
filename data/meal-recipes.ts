export interface MealRecipe {
  /** Approx total time, e.g. "10 min" */
  time: string;
  servings: string;
  ingredients: string[];
  steps: string[];
}

/**
 * Simple home recipes keyed by meal-plan idea name.
 * Keep steps short — everyday cooking, not restaurant technique.
 */
export const MEAL_RECIPES: Record<string, MealRecipe> = {
  "Greek yogurt bowl with berries + chia": {
    time: "5 min",
    servings: "1",
    ingredients: [
      "1 cup plain Greek yogurt",
      "½ cup mixed berries",
      "1 tbsp chia seeds",
      "Optional: drizzle of honey",
    ],
    steps: [
      "Spoon yogurt into a bowl.",
      "Top with berries and chia.",
      "Stir lightly and eat cold.",
    ],
  },
  "Veggie omelette + side salad": {
    time: "15 min",
    servings: "1",
    ingredients: [
      "2–3 eggs",
      "½ cup chopped spinach, peppers, or mushrooms",
      "1 tsp olive oil",
      "Pinch of salt and pepper",
      "Side: handful of mixed greens + lemon",
    ],
    steps: [
      "Whisk eggs with salt and pepper.",
      "Sauté veggies in oil 2–3 min.",
      "Pour eggs over veggies; cook until set, fold, plate with greens.",
    ],
  },
  "Overnight oats with banana + peanut butter": {
    time: "5 min + overnight",
    servings: "1",
    ingredients: [
      "½ cup rolled oats",
      "½ cup milk or plant milk",
      "1 tbsp peanut butter",
      "½ banana, sliced",
      "Pinch of cinnamon",
    ],
    steps: [
      "Mix oats, milk, peanut butter, and cinnamon in a jar.",
      "Refrigerate overnight (or at least 4 hours).",
      "Top with banana before eating.",
    ],
  },
  "Tofu scramble with spinach + tomatoes": {
    time: "15 min",
    servings: "1–2",
    ingredients: [
      "½ block firm tofu, crumbled",
      "1 cup spinach",
      "½ cup cherry tomatoes, halved",
      "1 tsp olive oil",
      "½ tsp turmeric, salt, pepper",
    ],
    steps: [
      "Warm oil in a pan; add tofu and turmeric.",
      "Cook 4–5 min, breaking tofu into scramble pieces.",
      "Add tomatoes and spinach; cook until wilted. Season and serve.",
    ],
  },
  "Cottage cheese + cucumber + cherry tomatoes": {
    time: "5 min",
    servings: "1",
    ingredients: [
      "1 cup low-fat cottage cheese",
      "½ cucumber, sliced",
      "1 cup cherry tomatoes",
      "Black pepper, optional herbs",
    ],
    steps: [
      "Scoop cottage cheese into a bowl.",
      "Add cucumber and tomatoes.",
      "Season with pepper and herbs.",
    ],
  },
  "Smoothie: spinach, berries, protein powder, almond milk": {
    time: "5 min",
    servings: "1",
    ingredients: [
      "1 cup unsweetened almond milk",
      "1 scoop protein powder",
      "1 cup spinach",
      "¾ cup frozen berries",
      "Optional: ice",
    ],
    steps: [
      "Add all ingredients to a blender.",
      "Blend until smooth (30–60 sec).",
      "Pour and drink right away.",
    ],
  },
  "Chia pudding with coconut milk + kiwi": {
    time: "5 min + chill",
    servings: "1",
    ingredients: [
      "3 tbsp chia seeds",
      "¾ cup coconut milk (or any milk)",
      "1 kiwi, sliced",
      "Optional: vanilla or cinnamon",
    ],
    steps: [
      "Stir chia into milk until no clumps.",
      "Chill 2+ hours or overnight.",
      "Top with kiwi before serving.",
    ],
  },
  "Smoked salmon on rice cakes + cucumber": {
    time: "5 min",
    servings: "1",
    ingredients: [
      "2–3 plain rice cakes",
      "2–3 oz smoked salmon",
      "½ cucumber, sliced",
      "Lemon wedge, black pepper",
    ],
    steps: [
      "Layer cucumber on rice cakes.",
      "Top with smoked salmon.",
      "Squeeze lemon and add pepper.",
    ],
  },
  "Buckwheat porridge with cinnamon + blueberries": {
    time: "15 min",
    servings: "1",
    ingredients: [
      "½ cup buckwheat groats (or flakes)",
      "1 cup water or milk",
      "½ cup blueberries",
      "½ tsp cinnamon",
      "Pinch of salt",
    ],
    steps: [
      "Simmer buckwheat in liquid with salt 10–12 min until soft.",
      "Stir in cinnamon.",
      "Top with blueberries and serve warm.",
    ],
  },
  "Egg muffins with spinach + peppers (batch cook)": {
    time: "30 min",
    servings: "6 muffins",
    ingredients: [
      "6 eggs",
      "1 cup chopped spinach",
      "½ cup diced peppers",
      "Salt, pepper, optional herbs",
      "Oil or liners for muffin tin",
    ],
    steps: [
      "Heat oven to 350°F (175°C). Grease a muffin tin.",
      "Whisk eggs; stir in veggies and seasoning.",
      "Pour into cups; bake 18–22 min until set. Cool and refrigerate.",
    ],
  },
  "Grilled chicken salad with olive oil + greens": {
    time: "20 min",
    servings: "1",
    ingredients: [
      "4–5 oz chicken breast",
      "3 cups mixed greens",
      "1 tbsp olive oil + lemon juice",
      "Optional: cucumber, tomato",
      "Salt and pepper",
    ],
    steps: [
      "Season chicken; grill or pan-cook 5–7 min per side until done.",
      "Slice chicken over greens and extras.",
      "Dress with olive oil and lemon.",
    ],
  },
  "Lentil + veggie bowl with olive oil": {
    time: "25 min",
    servings: "2",
    ingredients: [
      "1 cup cooked lentils (or canned, rinsed)",
      "2 cups roasted or sautéed veggies",
      "1 tbsp olive oil",
      "Lemon, salt, pepper, herbs",
    ],
    steps: [
      "Warm lentils if needed.",
      "Cook or reheat veggies.",
      "Combine in a bowl; dress with oil, lemon, and seasoning.",
    ],
  },
  "Salmon + quinoa + roasted broccoli": {
    time: "30 min",
    servings: "2",
    ingredients: [
      "2 salmon fillets",
      "¾ cup dry quinoa",
      "1 head broccoli, florets",
      "Olive oil, salt, pepper, lemon",
    ],
    steps: [
      "Cook quinoa per package (about 15 min).",
      "Toss broccoli with oil; roast at 400°F (200°C) 15–18 min.",
      "Bake or pan-sear salmon 10–12 min; plate with quinoa, broccoli, lemon.",
    ],
  },
  "Turkey lettuce wraps with hummus + veggies": {
    time: "10 min",
    servings: "1",
    ingredients: [
      "4–6 large lettuce leaves",
      "3–4 oz sliced turkey",
      "3 tbsp hummus",
      "Sliced cucumber, carrot, or bell pepper",
    ],
    steps: [
      "Spread hummus on each lettuce leaf.",
      "Add turkey and veggies.",
      "Roll like a wrap and eat.",
    ],
  },
  "Chickpea salad sandwich on whole-grain bread": {
    time: "10 min",
    servings: "1",
    ingredients: [
      "1 cup chickpeas, mashed",
      "1 tbsp olive oil or tahini",
      "Celery or onion (optional), lemon, salt, pepper",
      "2 slices whole-grain bread",
      "Lettuce or greens",
    ],
    steps: [
      "Mash chickpeas with oil, lemon, and seasoning.",
      "Stir in crunchy veggies if using.",
      "Pile onto bread with greens.",
    ],
  },
  "Tuna + avocado over mixed greens": {
    time: "8 min",
    servings: "1",
    ingredients: [
      "1 can tuna in water, drained",
      "½ avocado",
      "2 cups mixed greens",
      "Lemon, pepper, optional olive oil",
    ],
    steps: [
      "Flake tuna over greens.",
      "Add sliced or mashed avocado.",
      "Dress with lemon, pepper, and a little oil.",
    ],
  },
  "Buddha bowl: brown rice, roasted veggies, tahini": {
    time: "35 min",
    servings: "2",
    ingredients: [
      "1 cup cooked brown rice",
      "3 cups mixed veggies (sweet potato, broccoli, etc.)",
      "2 tbsp tahini + lemon + water to thin",
      "Olive oil, salt, pepper",
    ],
    steps: [
      "Roast veggies at 400°F (200°C) with oil 20–25 min.",
      "Warm rice and divide into bowls.",
      "Top with veggies; drizzle tahini-lemon sauce.",
    ],
  },
  "Chicken soup with vegetables + side fruit": {
    time: "30 min",
    servings: "3–4",
    ingredients: [
      "2 cups shredded cooked chicken (or raw pieces)",
      "4 cups low-sodium broth",
      "2 cups chopped carrots, celery, onion",
      "Herbs, pepper",
      "Side: apple or orange",
    ],
    steps: [
      "Simmer veggies in broth 10–12 min.",
      "Add chicken; cook until heated through (or until raw chicken is done).",
      "Season and serve with fruit on the side.",
    ],
  },
  "Caprese-style tomato + mozzarella + basil (light oil)": {
    time: "8 min",
    servings: "1",
    ingredients: [
      "2 tomatoes, sliced",
      "3–4 oz fresh mozzarella",
      "Fresh basil leaves",
      "1 tsp olive oil, salt, pepper",
    ],
    steps: [
      "Layer tomato and mozzarella on a plate.",
      "Tuck in basil leaves.",
      "Drizzle oil; season lightly.",
    ],
  },
  "Soba noodle bowl with edamame + greens": {
    time: "20 min",
    servings: "1–2",
    ingredients: [
      "3 oz soba noodles",
      "½ cup shelled edamame",
      "2 cups greens (spinach or bok choy)",
      "1 tbsp soy sauce or tamari + sesame oil (optional)",
    ],
    steps: [
      "Cook soba per package; drain and rinse.",
      "Warm edamame and wilt greens in a pan.",
      "Toss noodles with veggies and sauce; serve.",
    ],
  },
  "Baked salmon, sweet potato, steamed greens": {
    time: "35 min",
    servings: "2",
    ingredients: [
      "2 salmon fillets",
      "2 small sweet potatoes",
      "3 cups greens (spinach, kale, or broccoli)",
      "Olive oil, salt, pepper, lemon",
    ],
    steps: [
      "Bake sweet potatoes at 400°F (200°C) 25–30 min.",
      "Bake salmon alongside for the last 12–15 min.",
      "Steam greens; plate everything with lemon.",
    ],
  },
  "Stir-fried tofu, mixed vegetables, brown rice": {
    time: "25 min",
    servings: "2",
    ingredients: [
      "½ block firm tofu, cubed",
      "3 cups mixed stir-fry veggies",
      "2 cups cooked brown rice",
      "1 tbsp oil, garlic, low-sodium soy/tamari",
    ],
    steps: [
      "Pan-fry tofu in oil until golden.",
      "Add veggies; stir-fry 5–7 min.",
      "Season; serve over warm brown rice.",
    ],
  },
  "Turkey chili with beans + side salad": {
    time: "35 min",
    servings: "4",
    ingredients: [
      "1 lb ground turkey",
      "1 can beans, rinsed",
      "1 can diced tomatoes",
      "Chili powder, cumin, onion, garlic",
      "Side salad greens",
    ],
    steps: [
      "Brown turkey with onion and garlic.",
      "Add tomatoes, beans, and spices; simmer 20 min.",
      "Serve with a simple side salad.",
    ],
  },
  "Zucchini noodles with turkey meatballs + tomato": {
    time: "30 min",
    servings: "2",
    ingredients: [
      "2 zucchini, spiralized (or pre-cut zoodles)",
      "8–10 turkey meatballs (homemade or store)",
      "1 cup tomato sauce (low sugar)",
      "Olive oil, herbs, pepper",
    ],
    steps: [
      "Bake or pan-cook meatballs until done.",
      "Warm sauce; toss briefly with zucchini noodles (1–2 min).",
      "Top zoodles with meatballs and sauce.",
    ],
  },
  "Black bean tacos on corn tortillas + salsa + cabbage": {
    time: "20 min",
    servings: "2",
    ingredients: [
      "1 can black beans, rinsed and warmed",
      "4–6 corn tortillas",
      "Shredded cabbage",
      "Salsa, lime, cilantro (optional)",
    ],
    steps: [
      "Warm tortillas in a dry pan.",
      "Fill with beans, cabbage, and salsa.",
      "Finish with lime.",
    ],
  },
  "Grilled shrimp + cauliflower rice + asparagus": {
    time: "20 min",
    servings: "2",
    ingredients: [
      "12 oz shrimp, peeled",
      "3 cups cauliflower rice",
      "1 bunch asparagus",
      "Olive oil, garlic, lemon, salt, pepper",
    ],
    steps: [
      "Toss shrimp and asparagus with oil and seasoning; grill or roast 8–10 min.",
      "Sauté cauliflower rice 5 min.",
      "Plate together with lemon.",
    ],
  },
  "Sheet-pan chicken, potatoes, and Brussels sprouts": {
    time: "40 min",
    servings: "3–4",
    ingredients: [
      "1–1.5 lb chicken thighs or breasts",
      "1 lb baby potatoes, halved",
      "1 lb Brussels sprouts, halved",
      "Olive oil, salt, pepper, garlic powder",
    ],
    steps: [
      "Heat oven to 425°F (220°C).",
      "Toss everything with oil and seasoning on a sheet pan.",
      "Roast 30–35 min, flipping once, until chicken is cooked through.",
    ],
  },
  "Miso-glazed eggplant + jasmine rice + cucumber salad": {
    time: "30 min",
    servings: "2",
    ingredients: [
      "1 large eggplant, sliced",
      "1–2 tbsp miso + 1 tsp oil + splash water",
      "1 cup cooked jasmine rice",
      "1 cucumber, sliced + rice vinegar",
    ],
    steps: [
      "Brush eggplant with miso mix; roast at 400°F (200°C) 20–25 min.",
      "Cook rice.",
      "Toss cucumber with vinegar; serve with eggplant and rice.",
    ],
  },
  "Cod baked with lemon, olive oil + green beans": {
    time: "25 min",
    servings: "2",
    ingredients: [
      "2 cod fillets",
      "2 cups green beans",
      "1 tbsp olive oil, lemon slices",
      "Salt, pepper, herbs",
    ],
    steps: [
      "Heat oven to 400°F (200°C).",
      "Place cod and green beans on a pan; drizzle oil, add lemon and seasoning.",
      "Bake 12–15 min until fish flakes easily.",
    ],
  },
  "Stuffed peppers with lean beef + cauliflower rice": {
    time: "40 min",
    servings: "4",
    ingredients: [
      "4 bell peppers, tops and seeds removed",
      "¾ lb lean ground beef",
      "2 cups cauliflower rice",
      "Tomato sauce, onion, spices",
    ],
    steps: [
      "Brown beef with onion and spices; mix with cauliflower rice and a little sauce.",
      "Stuff peppers; stand in a baking dish with a splash of water.",
      "Bake at 375°F (190°C) 25–30 min until peppers are tender.",
    ],
  },
  "Apple + a handful of almonds": {
    time: "2 min",
    servings: "1",
    ingredients: ["1 apple", "A small handful of almonds (about 15–20)"],
    steps: [
      "Wash and slice the apple if you like.",
      "Pair with almonds and eat.",
    ],
  },
  "Carrot sticks + hummus": {
    time: "5 min",
    servings: "1",
    ingredients: ["2–3 carrots, cut into sticks", "⅓ cup hummus"],
    steps: [
      "Peel and cut carrots (or use pre-cut).",
      "Scoop hummus into a small bowl.",
      "Dip and eat.",
    ],
  },
  "Hard-boiled eggs": {
    time: "15 min",
    servings: "2 eggs",
    ingredients: ["2–4 eggs", "Water", "Optional: salt and pepper"],
    steps: [
      "Cover eggs with water; bring to a boil.",
      "Turn off heat, cover, sit 9–12 min.",
      "Cool in cold water, peel, and season.",
    ],
  },
  "Plain popcorn (air-popped) + spices": {
    time: "5 min",
    servings: "1–2",
    ingredients: [
      "¼ cup popcorn kernels",
      "Optional: paprika, garlic powder, cinnamon",
      "Light salt if needed",
    ],
    steps: [
      "Air-pop kernels (or use a popcorn maker).",
      "Toss with spices while warm.",
      "Eat as a volume snack.",
    ],
  },
  "Edamame with sea salt (light)": {
    time: "8 min",
    servings: "1",
    ingredients: [
      "1 cup frozen edamame in pods or shelled",
      "Pinch of sea salt",
    ],
    steps: [
      "Boil or microwave edamame until hot.",
      "Drain and sprinkle lightly with salt.",
      "Eat warm.",
    ],
  },
  "Rice cakes + mashed avocado": {
    time: "5 min",
    servings: "1",
    ingredients: [
      "2–3 plain rice cakes",
      "½ ripe avocado",
      "Lemon, salt, pepper",
    ],
    steps: [
      "Mash avocado with lemon, salt, and pepper.",
      "Spread on rice cakes.",
      "Eat right away.",
    ],
  },
  "Berry cup + a few walnuts": {
    time: "3 min",
    servings: "1",
    ingredients: ["1 cup mixed berries", "6–8 walnut halves"],
    steps: ["Rinse berries.", "Add walnuts.", "Eat as a quick snack."],
  },
  "Turkey roll-ups with mustard + pickle": {
    time: "5 min",
    servings: "1",
    ingredients: [
      "4–6 slices turkey breast",
      "Mustard",
      "2–3 pickle spears, sliced",
    ],
    steps: [
      "Spread a thin layer of mustard on turkey.",
      "Add pickle; roll tightly.",
      "Repeat and eat.",
    ],
  },
  "Roasted chickpeas (light salt + spices)": {
    time: "30 min",
    servings: "2–3 snacks",
    ingredients: [
      "1 can chickpeas, rinsed and dried",
      "1 tsp oil",
      "Paprika, cumin, light salt",
    ],
    steps: [
      "Toss chickpeas with oil and spices.",
      "Roast at 400°F (200°C) 25–30 min, shaking once.",
      "Cool slightly for crunch.",
    ],
  },
  "Skyr or plain yogurt with cinnamon": {
    time: "2 min",
    servings: "1",
    ingredients: [
      "1 cup skyr or plain yogurt",
      "½ tsp cinnamon",
      "Optional: few berries",
    ],
    steps: [
      "Scoop yogurt into a bowl.",
      "Dust with cinnamon.",
      "Add berries if you want.",
    ],
  },
  "Build a plate: protein + vegetables + whole grain": {
    time: "20 min",
    servings: "1",
    ingredients: [
      "Palm-sized protein (eggs, fish, tofu, chicken, beans)",
      "2 cups non-starchy vegetables",
      "½–1 cup cooked whole grain or starchy veg",
      "1 tsp olive oil or avocado",
    ],
    steps: [
      "Cook or reheat your protein.",
      "Steam, roast, or sauté vegetables.",
      "Add a whole grain; finish with a little healthy fat.",
    ],
  },
};
