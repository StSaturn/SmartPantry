import type { RecipeDietaryTag } from "./recipe";

/**
 * The 12 internal prototype recipes (roadmap D6). Every title, ingredient line,
 * and instruction below was written for Smart Pantry; none is copied or adapted
 * from a third-party source. Founder review is required before public release.
 * Dietary tags are author-supplied and not verified.
 *
 * Ingredient amounts hold a number and a unit (or just a number); the noun lives
 * in `name`. Steps may reference an amount with {iN} (1-based) so it scales too.
 */
export interface CuratedIngredientSeed {
  amount: string;
  name: string;
  preparation?: string;
  /** Canonical ingredient id from the ingredient seed; omit for free text. */
  ingredientId?: string;
}

export interface CuratedRecipeSeed {
  /** Fixed ids keep the seed idempotent and let tests refer to a recipe. */
  id: string;
  title: string;
  description: string;
  baseServings: number;
  prepMinutes: number;
  cookMinutes: number;
  toolsNote: string;
  dietaryTags: RecipeDietaryTag[];
  ingredients: CuratedIngredientSeed[];
  steps: string[];
}

export const CURATED_SOURCE_LABEL = "Smart Pantry internal prototype content";
export const CURATED_ATTRIBUTION =
  "Written by the Smart Pantry project for prototype use. Original text, not adapted from any third-party recipe. Pending founder review before public release.";

const rid = (n: number) => `c0ffee00-0000-4000-8000-${String(n).padStart(12, "0")}`;

export const CURATED_RECIPES: readonly CuratedRecipeSeed[] = [
  {
    id: rid(1),
    title: "Garlic Butter Spaghetti",
    description: "A quick pasta tossed in garlicky butter with a little cheese and parsley.",
    baseServings: 4,
    prepMinutes: 10,
    cookMinutes: 15,
    toolsNote: "Large pot, large skillet, colander",
    dietaryTags: ["vegetarian", "nut_free", "egg_free"],
    ingredients: [
      { amount: "12 oz wt", name: "spaghetti", ingredientId: "spaghetti" },
      { amount: "4 tbsp", name: "butter", ingredientId: "butter" },
      { amount: "4", name: "garlic cloves", preparation: "thinly sliced", ingredientId: "garlic" },
      { amount: "1/2 tsp", name: "red pepper flakes", ingredientId: "red-pepper-flakes" },
      { amount: "1/2 cup", name: "grated parmesan", ingredientId: "parmesan-cheese" },
      {
        amount: "1/4 cup",
        name: "fresh parsley",
        preparation: "chopped",
        ingredientId: "fresh-parsley",
      },
      { amount: "1 tbsp", name: "salt for the pasta water", ingredientId: "salt" },
      { amount: "to taste", name: "black pepper", ingredientId: "black-pepper" },
    ],
    steps: [
      "Bring a large pot of water to a boil. Stir in {i7}, add {i1}, and cook until just tender, following the package time.",
      "Scoop out about a cup of the cooking water, then drain the pasta.",
      "While the pasta cooks, melt {i2} in a large skillet over medium-low heat. Add {i3} and {i4} and cook gently for 1 to 2 minutes, until fragrant but not browned.",
      "Add the drained spaghetti to the skillet with a splash of the cooking water. Toss over low heat until glossy, adding more water if it looks dry.",
      "Take the pan off the heat. Toss in {i5} and {i6}, then season with {i8}. Serve right away.",
    ],
  },
  {
    id: rid(2),
    title: "Black Bean Quesadillas",
    description: "Crisp tortillas folded around seasoned beans and melted cheese.",
    baseServings: 4,
    prepMinutes: 10,
    cookMinutes: 15,
    toolsNote: "Large skillet, spatula",
    dietaryTags: ["vegetarian", "nut_free", "egg_free"],
    ingredients: [
      {
        amount: "1 1/2 cups",
        name: "cooked black beans",
        preparation: "drained and rinsed",
        ingredientId: "black-beans",
      },
      { amount: "1 tsp", name: "ground cumin", ingredientId: "ground-cumin" },
      { amount: "1/4 tsp", name: "salt", ingredientId: "salt" },
      {
        amount: "2 cups",
        name: "cheddar cheese",
        preparation: "shredded",
        ingredientId: "cheddar-cheese",
      },
      { amount: "4", name: "large flour tortillas", ingredientId: "tortillas" },
      { amount: "1/2 cup", name: "salsa", ingredientId: "salsa" },
      { amount: "1 tbsp", name: "vegetable oil", ingredientId: "vegetable-oil" },
      { amount: "to serve", name: "sour cream", ingredientId: "sour-cream" },
    ],
    steps: [
      "In a bowl, mash about half of the {i1} with a fork. Stir in {i2} and {i3}.",
      "Lay out {i5}. On half of each tortilla, spread the bean mixture, then add {i4} and {i6}, dividing them evenly. Fold each tortilla over.",
      "Warm a large skillet over medium heat with {i7}. Cook the quesadillas one or two at a time for 2 to 3 minutes per side, until golden and the cheese has melted.",
      "Rest for a minute, cut into wedges, and serve with {i8}.",
    ],
  },
  {
    id: rid(3),
    title: "Sheet-Pan Lemon Chicken and Potatoes",
    description: "Bone-in chicken thighs roasted over lemony potatoes on a single pan.",
    baseServings: 4,
    prepMinutes: 15,
    cookMinutes: 45,
    toolsNote: "Large rimmed sheet pan, instant-read thermometer",
    dietaryTags: ["gluten_free", "dairy_free", "nut_free", "egg_free"],
    ingredients: [
      {
        amount: "1 1/2 lb",
        name: "potatoes",
        preparation: "cut into 1-inch chunks",
        ingredientId: "potato",
      },
      {
        amount: "2 tbsp",
        name: "olive oil",
        preparation: "for the potatoes",
        ingredientId: "olive-oil",
      },
      { amount: "1 tsp", name: "salt", preparation: "for the potatoes", ingredientId: "salt" },
      { amount: "4", name: "garlic cloves", preparation: "smashed", ingredientId: "garlic" },
      { amount: "1 1/2 lb", name: "bone-in chicken thighs", ingredientId: "chicken-thighs" },
      {
        amount: "1 tbsp",
        name: "olive oil",
        preparation: "for the chicken",
        ingredientId: "olive-oil",
      },
      { amount: "1/2 tsp", name: "salt", preparation: "for the chicken", ingredientId: "salt" },
      { amount: "2 tsp", name: "dried oregano", ingredientId: "dried-oregano" },
      { amount: "1/2 tsp", name: "black pepper", ingredientId: "black-pepper" },
      { amount: "1", name: "lemon", ingredientId: "lemon" },
      {
        amount: "to garnish",
        name: "fresh parsley",
        preparation: "chopped",
        ingredientId: "fresh-parsley",
      },
    ],
    steps: [
      "Heat the oven to 425°F (220°C) with a rack in the middle.",
      "On a large sheet pan, toss {i1} with {i2}, {i3}, and {i4}. Spread them out and push them to the edges of the pan.",
      "Pat {i5} dry and rub with {i6}, {i7}, {i8}, and {i9}. Place the chicken skin side up in the middle of the pan. Slice half of the lemon and lay the slices around the chicken.",
      "Roast for 40 to 45 minutes, until the potatoes are browned and the thickest part of the chicken reads 165°F (74°C) on a thermometer.",
      "Squeeze the juice from the other lemon half over everything, rest for 5 minutes, and finish with {i11}.",
    ],
  },
  {
    id: rid(4),
    title: "Weeknight Tomato Soup",
    description: "A smooth, simple tomato soup made from pantry staples.",
    baseServings: 4,
    prepMinutes: 10,
    cookMinutes: 25,
    toolsNote: "Soup pot, blender or immersion blender",
    dietaryTags: ["vegetarian", "nut_free", "egg_free"],
    ingredients: [
      { amount: "2 tbsp", name: "olive oil", ingredientId: "olive-oil" },
      { amount: "1", name: "yellow onion", preparation: "chopped", ingredientId: "yellow-onion" },
      { amount: "3", name: "garlic cloves", preparation: "minced", ingredientId: "garlic" },
      { amount: "28 oz wt", name: "canned diced tomatoes", ingredientId: "canned-diced-tomatoes" },
      { amount: "2 cups", name: "vegetable broth", ingredientId: "vegetable-broth" },
      { amount: "1 tsp", name: "dried basil", ingredientId: "dried-basil" },
      { amount: "1/2 tsp", name: "sugar", ingredientId: "granulated-sugar" },
      {
        amount: "1/4 cup",
        name: "heavy cream",
        preparation: "optional",
        ingredientId: "heavy-cream",
      },
      { amount: "to taste", name: "salt and black pepper" },
    ],
    steps: [
      "Warm {i1} in a soup pot over medium heat. Add {i2} and cook for about 5 minutes, until soft.",
      "Stir in {i3} and cook for 30 seconds. Add {i4} with their juice, {i5}, {i6}, and {i7}.",
      "Bring to a simmer, then cook gently for 15 minutes.",
      "Blend the soup until smooth, either with an immersion blender or in batches in a blender. If you use a blender, fill it no more than halfway and vent the lid so steam can escape.",
      "Return the soup to the pot, stir in {i8} if you like, and season with {i9}. Reheat gently without boiling.",
    ],
  },
  {
    id: rid(5),
    title: "Veggie Fried Rice",
    description: "Day-old rice stir-fried with eggs, peas, and carrots.",
    baseServings: 4,
    prepMinutes: 15,
    cookMinutes: 15,
    toolsNote: "Large skillet or wok",
    dietaryTags: ["vegetarian", "dairy_free", "nut_free"],
    ingredients: [
      {
        amount: "4 cups",
        name: "cooked white rice",
        preparation: "cold, preferably a day old",
        ingredientId: "white-rice",
      },
      { amount: "2 tbsp", name: "vegetable oil", ingredientId: "vegetable-oil" },
      { amount: "1", name: "carrot", preparation: "finely diced", ingredientId: "carrot" },
      { amount: "1 cup", name: "frozen peas", ingredientId: "frozen-peas" },
      { amount: "2", name: "garlic cloves", preparation: "minced", ingredientId: "garlic" },
      { amount: "3", name: "eggs", preparation: "beaten", ingredientId: "eggs" },
      { amount: "4", name: "green onions", preparation: "sliced", ingredientId: "green-onion" },
      { amount: "3 tbsp", name: "soy sauce", ingredientId: "soy-sauce" },
      { amount: "2 tsp", name: "sesame oil", ingredientId: "sesame-oil" },
    ],
    steps: [
      "Break up {i1} with your fingers so the grains separate.",
      "Heat {i2} in a large skillet over medium-high heat. Cook {i3} for 2 to 3 minutes, then add {i4} and {i5} and cook for 1 minute more. Move everything to a plate.",
      "Pour {i6} into the empty pan and stir until just set, then break them into small pieces. Make sure the eggs are cooked through.",
      "Add the rice and stir-fry for 3 to 4 minutes, until hot all the way through. Return the vegetables to the pan.",
      "Stir in {i8} and {i9}, then fold in {i7}. Taste and adjust, and serve hot.",
    ],
  },
  {
    id: rid(6),
    title: "Fluffy Pancakes",
    description: "Tender stovetop pancakes from a simple batter.",
    baseServings: 4,
    prepMinutes: 10,
    cookMinutes: 15,
    toolsNote: "Large skillet or griddle, mixing bowls",
    dietaryTags: ["vegetarian", "nut_free"],
    ingredients: [
      { amount: "1 1/2 cups", name: "all-purpose flour", ingredientId: "all-purpose-flour" },
      { amount: "2 tbsp", name: "sugar", ingredientId: "granulated-sugar" },
      { amount: "2 tsp", name: "baking powder", ingredientId: "baking-powder" },
      { amount: "1/2 tsp", name: "salt", ingredientId: "salt" },
      { amount: "1 1/4 cups", name: "milk", ingredientId: "milk" },
      { amount: "1", name: "egg", ingredientId: "eggs" },
      {
        amount: "3 tbsp",
        name: "butter",
        preparation: "melted, plus more for the pan",
        ingredientId: "butter",
      },
      { amount: "1 tsp", name: "vanilla extract", ingredientId: "vanilla-extract" },
    ],
    steps: [
      "Whisk {i1}, {i2}, {i3}, and {i4} together in a large bowl.",
      "In another bowl, whisk {i5}, {i6}, {i7}, and {i8}.",
      "Pour the wet mixture into the dry and stir just until combined. A few lumps are fine, and the batter will thicken as it rests for 5 minutes.",
      "Heat a skillet over medium heat and lightly butter it. Pour in about 1/4 cup of batter per pancake.",
      "Cook until bubbles form on top and the edges look set, about 2 minutes. Flip and cook 1 to 2 minutes more, until golden. Keep warm and repeat with the remaining batter.",
    ],
  },
  {
    id: rid(7),
    title: "Chickpea and Spinach Curry",
    description: "A mild, creamy curry with chickpeas and wilted spinach, served over rice.",
    baseServings: 4,
    prepMinutes: 15,
    cookMinutes: 25,
    toolsNote: "Large saucepan or deep skillet",
    dietaryTags: ["vegetarian", "vegan", "dairy_free", "egg_free", "gluten_free"],
    ingredients: [
      { amount: "2 tbsp", name: "vegetable oil", ingredientId: "vegetable-oil" },
      { amount: "1", name: "yellow onion", preparation: "chopped", ingredientId: "yellow-onion" },
      { amount: "3", name: "garlic cloves", preparation: "minced", ingredientId: "garlic" },
      { amount: "1 tbsp", name: "fresh ginger", preparation: "grated", ingredientId: "ginger" },
      { amount: "2 tbsp", name: "curry powder", ingredientId: "curry-powder" },
      { amount: "14 oz wt", name: "canned diced tomatoes", ingredientId: "canned-diced-tomatoes" },
      { amount: "1 1/2 cups", name: "coconut milk", ingredientId: "coconut-milk" },
      {
        amount: "3 cups",
        name: "cooked chickpeas",
        preparation: "drained and rinsed",
        ingredientId: "chickpeas",
      },
      { amount: "5 oz wt", name: "baby spinach", ingredientId: "spinach" },
      { amount: "1", name: "lime", preparation: "juiced", ingredientId: "lime" },
      { amount: "to taste", name: "salt", ingredientId: "salt" },
      { amount: "to serve", name: "cooked rice", ingredientId: "white-rice" },
    ],
    steps: [
      "Heat {i1} in a large saucepan over medium heat. Cook {i2} for 5 minutes, until soft.",
      "Add {i3}, {i4}, and {i5}. Stir for 1 minute until fragrant.",
      "Pour in {i6} and {i7} and bring to a simmer. Cook for 10 minutes, stirring now and then, until slightly thickened.",
      "Add {i8} and simmer for 5 minutes. Stir in {i9} a handful at a time until wilted.",
      "Squeeze in the juice of {i10}, season with {i11}, and serve over {i12}.",
    ],
  },
  {
    id: rid(8),
    title: "Baked Apple Oatmeal",
    description: "A cozy, sliceable oatmeal baked with chopped apple and cinnamon.",
    baseServings: 6,
    prepMinutes: 15,
    cookMinutes: 35,
    toolsNote: "8-inch square baking dish",
    dietaryTags: ["vegetarian", "nut_free"],
    ingredients: [
      { amount: "2 cups", name: "rolled oats", ingredientId: "rolled-oats" },
      { amount: "1 1/2 tsp", name: "ground cinnamon", ingredientId: "ground-cinnamon" },
      { amount: "1 tsp", name: "baking powder", ingredientId: "baking-powder" },
      { amount: "1/4 tsp", name: "salt", ingredientId: "salt" },
      { amount: "2", name: "apples", preparation: "peeled and chopped", ingredientId: "apple" },
      { amount: "1 1/2 cups", name: "milk", ingredientId: "milk" },
      { amount: "1", name: "egg", ingredientId: "eggs" },
      { amount: "1/4 cup", name: "brown sugar", ingredientId: "brown-sugar" },
      {
        amount: "3 tbsp",
        name: "butter",
        preparation: "melted, plus more for the dish",
        ingredientId: "butter",
      },
      { amount: "1 tsp", name: "vanilla extract", ingredientId: "vanilla-extract" },
    ],
    steps: [
      "Heat the oven to 350°F (175°C) and butter the baking dish.",
      "In a large bowl, mix {i1}, {i2}, {i3}, and {i4}. Fold in {i5}.",
      "In a second bowl, whisk {i6}, {i7}, {i8}, {i9}, and {i10}.",
      "Pour the wet mixture over the oats and stir to combine. Spread it into the dish.",
      "Bake for 30 to 35 minutes, until the top is golden and the center is set. Cool for 10 minutes before cutting.",
    ],
  },
  {
    id: rid(9),
    title: "Simple Three-Bean Chili",
    description: "A hearty vegetarian chili built from canned beans and pantry spices.",
    baseServings: 6,
    prepMinutes: 15,
    cookMinutes: 40,
    toolsNote: "Large pot",
    dietaryTags: ["vegetarian", "vegan", "dairy_free", "egg_free", "nut_free"],
    ingredients: [
      { amount: "2 tbsp", name: "vegetable oil", ingredientId: "vegetable-oil" },
      { amount: "1", name: "yellow onion", preparation: "chopped", ingredientId: "yellow-onion" },
      { amount: "1", name: "bell pepper", preparation: "chopped", ingredientId: "bell-pepper" },
      { amount: "3", name: "garlic cloves", preparation: "minced", ingredientId: "garlic" },
      { amount: "2 tbsp", name: "chili powder", ingredientId: "chili-powder" },
      { amount: "2 tsp", name: "ground cumin", ingredientId: "ground-cumin" },
      { amount: "2 tbsp", name: "tomato paste", ingredientId: "tomato-paste" },
      { amount: "28 oz wt", name: "canned diced tomatoes", ingredientId: "canned-diced-tomatoes" },
      { amount: "2 cups", name: "vegetable broth", ingredientId: "vegetable-broth" },
      {
        amount: "1 1/2 cups",
        name: "cooked black beans",
        preparation: "drained and rinsed",
        ingredientId: "black-beans",
      },
      {
        amount: "1 1/2 cups",
        name: "cooked kidney beans",
        preparation: "drained and rinsed",
        ingredientId: "kidney-beans",
      },
      {
        amount: "1 1/2 cups",
        name: "cooked pinto beans",
        preparation: "drained and rinsed",
        ingredientId: "pinto-beans",
      },
      { amount: "to taste", name: "salt", ingredientId: "salt" },
    ],
    steps: [
      "Heat {i1} in a large pot over medium heat. Cook {i2} and {i3} for 7 minutes, until soft.",
      "Stir in {i4}, {i5}, {i6}, and {i7}. Cook for 1 minute, stirring so nothing scorches.",
      "Add {i8} and {i9}, then {i10}, {i11}, and {i12}. Bring to a boil.",
      "Lower the heat and simmer, partly covered, for 30 minutes, stirring now and then. Add a splash of water if it gets too thick.",
      "Season with {i13}. Serve hot, and for a thicker chili, mash a few beans against the side of the pot.",
    ],
  },
  {
    id: rid(10),
    title: "Cucumber Tomato Feta Salad",
    description: "A crisp, no-cook salad with a simple oil-and-vinegar dressing.",
    baseServings: 4,
    prepMinutes: 15,
    cookMinutes: 0,
    toolsNote: "Large bowl, small jar or bowl for the dressing",
    dietaryTags: ["vegetarian", "gluten_free", "nut_free", "egg_free"],
    ingredients: [
      { amount: "2", name: "cucumbers", preparation: "sliced", ingredientId: "cucumber" },
      { amount: "3", name: "tomatoes", preparation: "cut into wedges", ingredientId: "tomato" },
      { amount: "1/2", name: "red onion", preparation: "thinly sliced", ingredientId: "red-onion" },
      {
        amount: "4 oz wt",
        name: "feta cheese",
        preparation: "crumbled",
        ingredientId: "feta-cheese",
      },
      { amount: "1/2 cup", name: "olives", ingredientId: "olives" },
      { amount: "3 tbsp", name: "olive oil", ingredientId: "olive-oil" },
      { amount: "2 tbsp", name: "red wine vinegar" },
      { amount: "1 tsp", name: "dried oregano", ingredientId: "dried-oregano" },
      { amount: "to taste", name: "salt and black pepper" },
    ],
    steps: [
      "Put {i1}, {i2}, and {i3} in a large bowl.",
      "In a small bowl, whisk {i6}, {i7}, and {i8}. Season the dressing with {i9}.",
      "Pour the dressing over the vegetables and toss gently. Let it sit for 10 minutes so the flavors mingle.",
      "Top with {i4} and {i5}, and serve.",
    ],
  },
  {
    id: rid(11),
    title: "Soft Scrambled Eggs on Toast",
    description: "Creamy, slow-cooked eggs piled on buttered toast.",
    baseServings: 2,
    prepMinutes: 5,
    cookMinutes: 8,
    toolsNote: "Nonstick skillet, spatula, toaster",
    dietaryTags: ["vegetarian", "nut_free"],
    ingredients: [
      { amount: "4", name: "eggs", ingredientId: "eggs" },
      { amount: "2 tbsp", name: "milk", ingredientId: "milk" },
      { amount: "1/4 tsp", name: "salt", ingredientId: "salt" },
      { amount: "1 tbsp", name: "butter", ingredientId: "butter" },
      { amount: "2", name: "slices of bread", ingredientId: "bread" },
      { amount: "to taste", name: "black pepper", ingredientId: "black-pepper" },
    ],
    steps: [
      "Whisk {i1}, {i2}, and {i3} in a bowl until no streaks of white remain.",
      "Toast {i5} so it is ready when the eggs are done.",
      "Melt {i4} in a nonstick skillet over low heat. Pour in the eggs.",
      "Stir slowly with a spatula, pulling the eggs from the edges to the middle, for 4 to 6 minutes. Take the pan off the heat while the eggs still look slightly glossy, since they keep cooking, and make sure they are cooked through before serving.",
      "Spoon the eggs onto the toast and finish with {i6}.",
    ],
  },
  {
    id: rid(12),
    title: "Peanut Butter Banana Oat Cookies",
    description: "Soft, lightly sweet cookies from a few pantry ingredients and ripe bananas.",
    baseServings: 12,
    prepMinutes: 10,
    cookMinutes: 15,
    toolsNote: "Baking sheet, parchment paper, mixing bowl",
    dietaryTags: ["vegetarian", "dairy_free", "egg_free"],
    ingredients: [
      { amount: "2 ripe", name: "bananas", preparation: "mashed", ingredientId: "banana" },
      { amount: "1/2 cup", name: "peanut butter", ingredientId: "peanut-butter" },
      { amount: "2 tbsp", name: "honey", ingredientId: "honey" },
      { amount: "1 tsp", name: "vanilla extract", ingredientId: "vanilla-extract" },
      { amount: "1 1/2 cups", name: "rolled oats", ingredientId: "rolled-oats" },
      { amount: "1/2 tsp", name: "ground cinnamon", ingredientId: "ground-cinnamon" },
      {
        amount: "1/3 cup",
        name: "chocolate chips",
        preparation: "optional",
        ingredientId: "chocolate-chips",
      },
    ],
    steps: [
      "Heat the oven to 350°F (175°C) and line a baking sheet with parchment paper.",
      "In a large bowl, stir {i1}, {i2}, {i3}, and {i4} until smooth.",
      "Stir in {i5} and {i6}, then fold in {i7} if using.",
      "Drop heaping spoonfuls onto the baking sheet, about 2 inches apart, and press each one down gently.",
      "Bake for 12 to 15 minutes, until the edges are golden. Cool on the pan for 5 minutes before moving them to a rack.",
    ],
  },
];
