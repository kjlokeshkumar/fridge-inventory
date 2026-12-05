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

  assert.ok(deduped.length >= 40, `Expected at least 40 curated dishes, got ${deduped.length}`);

  // Verify deduplicateSourashtraRecipes collapses duplicate dish names cleanly
  const sampleCollapsed = deduplicateSourashtraRecipes([
    ...MADURAI_SOURASHTRA_RECIPES.slice(0, 3),
    {
      ...MADURAI_SOURASHTRA_RECIPES[0],
      id: 'sample-dup-1',
      sourceAttribution: 'Alt Kitchen',
      youtubeUrl: 'https://www.youtube.com/watch?v=sample12345',
    },
  ]);
  assert.equal(sampleCollapsed.length, 3, 'Duplicate canonical dish must collapse into additionalVideos');
  const firstCollapsed = sampleCollapsed.find(
    (r) => getCanonicalRecipeKey(r) === getCanonicalRecipeKey(MADURAI_SOURASHTRA_RECIPES[0])
  );
  assert.ok(firstCollapsed?.additionalVideos && firstCollapsed.additionalVideos.length > 0);

  // Verify Vangi Budith exists exactly once
  const vangiMatches = deduped.filter((r) => getCanonicalRecipeKey(r) === 'vangi budith');
  assert.equal(vangiMatches.length, 1, 'Vangi Budith must appear exactly once in the catalog');

  // Verify Losan Kolkar exists exactly once
  const losanMatches = deduped.filter((r) => getCanonicalRecipeKey(r) === 'losan kolkar');
  assert.equal(losanMatches.length, 1, 'Losan Kolkar must appear exactly once in the catalog');

  // Verify no two recipes share the same canonical key or formatted English title, and 100% use local images
  const seenKeys = new Set();
  const seenTitles = new Set();
  for (const r of deduped) {
    const key = getCanonicalRecipeKey(r);
    assert.equal(seenKeys.has(key), false, `Duplicate dish key found: "${r.name}" (${key})`);
    seenKeys.add(key);

    const imgUrl = getRecipeImageUrl(r);
    assert.ok(imgUrl.startsWith('/images/recipes/'), `Recipe "${r.name}" (${r.id}) must use a local image, got "${imgUrl}"`);

    const enTitle = formatDishTitle(r.name, 'English');
    assert.equal(seenTitles.has(enTitle), false, `Duplicate English display title found: "${enTitle}" (${r.id})`);
    seenTitles.add(enTitle);

    const taTitle = formatDishTitle(r.name, 'Tamil');
    assert.equal(/[A-Za-z]/.test(taTitle), false, `Latin text leaked into Tamil mode for "${r.name}": "${taTitle}"`);
  }
});
