import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildWeeklyPlan,
  calculateWeeklyShopping,
  doesInventorySatisfyRecipeIngredient,
} from '../mobile/lib/weeklyShoppingCore.ts';

test('calculateWeeklyShopping subtracts Fridge & Pantry inventory from 7-day meal plan items', () => {
  const catalog = [
    {
      id: 'thakkali-ounty',
      title: 'Thakkali Ounty — Tangy Tomato Gravy',
      category: 'Ounty & Gravy',
      fridgeIngredientsUsed: ['Tomato (Takkali) - 200g'],
      missingIngredients: ['Onion (Kando) - 150g', 'Fresh Coriander Leaves (Kothmir) - 20g'],
      pantryAdditives: ['Mustard Seeds', 'Toor Dal', 'Turmeric Powder'],
    },
    {
      id: 'vangi-budith',
      title: 'Vangi Budith — Roasted Brinjal Chutney',
      category: 'Chutney & Budith',
      fridgeIngredientsUsed: ['Brinjal (Vangi) - 250g'],
      missingIngredients: ['Green Chillies (Mirsang) - 20g'],
      pantryAdditives: ['Tamarind', 'Cooking Oil'],
    },
  ];

  const plan = buildWeeklyPlan(catalog, 'veg', 0);
  assert.equal(plan.length, 7);

  // User has Tomato and Mustard Seeds in inventory, but NOT Onion, Brinjal, Coriander, Green Chillies, Toor Dal, etc.
  const diff = calculateWeeklyShopping(plan, ['Tomato', 'Mustard Seeds']);

  const fridgeNames = diff.fridgeToBuy.map((i) => i.item);
  const pantryNames = diff.pantryToBuy.map((i) => i.item);

  // Tomato is satisfied by inventory, so it must NOT appear in To Buy
  assert.equal(
    fridgeNames.some((n) => n.toLowerCase().includes('tomato')),
    false
  );
  // Missing fridge items must appear in To Buy -> Fridge
  assert.ok(fridgeNames.some((n) => n.toLowerCase().includes('onion')));
  assert.ok(fridgeNames.some((n) => n.toLowerCase().includes('brinjal')));

  // Mustard Seeds is satisfied by inventory, so it must NOT appear in To Buy -> Pantry
  assert.equal(pantryNames.includes('Mustard Seeds'), false);
  // Missing pantry items must appear in To Buy -> Pantry with bulk quantities
  assert.ok(pantryNames.includes('Toor Dal'));
  assert.ok(pantryNames.includes('Turmeric Powder'));
});

test('doesInventorySatisfyRecipeIngredient does not false-match stop words like "fresh"', () => {
  assert.equal(
    doesInventorySatisfyRecipeIngredient('Fresh Lemon (Limbu) - 2 medium', ['Fresh Coriander']),
    false
  );
  assert.equal(
    doesInventorySatisfyRecipeIngredient('Fresh Coriander Leaves (Kothmir) - 20g', ['Fresh Coriander']),
    true
  );
});
