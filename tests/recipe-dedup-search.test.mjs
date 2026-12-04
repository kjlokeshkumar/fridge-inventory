import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MADURAI_SOURASHTRA_RECIPES,
  deduplicateSourashtraRecipes,
  getCanonicalRecipeKey
} from '../src/lib/sourashtra-recipes.ts';
import { getRecipeImageUrl } from '../src/lib/recipe-images.ts';
import { formatDishTitle } from '../src/lib/translations.ts';

test('getCanonicalRecipeKey normalizes dish names cleanly', () => {
  assert.equal(getCanonicalRecipeKey({ name: 'Vangi Budith (Marriage Brinjal Chutney)' }), 'vangi budith');
  assert.equal(getCanonicalRecipeKey({ name: 'Losan Kolkar (Poondu Kulambu)' }), 'losan kolkar');
  assert.equal(getCanonicalRecipeKey({ name: 'Kachchana ambat (sourashtra)' }), 'kachchana ambat');
  assert.equal(getCanonicalRecipeKey({ name: 'Kovil Puliyodharai (Ambat Bhaath)' }), 'kovil puliyodharai');
});

test('deduplicateSourashtraRecipes collapses duplicate kitchen videos into additionalVideos', () => {
  const deduped = deduplicateSourashtraRecipes(MADURAI_SOURASHTRA_RECIPES);

  assert.ok(deduped.length < MADURAI_SOURASHTRA_RECIPES.length);
  assert.ok(deduped.length >= 170, `Expected at least 170 dishes, got ${deduped.length}`);

  // Verify Vangi Budith exists exactly once
  const vangiMatches = deduped.filter((r) => getCanonicalRecipeKey(r) === 'vangi budith');
  assert.equal(vangiMatches.length, 1, 'Vangi Budith must appear exactly once in the catalog');
  assert.ok(vangiMatches[0].additionalVideos && vangiMatches[0].additionalVideos.length > 0, 'Vangi Budith should carry additional kitchen videos');

  // Verify Losan Kolkar exists exactly once
  const losanMatches = deduped.filter((r) => getCanonicalRecipeKey(r) === 'losan kolkar');
  assert.equal(losanMatches.length, 1, 'Losan Kolkar must appear exactly once in the catalog');
  assert.ok(losanMatches[0].additionalVideos && losanMatches[0].additionalVideos.length > 0, 'Losan Kolkar should carry additional kitchen videos');

  // Verify no two recipes share the same canonical key, image URL, or formatted English title
  const seenKeys = new Set();
  const seenImages = new Set();
  const seenTitles = new Set();
  for (const r of deduped) {
    const key = getCanonicalRecipeKey(r);
    assert.equal(seenKeys.has(key), false, `Duplicate dish key found: "${r.name}" (${key})`);
    seenKeys.add(key);

    const imgUrl = getRecipeImageUrl(r);
    assert.equal(seenImages.has(imgUrl), false, `Duplicate image URL found: "${imgUrl}" on "${r.name}" (${r.id})`);
    seenImages.add(imgUrl);

    const enTitle = formatDishTitle(r.name, 'English');
    assert.equal(seenTitles.has(enTitle), false, `Duplicate English display title found: "${enTitle}" (${r.id})`);
    seenTitles.add(enTitle);

    const taTitle = formatDishTitle(r.name, 'Tamil');
    assert.equal(/[A-Za-z]/.test(taTitle), false, `Latin text leaked into Tamil mode for "${r.name}": "${taTitle}"`);
  }
});
