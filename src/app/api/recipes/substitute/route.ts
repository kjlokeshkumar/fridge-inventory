import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedUser, isAuthConfigurationError } from '@/lib/session';
import { INGREDIENT_SUBSTITUTION_RESPONSE_SCHEMA } from '@/lib/gemini-vision';

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  try {
    const user = await getAuthenticatedUser(req);
    if (!user) {
      return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
    }

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
    }

    const recipeTitle = typeof body.recipeTitle === 'string' ? body.recipeTitle.trim() : '';
    const missingIngredients = Array.isArray(body.missingIngredients)
      ? body.missingIngredients
          .filter((item: unknown): item is string => typeof item === 'string' && item.trim().length > 0)
          .map((item: string) => item.trim())
          .slice(0, 12)
      : [];
    const inventoryItems = Array.isArray(body.inventoryItems)
      ? body.inventoryItems
          .filter((item: unknown): item is string => typeof item === 'string' && item.trim().length > 0)
          .map((item: string) => item.trim())
          .slice(0, 60)
      : [];
    const language = body.language === 'Tamil' ? 'Tamil' : 'English';

    if (!recipeTitle || missingIngredients.length === 0) {
      return NextResponse.json(
        { error: 'recipeTitle and at least one missingIngredient are required.' },
        { status: 400 }
      );
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json({ error: 'GEMINI_API_KEY is missing' }, { status: 503 });
    }

    const { GoogleGenAI } = await import('@google/genai');
    const ai = new GoogleGenAI({ apiKey });
    const MODEL_CANDIDATES = Array.from(
      new Set([process.env.GEMINI_MODEL, 'gemini-2.5-flash', 'gemini-2.5-flash-lite'].filter(Boolean) as string[])
    );

    const prompt = `
      You are an expert Sourashtra and South Indian culinary chef.
      The user wants to cook "${recipeTitle}" and is missing these ingredients:
      ${missingIngredients.map((i: string) => `- ${i}`).join('\n')}

      Available items currently in their fridge/pantry:
      ${inventoryItems.length > 0 ? inventoryItems.join(', ') : '(None provided)'}

      For each missing ingredient, suggest the single best authentic South Indian / Sourashtra substitute.
      - Strongly prefer a substitute from their available fridge/pantry items when a good culinary match exists, and set "fromInventory": true.
      - Otherwise set "fromInventory": false and suggest a common household alternative.
      - Provide "ratio" (e.g. "1:1" or "1 tbsp per 1 tsp"), "sourashtraName" (if applicable), and a concise "flavorNote" in ${language}.
    `;

    let lastError: unknown;
    for (const modelName of MODEL_CANDIDATES) {
      try {
        const result = await ai.models.generateContent({
          model: modelName,
          contents: [prompt],
          config: {
            responseMimeType: 'application/json',
            responseSchema: INGREDIENT_SUBSTITUTION_RESPONSE_SCHEMA,
          },
        });
        const parsed = JSON.parse(result.text || '{}');
        return NextResponse.json({
          success: true,
          recipeTitle,
          substitutions: Array.isArray(parsed.substitutions) ? parsed.substitutions : [],
        });
      } catch (err) {
        lastError = err;
      }
    }

    throw lastError || new Error('Failed to generate substitutions');
  } catch (error) {
    if (isAuthConfigurationError(error)) {
      return NextResponse.json({ error: 'Server authentication is not configured.' }, { status: 500 });
    }
    console.error('Recipe substitute error:', error);
    return NextResponse.json({ error: 'Failed to generate ingredient substitutions' }, { status: 500 });
  }
}
