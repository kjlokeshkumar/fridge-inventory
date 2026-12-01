import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MADURAI_SOURASHTRA_RECIPES,
  deduplicateSourashtraRecipes,
  getCanonicalRecipeKey
} from '../src/lib/sourashtra-recipes.ts';

test('getCanonicalRecipeKey normalizes dish names cleanly', () => {
  assert.equal(getCanonicalRecipeKey({ name: 'Vangi Budith (Marriage Brinjal Chutney)' }), 'vangi budith');
  assert.equal(getCanonicalRecipeKey({ name: 'Losan Kolkar (Poondu Kulambu)' }), 'losan kolkar');
  assert.equal(getCanonicalRecipeKey({ name: 'Kachchana ambat (sourashtra)' }), 'kachchana ambat');
  assert.equal(getCanonicalRecipeKey({ name: 'Kovil Puliyodharai (Ambat Bhaath)' }), 'kovil puliyodharai');
});

test('deduplicateSourashtraRecipes collapses duplicate kitchen videos into additionalVideos', () => {
  const deduped = deduplicateSourashtraRecipes(MADURAI_SOURASHTRA_RECIPES);

  // Raw count has ~329 items, deduplicated is ~225+ unique authentic dishes
  assert.ok(deduped.length < MADURAI_SOURASHTRA_RECIPES.length);
  assert.ok(deduped.length >= 200, `Expected at least 200 dishes, got ${deduped.length}`);

  // Verify Vangi Budith exists exactly once
  const vangiMatches = deduped.filter((r) => getCanonicalRecipeKey(r) === 'vangi budith');
  assert.equal(vangiMatches.length, 1, 'Vangi Budith must appear exactly once in the catalog');
  assert.ok(vangiMatches[0].additionalVideos && vangiMatches[0].additionalVideos.length > 0, 'Vangi Budith should carry additional kitchen videos');

  // Verify Losan Kolkar exists exactly once
  const losanMatches = deduped.filter((r) => getCanonicalRecipeKey(r) === 'losan kolkar');
  assert.equal(losanMatches.length, 1, 'Losan Kolkar must appear exactly once in the catalog');
  assert.ok(losanMatches[0].additionalVideos && losanMatches[0].additionalVideos.length > 0, 'Losan Kolkar should carry additional kitchen videos');

  // Verify no two recipes in the deduplicated catalog share the same canonical key
  const seen = new Set();
  for (const r of deduped) {
    const key = getCanonicalRecipeKey(r);
    assert.equal(seen.has(key), false, `Duplicate dish found in catalog: "${r.name}" (${key})`);
    seen.add(key);
  }
});
