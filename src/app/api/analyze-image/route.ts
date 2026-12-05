import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedUser, isAuthConfigurationError } from '@/lib/session';
import { getIngredientImage } from '@/lib/produce-styles';
import { sanitizeAndFilterFoodItems } from '@/lib/food-guardrails';
import {
  buildFridgeVisionPrompt,
  FRIDGE_VISION_RESPONSE_SCHEMA,
  parseFridgeVisionResponse,
} from '@/lib/gemini-vision';

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  try {
    const user = await getAuthenticatedUser(req);
    if (!user) {
      return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
    }

    const rawText = await req.text();
    let jsonBody;
    try {
      jsonBody = JSON.parse(rawText);
    } catch {
      return NextResponse.json({ error: 'Failed to parse JSON body natively' }, { status: 400 });
    }

    const rawImages = jsonBody.images;
    if (!Array.isArray(rawImages) || rawImages.length === 0) {
      return NextResponse.json({ error: 'No images provided' }, { status: 400 });
    }

    const base64Images = rawImages
      .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
      .slice(0, 12);

    if (base64Images.length === 0) {
      return NextResponse.json({ error: 'No valid images provided' }, { status: 400 });
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json({ error: 'GEMINI_API_KEY is missing' }, { status: 503 });
    }

    const imageParts = base64Images
      .map((dataUrl) => {
        const commaIndex = dataUrl.indexOf(',');
        const header = commaIndex >= 0 ? dataUrl.slice(0, commaIndex) : '';
        const base64Data = (commaIndex >= 0 ? dataUrl.slice(commaIndex + 1) : dataUrl).trim();

        if (!base64Data || !/^[A-Za-z0-9+/=\s]+$/.test(base64Data)) {
          return null;
        }

        let mimeType = 'image/jpeg';
        if (header.includes('image/png')) mimeType = 'image/png';
        else if (header.includes('image/webp')) mimeType = 'image/webp';
        else if (header.includes('image/heic')) mimeType = 'image/heic';

        return {
          inlineData: {
            data: base64Data.replace(/\s+/g, ''),
            mimeType: mimeType,
          },
        };
      })
      .filter((part): part is { inlineData: { data: string; mimeType: string } } => part !== null);

    if (imageParts.length === 0) {
      return NextResponse.json({ error: 'Invalid base64 image payload' }, { status: 400 });
    }

    const { GoogleGenAI } = await import('@google/genai');
    const { default: db, initDb } = await import('@/lib/db');

    await initDb();

    const ai = new GoogleGenAI({ apiKey });
    const MODEL_CANDIDATES = Array.from(
      new Set([process.env.GEMINI_MODEL, 'gemini-2.5-flash', 'gemini-2.5-flash-lite'].filter(Boolean) as string[])
    );

    const prompt = buildFridgeVisionPrompt(new Date().toISOString().split('T')[0]);

    // Helper to request content with exponential backoff retries for transient 503/429 errors across fallback models
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const generateContentWithFallback = async (contentParts: any[]): Promise<any> => {
      let lastError: unknown;
      for (const modelName of MODEL_CANDIDATES) {
        let retryDelay = 1200;
        const retries = 2;
        for (let i = 0; i < retries; i++) {
          try {
            return await ai.models.generateContent({
              model: modelName,
              contents: contentParts,
              config: {
                responseMimeType: 'application/json',
                responseSchema: FRIDGE_VISION_RESPONSE_SCHEMA,
              },
            });
          } catch (err: unknown) {
            lastError = err;
            const errorObj = err as { status?: number; message?: string };
            const msg = errorObj?.message || '';
            const isRetryable =
              errorObj?.status === 429 ||
              errorObj?.status === 503 ||
              msg.includes('503') ||
              msg.includes('429') ||
              msg.includes('high demand') ||
              msg.includes('overloaded');
            if (isRetryable && i < retries - 1) {
              console.warn(`Gemini API (${modelName}) 503/429 encountered, retrying in ${retryDelay}ms... (Attempt ${i + 1} of ${retries})`);
              await new Promise((resolve) => setTimeout(resolve, retryDelay));
              retryDelay *= 2;
              continue;
            }
            console.warn(`Gemini model ${modelName} unavailable or failed, falling back to next candidate if available:`, msg);
            break;
          }
        }
      }
      throw lastError || new Error('All Gemini model candidates failed');
    };

    const result = await generateContentWithFallback([
      prompt,
      ...imageParts
    ]);

    const responseText = result.text || '';
    let rawItems: unknown[] = [];
    let rawSuggestions: unknown[] = [];
    let wasRejected = false;

    try {
      const parsedVision = parseFridgeVisionResponse(responseText);
      wasRejected = parsedVision.wasRejected;
      rawItems = parsedVision.rawItems;
      rawSuggestions = parsedVision.rawSuggestions;
    } catch {
      console.error('Failed to parse Gemini response:', responseText);
      return NextResponse.json({ error: 'Failed to parse inventory data from AI' }, { status: 400 });
    }

    if (wasRejected) {
      return NextResponse.json(
        {
          success: false,
          error: 'no_food_detected',
          message: 'No edible food items or groceries detected. Cookware, utensils, and non-food photos are not accepted. Please take a clear photo of the food inside your fridge.',
        },
        { status: 422 }
      );
    }

    // Programmatic defensive filtering against utensils, cookware, and non-food items
    const filteredItems = sanitizeAndFilterFoodItems(rawItems);
    const filteredSuggestions = sanitizeAndFilterFoodItems(rawSuggestions);

    if (filteredItems.length === 0 && filteredSuggestions.length === 0) {
      return NextResponse.json(
        {
          success: false,
          error: 'no_food_detected',
          message: 'No edible food items or groceries detected. Cookware, utensils, and non-food photos are not accepted. Please take a clear photo of the food inside your fridge.',
        },
        { status: 422 }
      );
    }

    // Insert confirmed items into Postgres database with multi-tenant userId isolation
    let insertedCount = 0;
    const insertedItems: Record<string, unknown>[] = [];

    for (const item of filteredItems) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const anyDb = db as any;
      const [inserted] = await anyDb`
        INSERT INTO inventory (name, "sourashtraName", quantity, category, "expirationDate", "imageUrl", "userId")
        VALUES (
          ${item.name || 'Unknown Item'}, 
          ${item.sourashtraName || null},
          ${item.quantity || 1}, 
          ${item.category || 'Other'}, 
          ${item.expirationDate || null}, 
          ${getIngredientImage(item.name || '') || null},
          ${user.id}
        )
        RETURNING *
      `;
      insertedCount++;
      if (inserted) {
        insertedItems.push({
          ...inserted,
          needsReview: Boolean(item.needsReview),
          confidence: item.confidence || 'high',
          alternatives: Array.isArray(item.alternatives) ? item.alternatives : []
        });
      }
    }

    return NextResponse.json({ 
      success: true, 
      message: `Successfully analyzed and added ${insertedCount} items to inventory.`,
      items: insertedItems.length > 0 ? insertedItems : filteredItems,
      suggestions: filteredSuggestions
    });

  } catch (error) {
    console.error('Error analyzing image:', error);
    if (isAuthConfigurationError(error)) {
      return NextResponse.json({ error: (error as Error).message }, { status: 503 });
    }
    return NextResponse.json(
      { 
        error: 'Image analysis failed.'
      },
      { status: 500 }
    );
  }
}
