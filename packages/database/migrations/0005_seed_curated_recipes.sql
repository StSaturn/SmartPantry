-- Task 005: the 12 internal prototype recipes (roadmap D6).
-- GENERATED from packages/domain/src/curated-recipes.ts by `pnpm --filter @smartpantry/database seed:recipes`.
-- Do not edit by hand; a test fails if this file drifts from the source data.
-- Original, project-authored content; no third-party text. Founder review is required before public release.
begin;
insert into public.recipes (id, visibility, current_version_id) values ('c0ffee00-0000-4000-8000-000000000001', 'curated', null);
insert into public.recipe_versions (id, recipe_id, version_number, title, description, base_servings, prep_minutes, cook_minutes, tools_note, source_label, source_attribution, dietary_tags, is_prototype_content) values ('c0ffee01-0000-4000-8000-000000000001', 'c0ffee00-0000-4000-8000-000000000001', 1, 'Garlic Butter Spaghetti', 'A quick pasta tossed in garlicky butter with a little cheese and parsley.', 4, 10, 15, 'Large pot, large skillet, colander', 'Smart Pantry internal prototype content', 'Written by the Smart Pantry project for prototype use. Original text, not adapted from any third-party recipe. Pending founder review before public release.', array['vegetarian', 'nut_free', 'egg_free']::text[], true);
update public.recipes set current_version_id = 'c0ffee01-0000-4000-8000-000000000001' where id = 'c0ffee00-0000-4000-8000-000000000001';
insert into public.recipe_ingredients (version_id, position, amount_text, amount_kind, amount_low, amount_high, amount_unit, unit_word, amount_approximate, normalized_low, normalized_high, normalized_unit, name, preparation, ingredient_id) values
  ('c0ffee01-0000-4000-8000-000000000001', 1, '12 oz wt', 'exact', 12, null, 'oz', null, false, 340.1942775, null, 'g', 'spaghetti', null, 'spaghetti'),
  ('c0ffee01-0000-4000-8000-000000000001', 2, '4 tbsp', 'exact', 4, null, 'tbsp', null, false, 59.147059125, null, 'ml', 'butter', null, 'butter'),
  ('c0ffee01-0000-4000-8000-000000000001', 3, '4', 'count', 4, null, null, null, false, 4, null, 'each', 'garlic cloves', 'thinly sliced', 'garlic'),
  ('c0ffee01-0000-4000-8000-000000000001', 4, '1/2 tsp', 'exact', 0.5, null, 'tsp', null, false, 2.464460796875, null, 'ml', 'red pepper flakes', null, 'red-pepper-flakes'),
  ('c0ffee01-0000-4000-8000-000000000001', 5, '1/2 cup', 'exact', 0.5, null, 'cup', null, false, 118.29411825, null, 'ml', 'grated parmesan', null, 'parmesan-cheese'),
  ('c0ffee01-0000-4000-8000-000000000001', 6, '1/4 cup', 'exact', 0.25, null, 'cup', null, false, 59.147059125, null, 'ml', 'fresh parsley', 'chopped', 'fresh-parsley'),
  ('c0ffee01-0000-4000-8000-000000000001', 7, '1 tbsp', 'exact', 1, null, 'tbsp', null, false, 14.78676478125, null, 'ml', 'salt for the pasta water', null, 'salt'),
  ('c0ffee01-0000-4000-8000-000000000001', 8, 'to taste', 'text', null, null, null, null, false, null, null, null, 'black pepper', null, 'black-pepper');
insert into public.recipe_steps (version_id, position, instruction) values
  ('c0ffee01-0000-4000-8000-000000000001', 1, 'Bring a large pot of water to a boil. Stir in {i7}, add {i1}, and cook until just tender, following the package time.'),
  ('c0ffee01-0000-4000-8000-000000000001', 2, 'Scoop out about a cup of the cooking water, then drain the pasta.'),
  ('c0ffee01-0000-4000-8000-000000000001', 3, 'While the pasta cooks, melt {i2} in a large skillet over medium-low heat. Add {i3} and {i4} and cook gently for 1 to 2 minutes, until fragrant but not browned.'),
  ('c0ffee01-0000-4000-8000-000000000001', 4, 'Add the drained spaghetti to the skillet with a splash of the cooking water. Toss over low heat until glossy, adding more water if it looks dry.'),
  ('c0ffee01-0000-4000-8000-000000000001', 5, 'Take the pan off the heat. Toss in {i5} and {i6}, then season with {i8}. Serve right away.');
insert into public.recipes (id, visibility, current_version_id) values ('c0ffee00-0000-4000-8000-000000000002', 'curated', null);
insert into public.recipe_versions (id, recipe_id, version_number, title, description, base_servings, prep_minutes, cook_minutes, tools_note, source_label, source_attribution, dietary_tags, is_prototype_content) values ('c0ffee01-0000-4000-8000-000000000002', 'c0ffee00-0000-4000-8000-000000000002', 1, 'Black Bean Quesadillas', 'Crisp tortillas folded around seasoned beans and melted cheese.', 4, 10, 15, 'Large skillet, spatula', 'Smart Pantry internal prototype content', 'Written by the Smart Pantry project for prototype use. Original text, not adapted from any third-party recipe. Pending founder review before public release.', array['vegetarian', 'nut_free', 'egg_free']::text[], true);
update public.recipes set current_version_id = 'c0ffee01-0000-4000-8000-000000000002' where id = 'c0ffee00-0000-4000-8000-000000000002';
insert into public.recipe_ingredients (version_id, position, amount_text, amount_kind, amount_low, amount_high, amount_unit, unit_word, amount_approximate, normalized_low, normalized_high, normalized_unit, name, preparation, ingredient_id) values
  ('c0ffee01-0000-4000-8000-000000000002', 1, '1 1/2 cups', 'exact', 1.5, null, 'cup', null, false, 354.88235475, null, 'ml', 'cooked black beans', 'drained and rinsed', 'black-beans'),
  ('c0ffee01-0000-4000-8000-000000000002', 2, '1 tsp', 'exact', 1, null, 'tsp', null, false, 4.92892159375, null, 'ml', 'ground cumin', null, 'ground-cumin'),
  ('c0ffee01-0000-4000-8000-000000000002', 3, '1/4 tsp', 'exact', 0.25, null, 'tsp', null, false, 1.2322303984375, null, 'ml', 'salt', null, 'salt'),
  ('c0ffee01-0000-4000-8000-000000000002', 4, '2 cups', 'exact', 2, null, 'cup', null, false, 473.176473, null, 'ml', 'cheddar cheese', 'shredded', 'cheddar-cheese'),
  ('c0ffee01-0000-4000-8000-000000000002', 5, '4', 'count', 4, null, null, null, false, 4, null, 'each', 'large flour tortillas', null, 'tortillas'),
  ('c0ffee01-0000-4000-8000-000000000002', 6, '1/2 cup', 'exact', 0.5, null, 'cup', null, false, 118.29411825, null, 'ml', 'salsa', null, 'salsa'),
  ('c0ffee01-0000-4000-8000-000000000002', 7, '1 tbsp', 'exact', 1, null, 'tbsp', null, false, 14.78676478125, null, 'ml', 'vegetable oil', null, 'vegetable-oil'),
  ('c0ffee01-0000-4000-8000-000000000002', 8, 'to serve', 'text', null, null, null, null, false, null, null, null, 'sour cream', null, 'sour-cream');
insert into public.recipe_steps (version_id, position, instruction) values
  ('c0ffee01-0000-4000-8000-000000000002', 1, 'In a bowl, mash about half of the {i1} with a fork. Stir in {i2} and {i3}.'),
  ('c0ffee01-0000-4000-8000-000000000002', 2, 'Lay out {i5}. On half of each tortilla, spread the bean mixture, then add {i4} and {i6}, dividing them evenly. Fold each tortilla over.'),
  ('c0ffee01-0000-4000-8000-000000000002', 3, 'Warm a large skillet over medium heat with {i7}. Cook the quesadillas one or two at a time for 2 to 3 minutes per side, until golden and the cheese has melted.'),
  ('c0ffee01-0000-4000-8000-000000000002', 4, 'Rest for a minute, cut into wedges, and serve with {i8}.');
insert into public.recipes (id, visibility, current_version_id) values ('c0ffee00-0000-4000-8000-000000000003', 'curated', null);
insert into public.recipe_versions (id, recipe_id, version_number, title, description, base_servings, prep_minutes, cook_minutes, tools_note, source_label, source_attribution, dietary_tags, is_prototype_content) values ('c0ffee01-0000-4000-8000-000000000003', 'c0ffee00-0000-4000-8000-000000000003', 1, 'Sheet-Pan Lemon Chicken and Potatoes', 'Bone-in chicken thighs roasted over lemony potatoes on a single pan.', 4, 15, 45, 'Large rimmed sheet pan, instant-read thermometer', 'Smart Pantry internal prototype content', 'Written by the Smart Pantry project for prototype use. Original text, not adapted from any third-party recipe. Pending founder review before public release.', array['gluten_free', 'dairy_free', 'nut_free', 'egg_free']::text[], true);
update public.recipes set current_version_id = 'c0ffee01-0000-4000-8000-000000000003' where id = 'c0ffee00-0000-4000-8000-000000000003';
insert into public.recipe_ingredients (version_id, position, amount_text, amount_kind, amount_low, amount_high, amount_unit, unit_word, amount_approximate, normalized_low, normalized_high, normalized_unit, name, preparation, ingredient_id) values
  ('c0ffee01-0000-4000-8000-000000000003', 1, '1 1/2 lb', 'exact', 1.5, null, 'lb', null, false, 680.388555, null, 'g', 'potatoes', 'cut into 1-inch chunks', 'potato'),
  ('c0ffee01-0000-4000-8000-000000000003', 2, '2 tbsp', 'exact', 2, null, 'tbsp', null, false, 29.5735295625, null, 'ml', 'olive oil', 'for the potatoes', 'olive-oil'),
  ('c0ffee01-0000-4000-8000-000000000003', 3, '1 tsp', 'exact', 1, null, 'tsp', null, false, 4.92892159375, null, 'ml', 'salt', 'for the potatoes', 'salt'),
  ('c0ffee01-0000-4000-8000-000000000003', 4, '4', 'count', 4, null, null, null, false, 4, null, 'each', 'garlic cloves', 'smashed', 'garlic'),
  ('c0ffee01-0000-4000-8000-000000000003', 5, '1 1/2 lb', 'exact', 1.5, null, 'lb', null, false, 680.388555, null, 'g', 'bone-in chicken thighs', null, 'chicken-thighs'),
  ('c0ffee01-0000-4000-8000-000000000003', 6, '1 tbsp', 'exact', 1, null, 'tbsp', null, false, 14.78676478125, null, 'ml', 'olive oil', 'for the chicken', 'olive-oil'),
  ('c0ffee01-0000-4000-8000-000000000003', 7, '1/2 tsp', 'exact', 0.5, null, 'tsp', null, false, 2.464460796875, null, 'ml', 'salt', 'for the chicken', 'salt'),
  ('c0ffee01-0000-4000-8000-000000000003', 8, '2 tsp', 'exact', 2, null, 'tsp', null, false, 9.8578431875, null, 'ml', 'dried oregano', null, 'dried-oregano'),
  ('c0ffee01-0000-4000-8000-000000000003', 9, '1/2 tsp', 'exact', 0.5, null, 'tsp', null, false, 2.464460796875, null, 'ml', 'black pepper', null, 'black-pepper'),
  ('c0ffee01-0000-4000-8000-000000000003', 10, '1', 'count', 1, null, null, null, false, 1, null, 'each', 'lemon', null, 'lemon'),
  ('c0ffee01-0000-4000-8000-000000000003', 11, 'to garnish', 'text', null, null, null, null, false, null, null, null, 'fresh parsley', 'chopped', 'fresh-parsley');
insert into public.recipe_steps (version_id, position, instruction) values
  ('c0ffee01-0000-4000-8000-000000000003', 1, 'Heat the oven to 425°F (220°C) with a rack in the middle.'),
  ('c0ffee01-0000-4000-8000-000000000003', 2, 'On a large sheet pan, toss {i1} with {i2}, {i3}, and {i4}. Spread them out and push them to the edges of the pan.'),
  ('c0ffee01-0000-4000-8000-000000000003', 3, 'Pat {i5} dry and rub with {i6}, {i7}, {i8}, and {i9}. Place the chicken skin side up in the middle of the pan. Slice half of the lemon and lay the slices around the chicken.'),
  ('c0ffee01-0000-4000-8000-000000000003', 4, 'Roast for 40 to 45 minutes, until the potatoes are browned and the thickest part of the chicken reads 165°F (74°C) on a thermometer.'),
  ('c0ffee01-0000-4000-8000-000000000003', 5, 'Squeeze the juice from the other lemon half over everything, rest for 5 minutes, and finish with {i11}.');
insert into public.recipes (id, visibility, current_version_id) values ('c0ffee00-0000-4000-8000-000000000004', 'curated', null);
insert into public.recipe_versions (id, recipe_id, version_number, title, description, base_servings, prep_minutes, cook_minutes, tools_note, source_label, source_attribution, dietary_tags, is_prototype_content) values ('c0ffee01-0000-4000-8000-000000000004', 'c0ffee00-0000-4000-8000-000000000004', 1, 'Weeknight Tomato Soup', 'A smooth, simple tomato soup made from pantry staples.', 4, 10, 25, 'Soup pot, blender or immersion blender', 'Smart Pantry internal prototype content', 'Written by the Smart Pantry project for prototype use. Original text, not adapted from any third-party recipe. Pending founder review before public release.', array['vegetarian', 'nut_free', 'egg_free']::text[], true);
update public.recipes set current_version_id = 'c0ffee01-0000-4000-8000-000000000004' where id = 'c0ffee00-0000-4000-8000-000000000004';
insert into public.recipe_ingredients (version_id, position, amount_text, amount_kind, amount_low, amount_high, amount_unit, unit_word, amount_approximate, normalized_low, normalized_high, normalized_unit, name, preparation, ingredient_id) values
  ('c0ffee01-0000-4000-8000-000000000004', 1, '2 tbsp', 'exact', 2, null, 'tbsp', null, false, 29.5735295625, null, 'ml', 'olive oil', null, 'olive-oil'),
  ('c0ffee01-0000-4000-8000-000000000004', 2, '1', 'count', 1, null, null, null, false, 1, null, 'each', 'yellow onion', 'chopped', 'yellow-onion'),
  ('c0ffee01-0000-4000-8000-000000000004', 3, '3', 'count', 3, null, null, null, false, 3, null, 'each', 'garlic cloves', 'minced', 'garlic'),
  ('c0ffee01-0000-4000-8000-000000000004', 4, '28 oz wt', 'exact', 28, null, 'oz', null, false, 793.7866475, null, 'g', 'canned diced tomatoes', null, 'canned-diced-tomatoes'),
  ('c0ffee01-0000-4000-8000-000000000004', 5, '2 cups', 'exact', 2, null, 'cup', null, false, 473.176473, null, 'ml', 'vegetable broth', null, 'vegetable-broth'),
  ('c0ffee01-0000-4000-8000-000000000004', 6, '1 tsp', 'exact', 1, null, 'tsp', null, false, 4.92892159375, null, 'ml', 'dried basil', null, 'dried-basil'),
  ('c0ffee01-0000-4000-8000-000000000004', 7, '1/2 tsp', 'exact', 0.5, null, 'tsp', null, false, 2.464460796875, null, 'ml', 'sugar', null, 'granulated-sugar'),
  ('c0ffee01-0000-4000-8000-000000000004', 8, '1/4 cup', 'exact', 0.25, null, 'cup', null, false, 59.147059125, null, 'ml', 'heavy cream', 'optional', 'heavy-cream'),
  ('c0ffee01-0000-4000-8000-000000000004', 9, 'to taste', 'text', null, null, null, null, false, null, null, null, 'salt and black pepper', null, null);
insert into public.recipe_steps (version_id, position, instruction) values
  ('c0ffee01-0000-4000-8000-000000000004', 1, 'Warm {i1} in a soup pot over medium heat. Add {i2} and cook for about 5 minutes, until soft.'),
  ('c0ffee01-0000-4000-8000-000000000004', 2, 'Stir in {i3} and cook for 30 seconds. Add {i4} with their juice, {i5}, {i6}, and {i7}.'),
  ('c0ffee01-0000-4000-8000-000000000004', 3, 'Bring to a simmer, then cook gently for 15 minutes.'),
  ('c0ffee01-0000-4000-8000-000000000004', 4, 'Blend the soup until smooth, either with an immersion blender or in batches in a blender. If you use a blender, fill it no more than halfway and vent the lid so steam can escape.'),
  ('c0ffee01-0000-4000-8000-000000000004', 5, 'Return the soup to the pot, stir in {i8} if you like, and season with {i9}. Reheat gently without boiling.');
insert into public.recipes (id, visibility, current_version_id) values ('c0ffee00-0000-4000-8000-000000000005', 'curated', null);
insert into public.recipe_versions (id, recipe_id, version_number, title, description, base_servings, prep_minutes, cook_minutes, tools_note, source_label, source_attribution, dietary_tags, is_prototype_content) values ('c0ffee01-0000-4000-8000-000000000005', 'c0ffee00-0000-4000-8000-000000000005', 1, 'Veggie Fried Rice', 'Day-old rice stir-fried with eggs, peas, and carrots.', 4, 15, 15, 'Large skillet or wok', 'Smart Pantry internal prototype content', 'Written by the Smart Pantry project for prototype use. Original text, not adapted from any third-party recipe. Pending founder review before public release.', array['vegetarian', 'dairy_free', 'nut_free']::text[], true);
update public.recipes set current_version_id = 'c0ffee01-0000-4000-8000-000000000005' where id = 'c0ffee00-0000-4000-8000-000000000005';
insert into public.recipe_ingredients (version_id, position, amount_text, amount_kind, amount_low, amount_high, amount_unit, unit_word, amount_approximate, normalized_low, normalized_high, normalized_unit, name, preparation, ingredient_id) values
  ('c0ffee01-0000-4000-8000-000000000005', 1, '4 cups', 'exact', 4, null, 'cup', null, false, 946.352946, null, 'ml', 'cooked white rice', 'cold, preferably a day old', 'white-rice'),
  ('c0ffee01-0000-4000-8000-000000000005', 2, '2 tbsp', 'exact', 2, null, 'tbsp', null, false, 29.5735295625, null, 'ml', 'vegetable oil', null, 'vegetable-oil'),
  ('c0ffee01-0000-4000-8000-000000000005', 3, '1', 'count', 1, null, null, null, false, 1, null, 'each', 'carrot', 'finely diced', 'carrot'),
  ('c0ffee01-0000-4000-8000-000000000005', 4, '1 cup', 'exact', 1, null, 'cup', null, false, 236.5882365, null, 'ml', 'frozen peas', null, 'frozen-peas'),
  ('c0ffee01-0000-4000-8000-000000000005', 5, '2', 'count', 2, null, null, null, false, 2, null, 'each', 'garlic cloves', 'minced', 'garlic'),
  ('c0ffee01-0000-4000-8000-000000000005', 6, '3', 'count', 3, null, null, null, false, 3, null, 'each', 'eggs', 'beaten', 'eggs'),
  ('c0ffee01-0000-4000-8000-000000000005', 7, '4', 'count', 4, null, null, null, false, 4, null, 'each', 'green onions', 'sliced', 'green-onion'),
  ('c0ffee01-0000-4000-8000-000000000005', 8, '3 tbsp', 'exact', 3, null, 'tbsp', null, false, 44.36029434375, null, 'ml', 'soy sauce', null, 'soy-sauce'),
  ('c0ffee01-0000-4000-8000-000000000005', 9, '2 tsp', 'exact', 2, null, 'tsp', null, false, 9.8578431875, null, 'ml', 'sesame oil', null, 'sesame-oil');
insert into public.recipe_steps (version_id, position, instruction) values
  ('c0ffee01-0000-4000-8000-000000000005', 1, 'Break up {i1} with your fingers so the grains separate.'),
  ('c0ffee01-0000-4000-8000-000000000005', 2, 'Heat {i2} in a large skillet over medium-high heat. Cook {i3} for 2 to 3 minutes, then add {i4} and {i5} and cook for 1 minute more. Move everything to a plate.'),
  ('c0ffee01-0000-4000-8000-000000000005', 3, 'Pour {i6} into the empty pan and stir until just set, then break them into small pieces. Make sure the eggs are cooked through.'),
  ('c0ffee01-0000-4000-8000-000000000005', 4, 'Add the rice and stir-fry for 3 to 4 minutes, until hot all the way through. Return the vegetables to the pan.'),
  ('c0ffee01-0000-4000-8000-000000000005', 5, 'Stir in {i8} and {i9}, then fold in {i7}. Taste and adjust, and serve hot.');
insert into public.recipes (id, visibility, current_version_id) values ('c0ffee00-0000-4000-8000-000000000006', 'curated', null);
insert into public.recipe_versions (id, recipe_id, version_number, title, description, base_servings, prep_minutes, cook_minutes, tools_note, source_label, source_attribution, dietary_tags, is_prototype_content) values ('c0ffee01-0000-4000-8000-000000000006', 'c0ffee00-0000-4000-8000-000000000006', 1, 'Fluffy Pancakes', 'Tender stovetop pancakes from a simple batter.', 4, 10, 15, 'Large skillet or griddle, mixing bowls', 'Smart Pantry internal prototype content', 'Written by the Smart Pantry project for prototype use. Original text, not adapted from any third-party recipe. Pending founder review before public release.', array['vegetarian', 'nut_free']::text[], true);
update public.recipes set current_version_id = 'c0ffee01-0000-4000-8000-000000000006' where id = 'c0ffee00-0000-4000-8000-000000000006';
insert into public.recipe_ingredients (version_id, position, amount_text, amount_kind, amount_low, amount_high, amount_unit, unit_word, amount_approximate, normalized_low, normalized_high, normalized_unit, name, preparation, ingredient_id) values
  ('c0ffee01-0000-4000-8000-000000000006', 1, '1 1/2 cups', 'exact', 1.5, null, 'cup', null, false, 354.88235475, null, 'ml', 'all-purpose flour', null, 'all-purpose-flour'),
  ('c0ffee01-0000-4000-8000-000000000006', 2, '2 tbsp', 'exact', 2, null, 'tbsp', null, false, 29.5735295625, null, 'ml', 'sugar', null, 'granulated-sugar'),
  ('c0ffee01-0000-4000-8000-000000000006', 3, '2 tsp', 'exact', 2, null, 'tsp', null, false, 9.8578431875, null, 'ml', 'baking powder', null, 'baking-powder'),
  ('c0ffee01-0000-4000-8000-000000000006', 4, '1/2 tsp', 'exact', 0.5, null, 'tsp', null, false, 2.464460796875, null, 'ml', 'salt', null, 'salt'),
  ('c0ffee01-0000-4000-8000-000000000006', 5, '1 1/4 cups', 'exact', 1.25, null, 'cup', null, false, 295.735295625, null, 'ml', 'milk', null, 'milk'),
  ('c0ffee01-0000-4000-8000-000000000006', 6, '1', 'count', 1, null, null, null, false, 1, null, 'each', 'egg', null, 'eggs'),
  ('c0ffee01-0000-4000-8000-000000000006', 7, '3 tbsp', 'exact', 3, null, 'tbsp', null, false, 44.36029434375, null, 'ml', 'butter', 'melted, plus more for the pan', 'butter'),
  ('c0ffee01-0000-4000-8000-000000000006', 8, '1 tsp', 'exact', 1, null, 'tsp', null, false, 4.92892159375, null, 'ml', 'vanilla extract', null, 'vanilla-extract');
insert into public.recipe_steps (version_id, position, instruction) values
  ('c0ffee01-0000-4000-8000-000000000006', 1, 'Whisk {i1}, {i2}, {i3}, and {i4} together in a large bowl.'),
  ('c0ffee01-0000-4000-8000-000000000006', 2, 'In another bowl, whisk {i5}, {i6}, {i7}, and {i8}.'),
  ('c0ffee01-0000-4000-8000-000000000006', 3, 'Pour the wet mixture into the dry and stir just until combined. A few lumps are fine, and the batter will thicken as it rests for 5 minutes.'),
  ('c0ffee01-0000-4000-8000-000000000006', 4, 'Heat a skillet over medium heat and lightly butter it. Pour in about 1/4 cup of batter per pancake.'),
  ('c0ffee01-0000-4000-8000-000000000006', 5, 'Cook until bubbles form on top and the edges look set, about 2 minutes. Flip and cook 1 to 2 minutes more, until golden. Keep warm and repeat with the remaining batter.');
insert into public.recipes (id, visibility, current_version_id) values ('c0ffee00-0000-4000-8000-000000000007', 'curated', null);
insert into public.recipe_versions (id, recipe_id, version_number, title, description, base_servings, prep_minutes, cook_minutes, tools_note, source_label, source_attribution, dietary_tags, is_prototype_content) values ('c0ffee01-0000-4000-8000-000000000007', 'c0ffee00-0000-4000-8000-000000000007', 1, 'Chickpea and Spinach Curry', 'A mild, creamy curry with chickpeas and wilted spinach, served over rice.', 4, 15, 25, 'Large saucepan or deep skillet', 'Smart Pantry internal prototype content', 'Written by the Smart Pantry project for prototype use. Original text, not adapted from any third-party recipe. Pending founder review before public release.', array['vegetarian', 'vegan', 'dairy_free', 'egg_free', 'gluten_free']::text[], true);
update public.recipes set current_version_id = 'c0ffee01-0000-4000-8000-000000000007' where id = 'c0ffee00-0000-4000-8000-000000000007';
insert into public.recipe_ingredients (version_id, position, amount_text, amount_kind, amount_low, amount_high, amount_unit, unit_word, amount_approximate, normalized_low, normalized_high, normalized_unit, name, preparation, ingredient_id) values
  ('c0ffee01-0000-4000-8000-000000000007', 1, '2 tbsp', 'exact', 2, null, 'tbsp', null, false, 29.5735295625, null, 'ml', 'vegetable oil', null, 'vegetable-oil'),
  ('c0ffee01-0000-4000-8000-000000000007', 2, '1', 'count', 1, null, null, null, false, 1, null, 'each', 'yellow onion', 'chopped', 'yellow-onion'),
  ('c0ffee01-0000-4000-8000-000000000007', 3, '3', 'count', 3, null, null, null, false, 3, null, 'each', 'garlic cloves', 'minced', 'garlic'),
  ('c0ffee01-0000-4000-8000-000000000007', 4, '1 tbsp', 'exact', 1, null, 'tbsp', null, false, 14.78676478125, null, 'ml', 'fresh ginger', 'grated', 'ginger'),
  ('c0ffee01-0000-4000-8000-000000000007', 5, '2 tbsp', 'exact', 2, null, 'tbsp', null, false, 29.5735295625, null, 'ml', 'curry powder', null, 'curry-powder'),
  ('c0ffee01-0000-4000-8000-000000000007', 6, '14 oz wt', 'exact', 14, null, 'oz', null, false, 396.89332375, null, 'g', 'canned diced tomatoes', null, 'canned-diced-tomatoes'),
  ('c0ffee01-0000-4000-8000-000000000007', 7, '1 1/2 cups', 'exact', 1.5, null, 'cup', null, false, 354.88235475, null, 'ml', 'coconut milk', null, 'coconut-milk'),
  ('c0ffee01-0000-4000-8000-000000000007', 8, '3 cups', 'exact', 3, null, 'cup', null, false, 709.7647095, null, 'ml', 'cooked chickpeas', 'drained and rinsed', 'chickpeas'),
  ('c0ffee01-0000-4000-8000-000000000007', 9, '5 oz wt', 'exact', 5, null, 'oz', null, false, 141.747615625, null, 'g', 'baby spinach', null, 'spinach'),
  ('c0ffee01-0000-4000-8000-000000000007', 10, '1', 'count', 1, null, null, null, false, 1, null, 'each', 'lime', 'juiced', 'lime'),
  ('c0ffee01-0000-4000-8000-000000000007', 11, 'to taste', 'text', null, null, null, null, false, null, null, null, 'salt', null, 'salt'),
  ('c0ffee01-0000-4000-8000-000000000007', 12, 'to serve', 'text', null, null, null, null, false, null, null, null, 'cooked rice', null, 'white-rice');
insert into public.recipe_steps (version_id, position, instruction) values
  ('c0ffee01-0000-4000-8000-000000000007', 1, 'Heat {i1} in a large saucepan over medium heat. Cook {i2} for 5 minutes, until soft.'),
  ('c0ffee01-0000-4000-8000-000000000007', 2, 'Add {i3}, {i4}, and {i5}. Stir for 1 minute until fragrant.'),
  ('c0ffee01-0000-4000-8000-000000000007', 3, 'Pour in {i6} and {i7} and bring to a simmer. Cook for 10 minutes, stirring now and then, until slightly thickened.'),
  ('c0ffee01-0000-4000-8000-000000000007', 4, 'Add {i8} and simmer for 5 minutes. Stir in {i9} a handful at a time until wilted.'),
  ('c0ffee01-0000-4000-8000-000000000007', 5, 'Squeeze in the juice of {i10}, season with {i11}, and serve over {i12}.');
insert into public.recipes (id, visibility, current_version_id) values ('c0ffee00-0000-4000-8000-000000000008', 'curated', null);
insert into public.recipe_versions (id, recipe_id, version_number, title, description, base_servings, prep_minutes, cook_minutes, tools_note, source_label, source_attribution, dietary_tags, is_prototype_content) values ('c0ffee01-0000-4000-8000-000000000008', 'c0ffee00-0000-4000-8000-000000000008', 1, 'Baked Apple Oatmeal', 'A cozy, sliceable oatmeal baked with chopped apple and cinnamon.', 6, 15, 35, '8-inch square baking dish', 'Smart Pantry internal prototype content', 'Written by the Smart Pantry project for prototype use. Original text, not adapted from any third-party recipe. Pending founder review before public release.', array['vegetarian', 'nut_free']::text[], true);
update public.recipes set current_version_id = 'c0ffee01-0000-4000-8000-000000000008' where id = 'c0ffee00-0000-4000-8000-000000000008';
insert into public.recipe_ingredients (version_id, position, amount_text, amount_kind, amount_low, amount_high, amount_unit, unit_word, amount_approximate, normalized_low, normalized_high, normalized_unit, name, preparation, ingredient_id) values
  ('c0ffee01-0000-4000-8000-000000000008', 1, '2 cups', 'exact', 2, null, 'cup', null, false, 473.176473, null, 'ml', 'rolled oats', null, 'rolled-oats'),
  ('c0ffee01-0000-4000-8000-000000000008', 2, '1 1/2 tsp', 'exact', 1.5, null, 'tsp', null, false, 7.393382390625, null, 'ml', 'ground cinnamon', null, 'ground-cinnamon'),
  ('c0ffee01-0000-4000-8000-000000000008', 3, '1 tsp', 'exact', 1, null, 'tsp', null, false, 4.92892159375, null, 'ml', 'baking powder', null, 'baking-powder'),
  ('c0ffee01-0000-4000-8000-000000000008', 4, '1/4 tsp', 'exact', 0.25, null, 'tsp', null, false, 1.2322303984375, null, 'ml', 'salt', null, 'salt'),
  ('c0ffee01-0000-4000-8000-000000000008', 5, '2', 'count', 2, null, null, null, false, 2, null, 'each', 'apples', 'peeled and chopped', 'apple'),
  ('c0ffee01-0000-4000-8000-000000000008', 6, '1 1/2 cups', 'exact', 1.5, null, 'cup', null, false, 354.88235475, null, 'ml', 'milk', null, 'milk'),
  ('c0ffee01-0000-4000-8000-000000000008', 7, '1', 'count', 1, null, null, null, false, 1, null, 'each', 'egg', null, 'eggs'),
  ('c0ffee01-0000-4000-8000-000000000008', 8, '1/4 cup', 'exact', 0.25, null, 'cup', null, false, 59.147059125, null, 'ml', 'brown sugar', null, 'brown-sugar'),
  ('c0ffee01-0000-4000-8000-000000000008', 9, '3 tbsp', 'exact', 3, null, 'tbsp', null, false, 44.36029434375, null, 'ml', 'butter', 'melted, plus more for the dish', 'butter'),
  ('c0ffee01-0000-4000-8000-000000000008', 10, '1 tsp', 'exact', 1, null, 'tsp', null, false, 4.92892159375, null, 'ml', 'vanilla extract', null, 'vanilla-extract');
insert into public.recipe_steps (version_id, position, instruction) values
  ('c0ffee01-0000-4000-8000-000000000008', 1, 'Heat the oven to 350°F (175°C) and butter the baking dish.'),
  ('c0ffee01-0000-4000-8000-000000000008', 2, 'In a large bowl, mix {i1}, {i2}, {i3}, and {i4}. Fold in {i5}.'),
  ('c0ffee01-0000-4000-8000-000000000008', 3, 'In a second bowl, whisk {i6}, {i7}, {i8}, {i9}, and {i10}.'),
  ('c0ffee01-0000-4000-8000-000000000008', 4, 'Pour the wet mixture over the oats and stir to combine. Spread it into the dish.'),
  ('c0ffee01-0000-4000-8000-000000000008', 5, 'Bake for 30 to 35 minutes, until the top is golden and the center is set. Cool for 10 minutes before cutting.');
insert into public.recipes (id, visibility, current_version_id) values ('c0ffee00-0000-4000-8000-000000000009', 'curated', null);
insert into public.recipe_versions (id, recipe_id, version_number, title, description, base_servings, prep_minutes, cook_minutes, tools_note, source_label, source_attribution, dietary_tags, is_prototype_content) values ('c0ffee01-0000-4000-8000-000000000009', 'c0ffee00-0000-4000-8000-000000000009', 1, 'Simple Three-Bean Chili', 'A hearty vegetarian chili built from canned beans and pantry spices.', 6, 15, 40, 'Large pot', 'Smart Pantry internal prototype content', 'Written by the Smart Pantry project for prototype use. Original text, not adapted from any third-party recipe. Pending founder review before public release.', array['vegetarian', 'vegan', 'dairy_free', 'egg_free', 'nut_free']::text[], true);
update public.recipes set current_version_id = 'c0ffee01-0000-4000-8000-000000000009' where id = 'c0ffee00-0000-4000-8000-000000000009';
insert into public.recipe_ingredients (version_id, position, amount_text, amount_kind, amount_low, amount_high, amount_unit, unit_word, amount_approximate, normalized_low, normalized_high, normalized_unit, name, preparation, ingredient_id) values
  ('c0ffee01-0000-4000-8000-000000000009', 1, '2 tbsp', 'exact', 2, null, 'tbsp', null, false, 29.5735295625, null, 'ml', 'vegetable oil', null, 'vegetable-oil'),
  ('c0ffee01-0000-4000-8000-000000000009', 2, '1', 'count', 1, null, null, null, false, 1, null, 'each', 'yellow onion', 'chopped', 'yellow-onion'),
  ('c0ffee01-0000-4000-8000-000000000009', 3, '1', 'count', 1, null, null, null, false, 1, null, 'each', 'bell pepper', 'chopped', 'bell-pepper'),
  ('c0ffee01-0000-4000-8000-000000000009', 4, '3', 'count', 3, null, null, null, false, 3, null, 'each', 'garlic cloves', 'minced', 'garlic'),
  ('c0ffee01-0000-4000-8000-000000000009', 5, '2 tbsp', 'exact', 2, null, 'tbsp', null, false, 29.5735295625, null, 'ml', 'chili powder', null, 'chili-powder'),
  ('c0ffee01-0000-4000-8000-000000000009', 6, '2 tsp', 'exact', 2, null, 'tsp', null, false, 9.8578431875, null, 'ml', 'ground cumin', null, 'ground-cumin'),
  ('c0ffee01-0000-4000-8000-000000000009', 7, '2 tbsp', 'exact', 2, null, 'tbsp', null, false, 29.5735295625, null, 'ml', 'tomato paste', null, 'tomato-paste'),
  ('c0ffee01-0000-4000-8000-000000000009', 8, '28 oz wt', 'exact', 28, null, 'oz', null, false, 793.7866475, null, 'g', 'canned diced tomatoes', null, 'canned-diced-tomatoes'),
  ('c0ffee01-0000-4000-8000-000000000009', 9, '2 cups', 'exact', 2, null, 'cup', null, false, 473.176473, null, 'ml', 'vegetable broth', null, 'vegetable-broth'),
  ('c0ffee01-0000-4000-8000-000000000009', 10, '1 1/2 cups', 'exact', 1.5, null, 'cup', null, false, 354.88235475, null, 'ml', 'cooked black beans', 'drained and rinsed', 'black-beans'),
  ('c0ffee01-0000-4000-8000-000000000009', 11, '1 1/2 cups', 'exact', 1.5, null, 'cup', null, false, 354.88235475, null, 'ml', 'cooked kidney beans', 'drained and rinsed', 'kidney-beans'),
  ('c0ffee01-0000-4000-8000-000000000009', 12, '1 1/2 cups', 'exact', 1.5, null, 'cup', null, false, 354.88235475, null, 'ml', 'cooked pinto beans', 'drained and rinsed', 'pinto-beans'),
  ('c0ffee01-0000-4000-8000-000000000009', 13, 'to taste', 'text', null, null, null, null, false, null, null, null, 'salt', null, 'salt');
insert into public.recipe_steps (version_id, position, instruction) values
  ('c0ffee01-0000-4000-8000-000000000009', 1, 'Heat {i1} in a large pot over medium heat. Cook {i2} and {i3} for 7 minutes, until soft.'),
  ('c0ffee01-0000-4000-8000-000000000009', 2, 'Stir in {i4}, {i5}, {i6}, and {i7}. Cook for 1 minute, stirring so nothing scorches.'),
  ('c0ffee01-0000-4000-8000-000000000009', 3, 'Add {i8} and {i9}, then {i10}, {i11}, and {i12}. Bring to a boil.'),
  ('c0ffee01-0000-4000-8000-000000000009', 4, 'Lower the heat and simmer, partly covered, for 30 minutes, stirring now and then. Add a splash of water if it gets too thick.'),
  ('c0ffee01-0000-4000-8000-000000000009', 5, 'Season with {i13}. Serve hot, and for a thicker chili, mash a few beans against the side of the pot.');
insert into public.recipes (id, visibility, current_version_id) values ('c0ffee00-0000-4000-8000-000000000010', 'curated', null);
insert into public.recipe_versions (id, recipe_id, version_number, title, description, base_servings, prep_minutes, cook_minutes, tools_note, source_label, source_attribution, dietary_tags, is_prototype_content) values ('c0ffee01-0000-4000-8000-000000000010', 'c0ffee00-0000-4000-8000-000000000010', 1, 'Cucumber Tomato Feta Salad', 'A crisp, no-cook salad with a simple oil-and-vinegar dressing.', 4, 15, 0, 'Large bowl, small jar or bowl for the dressing', 'Smart Pantry internal prototype content', 'Written by the Smart Pantry project for prototype use. Original text, not adapted from any third-party recipe. Pending founder review before public release.', array['vegetarian', 'gluten_free', 'nut_free', 'egg_free']::text[], true);
update public.recipes set current_version_id = 'c0ffee01-0000-4000-8000-000000000010' where id = 'c0ffee00-0000-4000-8000-000000000010';
insert into public.recipe_ingredients (version_id, position, amount_text, amount_kind, amount_low, amount_high, amount_unit, unit_word, amount_approximate, normalized_low, normalized_high, normalized_unit, name, preparation, ingredient_id) values
  ('c0ffee01-0000-4000-8000-000000000010', 1, '2', 'count', 2, null, null, null, false, 2, null, 'each', 'cucumbers', 'sliced', 'cucumber'),
  ('c0ffee01-0000-4000-8000-000000000010', 2, '3', 'count', 3, null, null, null, false, 3, null, 'each', 'tomatoes', 'cut into wedges', 'tomato'),
  ('c0ffee01-0000-4000-8000-000000000010', 3, '1/2', 'count', 0.5, null, null, null, false, 0.5, null, 'each', 'red onion', 'thinly sliced', 'red-onion'),
  ('c0ffee01-0000-4000-8000-000000000010', 4, '4 oz wt', 'exact', 4, null, 'oz', null, false, 113.3980925, null, 'g', 'feta cheese', 'crumbled', 'feta-cheese'),
  ('c0ffee01-0000-4000-8000-000000000010', 5, '1/2 cup', 'exact', 0.5, null, 'cup', null, false, 118.29411825, null, 'ml', 'olives', null, 'olives'),
  ('c0ffee01-0000-4000-8000-000000000010', 6, '3 tbsp', 'exact', 3, null, 'tbsp', null, false, 44.36029434375, null, 'ml', 'olive oil', null, 'olive-oil'),
  ('c0ffee01-0000-4000-8000-000000000010', 7, '2 tbsp', 'exact', 2, null, 'tbsp', null, false, 29.5735295625, null, 'ml', 'red wine vinegar', null, null),
  ('c0ffee01-0000-4000-8000-000000000010', 8, '1 tsp', 'exact', 1, null, 'tsp', null, false, 4.92892159375, null, 'ml', 'dried oregano', null, 'dried-oregano'),
  ('c0ffee01-0000-4000-8000-000000000010', 9, 'to taste', 'text', null, null, null, null, false, null, null, null, 'salt and black pepper', null, null);
insert into public.recipe_steps (version_id, position, instruction) values
  ('c0ffee01-0000-4000-8000-000000000010', 1, 'Put {i1}, {i2}, and {i3} in a large bowl.'),
  ('c0ffee01-0000-4000-8000-000000000010', 2, 'In a small bowl, whisk {i6}, {i7}, and {i8}. Season the dressing with {i9}.'),
  ('c0ffee01-0000-4000-8000-000000000010', 3, 'Pour the dressing over the vegetables and toss gently. Let it sit for 10 minutes so the flavors mingle.'),
  ('c0ffee01-0000-4000-8000-000000000010', 4, 'Top with {i4} and {i5}, and serve.');
insert into public.recipes (id, visibility, current_version_id) values ('c0ffee00-0000-4000-8000-000000000011', 'curated', null);
insert into public.recipe_versions (id, recipe_id, version_number, title, description, base_servings, prep_minutes, cook_minutes, tools_note, source_label, source_attribution, dietary_tags, is_prototype_content) values ('c0ffee01-0000-4000-8000-000000000011', 'c0ffee00-0000-4000-8000-000000000011', 1, 'Soft Scrambled Eggs on Toast', 'Creamy, slow-cooked eggs piled on buttered toast.', 2, 5, 8, 'Nonstick skillet, spatula, toaster', 'Smart Pantry internal prototype content', 'Written by the Smart Pantry project for prototype use. Original text, not adapted from any third-party recipe. Pending founder review before public release.', array['vegetarian', 'nut_free']::text[], true);
update public.recipes set current_version_id = 'c0ffee01-0000-4000-8000-000000000011' where id = 'c0ffee00-0000-4000-8000-000000000011';
insert into public.recipe_ingredients (version_id, position, amount_text, amount_kind, amount_low, amount_high, amount_unit, unit_word, amount_approximate, normalized_low, normalized_high, normalized_unit, name, preparation, ingredient_id) values
  ('c0ffee01-0000-4000-8000-000000000011', 1, '4', 'count', 4, null, null, null, false, 4, null, 'each', 'eggs', null, 'eggs'),
  ('c0ffee01-0000-4000-8000-000000000011', 2, '2 tbsp', 'exact', 2, null, 'tbsp', null, false, 29.5735295625, null, 'ml', 'milk', null, 'milk'),
  ('c0ffee01-0000-4000-8000-000000000011', 3, '1/4 tsp', 'exact', 0.25, null, 'tsp', null, false, 1.2322303984375, null, 'ml', 'salt', null, 'salt'),
  ('c0ffee01-0000-4000-8000-000000000011', 4, '1 tbsp', 'exact', 1, null, 'tbsp', null, false, 14.78676478125, null, 'ml', 'butter', null, 'butter'),
  ('c0ffee01-0000-4000-8000-000000000011', 5, '2', 'count', 2, null, null, null, false, 2, null, 'each', 'slices of bread', null, 'bread'),
  ('c0ffee01-0000-4000-8000-000000000011', 6, 'to taste', 'text', null, null, null, null, false, null, null, null, 'black pepper', null, 'black-pepper');
insert into public.recipe_steps (version_id, position, instruction) values
  ('c0ffee01-0000-4000-8000-000000000011', 1, 'Whisk {i1}, {i2}, and {i3} in a bowl until no streaks of white remain.'),
  ('c0ffee01-0000-4000-8000-000000000011', 2, 'Toast {i5} so it is ready when the eggs are done.'),
  ('c0ffee01-0000-4000-8000-000000000011', 3, 'Melt {i4} in a nonstick skillet over low heat. Pour in the eggs.'),
  ('c0ffee01-0000-4000-8000-000000000011', 4, 'Stir slowly with a spatula, pulling the eggs from the edges to the middle, for 4 to 6 minutes. Take the pan off the heat while the eggs still look slightly glossy, since they keep cooking, and make sure they are cooked through before serving.'),
  ('c0ffee01-0000-4000-8000-000000000011', 5, 'Spoon the eggs onto the toast and finish with {i6}.');
insert into public.recipes (id, visibility, current_version_id) values ('c0ffee00-0000-4000-8000-000000000012', 'curated', null);
insert into public.recipe_versions (id, recipe_id, version_number, title, description, base_servings, prep_minutes, cook_minutes, tools_note, source_label, source_attribution, dietary_tags, is_prototype_content) values ('c0ffee01-0000-4000-8000-000000000012', 'c0ffee00-0000-4000-8000-000000000012', 1, 'Peanut Butter Banana Oat Cookies', 'Soft, lightly sweet cookies from a few pantry ingredients and ripe bananas.', 12, 10, 15, 'Baking sheet, parchment paper, mixing bowl', 'Smart Pantry internal prototype content', 'Written by the Smart Pantry project for prototype use. Original text, not adapted from any third-party recipe. Pending founder review before public release.', array['vegetarian', 'dairy_free', 'egg_free']::text[], true);
update public.recipes set current_version_id = 'c0ffee01-0000-4000-8000-000000000012' where id = 'c0ffee00-0000-4000-8000-000000000012';
insert into public.recipe_ingredients (version_id, position, amount_text, amount_kind, amount_low, amount_high, amount_unit, unit_word, amount_approximate, normalized_low, normalized_high, normalized_unit, name, preparation, ingredient_id) values
  ('c0ffee01-0000-4000-8000-000000000012', 1, '2 ripe', 'count', 2, null, null, 'ripe', false, 2, null, 'each', 'bananas', 'mashed', 'banana'),
  ('c0ffee01-0000-4000-8000-000000000012', 2, '1/2 cup', 'exact', 0.5, null, 'cup', null, false, 118.29411825, null, 'ml', 'peanut butter', null, 'peanut-butter'),
  ('c0ffee01-0000-4000-8000-000000000012', 3, '2 tbsp', 'exact', 2, null, 'tbsp', null, false, 29.5735295625, null, 'ml', 'honey', null, 'honey'),
  ('c0ffee01-0000-4000-8000-000000000012', 4, '1 tsp', 'exact', 1, null, 'tsp', null, false, 4.92892159375, null, 'ml', 'vanilla extract', null, 'vanilla-extract'),
  ('c0ffee01-0000-4000-8000-000000000012', 5, '1 1/2 cups', 'exact', 1.5, null, 'cup', null, false, 354.88235475, null, 'ml', 'rolled oats', null, 'rolled-oats'),
  ('c0ffee01-0000-4000-8000-000000000012', 6, '1/2 tsp', 'exact', 0.5, null, 'tsp', null, false, 2.464460796875, null, 'ml', 'ground cinnamon', null, 'ground-cinnamon'),
  ('c0ffee01-0000-4000-8000-000000000012', 7, '1/3 cup', 'exact', 0.3333333333333333333333333333333333333333, null, 'cup', null, false, 78.86274549999999999999999999999999999999, null, 'ml', 'chocolate chips', 'optional', 'chocolate-chips');
insert into public.recipe_steps (version_id, position, instruction) values
  ('c0ffee01-0000-4000-8000-000000000012', 1, 'Heat the oven to 350°F (175°C) and line a baking sheet with parchment paper.'),
  ('c0ffee01-0000-4000-8000-000000000012', 2, 'In a large bowl, stir {i1}, {i2}, {i3}, and {i4} until smooth.'),
  ('c0ffee01-0000-4000-8000-000000000012', 3, 'Stir in {i5} and {i6}, then fold in {i7} if using.'),
  ('c0ffee01-0000-4000-8000-000000000012', 4, 'Drop heaping spoonfuls onto the baking sheet, about 2 inches apart, and press each one down gently.'),
  ('c0ffee01-0000-4000-8000-000000000012', 5, 'Bake for 12 to 15 minutes, until the edges are golden. Cool on the pan for 5 minutes before moving them to a rack.');
commit;
