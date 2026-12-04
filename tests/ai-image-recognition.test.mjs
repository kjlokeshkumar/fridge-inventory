import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { isCulinaryFoodItem, sanitizeAndFilterFoodItems } from '../src/lib/food-guardrails.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

function loadGeminiKey() {
  if (process.env.GEMINI_API_KEY) return process.env.GEMINI_API_KEY.trim();
  const envPath = path.join(projectRoot, '.env.local');
  if (fs.existsSync(envPath)) {
    const raw = fs.readFileSync(envPath, 'utf8');
    const match = raw.match(/GEMINI_API_KEY=([^\r\n]+)/);
    if (match) {
      return match[1].trim().replace(/^['"]|['"]$/g, '');
    }
  }
  return '';
}

const PROHIBITED_WEIRD_OR_UTENSIL_WORDS = [
  'bowl',
  'steel bowl',
  'vessel',
  'plate',
  'pot',
  'pan',
  'cooker',
  'tupperware',
  'container',
  'plastic',
  'spoon',
  'ladle',
  'fork',
  'knife',
  'shelf',
  'table',
  'cloth',
  'banana leaf',
  'undefined',
  'null',
  'unknown',
];

/**
 * Pulls a real multi-item food photograph from Wikimedia Commons (with automatic local fallback
 * if offline in CI) and passes it through our exact Gemini Vision prompt + food-guardrails pipeline
 * to verify accurate culinary recognition and zero weird/utensil labels.
 */
async function fetchTestFoodImagePart() {
  const remoteFoodImageUrl =
    'https://upload.wikimedia.org/wikipedia/commons/thumb/6/6d/Good_Food_Display_-_NCI_Visuals_Online.jpg/640px-Good_Food_Display_-_NCI_Visuals_Online.jpg';
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    const res = await fetch(remoteFoodImageUrl, {
      signal: controller.signal,
      headers: { 'User-Agent': 'SourashtraChefTestSuite/1.0' },
    });
    clearTimeout(timer);
    if (res.ok) {
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length > 5000) {
        return {
          source: 'internet (Wikimedia NCI Food Display)',
          inlineData: {
            data: buf.toString('base64'),
            mimeType: 'image/jpeg',
          },
        };
      }
    }
  } catch {
    // Fall back to verified local culinary food photograph if offline/rate-limited
  }

  const fallbackPath = path.join(projectRoot, 'public', 'images', 'recipes', 'sengu_vangi_batata_sambar.jpg');
  const buf = fs.readFileSync(fallbackPath);
  return {
    source: 'local culinary photograph (sengu_vangi_batata_sambar.jpg)',
    inlineData: {
      data: buf.toString('base64'),
      mimeType: 'image/jpeg',
    },
  };
}

test('AI Fridge & Dish Photo Analyzer - recognizes real food accurately with zero utensil/weird names', async (t) => {
  const apiKey = loadGeminiKey();
  if (!apiKey) {
    t.skip('GEMINI_API_KEY not present in environment; skipping live Gemini Vision call');
    return;
  }

  const imageAsset = await fetchTestFoodImagePart();
  const genAI = new GoogleGenerativeAI(apiKey);
  const model = genAI.getGenerativeModel({ model: process.env.GEMINI_MODEL || 'gemini-2.5-flash' });

  const prompt = `
    You are an expert domestic AI culinary and fridge inventory manager.
    1. NEVER classify kitchenware, utensils, bowls, plates, pots, ladles, banana leaves, or containers as food!
    2. Identify all clearly visible edible produce, dairy, proteins, grains, or prepared culinary dishes.
    3. Return clean culinary English names ("name"), authentic Sourashtra transliteration ("sourashtraName"), "quantity" (number), and "category" ("Produce", "Dairy", "Meat", "Pantry", or "Other").
    Respond STRICTLY with valid JSON:
    {
      "rejected": false,
      "items": [{ "name": "Tomato", "sourashtraName": "Takkali", "quantity": 1, "category": "Produce" }],
      "suggestions": []
    }
  `;

  const result = await model.generateContent([prompt, { inlineData: imageAsset.inlineData }]);
  const rawText = result.response.text();
  const cleanJson = rawText.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
  const parsed = JSON.parse(cleanJson);

  assert.equal(parsed.rejected, false, `Real food photo from ${imageAsset.source} must NOT be rejected`);
  const combinedRaw = [...(parsed.items || []), ...(parsed.suggestions || [])];
  assert.ok(combinedRaw.length >= 1, `Expected AI to recognize food items from ${imageAsset.source}`);

  const sanitized = sanitizeAndFilterFoodItems(combinedRaw);
  assert.ok(sanitized.length >= 1, 'Expected at least 1 valid culinary item after food-guardrails sanitization');

  for (const item of sanitized) {
    assert.ok(item.name && item.name.trim().length >= 2, `Item name must be non-empty, got: ${JSON.stringify(item)}`);
    assert.equal(
      isCulinaryFoodItem(item),
      true,
      `Every recognized item ("${item.name}") must pass strict culinary food guardrails`
    );

    const lower = item.name.toLowerCase();
    for (const bad of PROHIBITED_WEIRD_OR_UTENSIL_WORDS) {
      const regex = new RegExp(`\\b${bad.replace(/\s+/g, '\\s+')}\\b`, 'i');
      assert.equal(
        regex.test(lower),
        false,
        `AI output "${item.name}" must never contain utensil or weird placeholder "${bad}"`
      );
    }
  }
});
