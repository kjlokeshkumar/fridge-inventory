import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedUser, isAuthConfigurationError } from '@/lib/session';
import { getIngredientImage } from '@/lib/produce-styles';
import { sanitizeAndFilterFoodItems } from '@/lib/food-guardrails';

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

    const { GoogleGenerativeAI } = await import('@google/generative-ai');
    const { default: db, initDb } = await import('@/lib/db');

    await initDb();

    const genAI = new GoogleGenerativeAI(apiKey);
    const MODEL_CANDIDATES = Array.from(
      new Set([process.env.GEMINI_MODEL, 'gemini-2.5-flash', 'gemini-2.0-flash'].filter(Boolean) as string[])
    );

    const prompt = `
    You are an expert domestic AI culinary and fridge inventory manager.
    
    CRITICAL POLICY RULES:
    1. STRICT SAFETY & NON-FOOD REJECTION:
       Analyze the following images. If an image contains inappropriate, offensive, abusive, NSFW, or non-food subjects (e.g. selfies, human faces, pets, animals, clothes, shoes, electronics, furniture, room interiors, garbage), REJECT IT IMMEDIATELY.
       Set "rejected": true and return empty arrays for "items" and "suggestions".
    
    2. STRICT PROHIBITION ON UTENSILS & COOKWARE:
       NEVER classify kitchenware, utensils, or containers as food!
       Under NO circumstances should you output: "Bowl", "Steel Bowl", "Plate", "Vessel", "Pot", "Pan", "Cooker", "Tupperware", "Box", "Container", "Plastic Box", "Cup", "Mug", "Glass", "Bottle", "Spoon", "Fork", "Knife", "Ladle", "Spatula", "Tray", "Shelf", "Rack", "Lid", "Cover", "Foil", or "Packaging".

    3. FOOD STORED IN VESSELS OR CONTAINERS:
       If a container or vessel visibly holds food (e.g. white batter in a vessel, cooked rice in a box, curd in a bowl, sambar in a pot), detect ONLY the edible food contents inside! NEVER report the container/vessel itself.
       If an opaque container is closed or empty, IGNORE IT COMPLETELY.

    4. IDENTIFY CONFIRMED FOOD ITEMS ("items"):
       For all clearly identifiable edible produce, dairy, meats, packaged groceries, drinks, or grocery receipt items:
       - "name": Clean culinary English name (e.g. "Tomato", "Milk", "Curd", "Brinjal", "Egg")
       - "sourashtraName": Authentic Sourashtra Latin transliteration (e.g. Tomato -> "Takkali", Milk -> "Taani", Rice -> "Saadu", Brinjal -> "Vangi")
       - "quantity": Estimated count or pack quantity (number, default 1)
       - "category": One of "Produce", "Dairy", "Meat", "Pantry", "Other"
       - "expirationDate": Estimated YYYY-MM-DD from today (${new Date().toISOString().split('T')[0]})

    5. SMART SUGGESTIONS FOR UNLABELED / HOMEMADE PREPS ("suggestions"):
       In Indian/Sourashtra fridges, people frequently keep homemade preparations in plain steel vessels or plastic dabbas with no label:
       - White batter in a vessel or container -> Suggest "Idli / Dosa Batter" (category: "Pantry", hint: "White batter in vessel", sourashtraName: "Maavu")
       - Cooked rice in a box/pot -> Suggest "Cooked Rice (Saadu)" (category: "Pantry", hint: "Cooked rice in container", sourashtraName: "Saadu")
       - Thick white curd/yogurt -> Suggest "Curd / Yogurt (Dheim)" (category: "Dairy", hint: "Curd/yogurt in bowl", sourashtraName: "Dheim")
       - Cooked dal or sambar in a pot -> Suggest "Vegetable Sambar / Ounty" (category: "Produce", hint: "Cooked gravy/sambar in vessel")
       - Green paste in a small jar -> Suggest "Mint / Coriander Chutney" (category: "Produce", hint: "Green chutney paste")
       - Ginger-garlic paste -> Suggest "Ginger Garlic Paste" (category: "Pantry")
       - Boiled potatoes in container -> Suggest "Boiled Potatoes (Batata)" (category: "Produce")
       - Boiled eggs -> Suggest "Boiled Eggs (Anda)" (category: "Meat")
       Provide these candidates under "suggestions" so the user can easily tap to add them with 1 click!

    6. STRICT RULE ON GREEN LEAFY HERBS / NEVER MAKE UNSUPPORTED WESTERN ASSUMPTIONS:
       This is a South Indian / Sourashtra household kitchen.
       - Bunches of green leafy herbs with thin stems or stalks are almost ALWAYS Fresh Coriander Leaves (Kothmir / கொத்தமல்லி), Fresh Curry Leaves (Kariveppilai), Fresh Mint Leaves (Pudina / புதினா), Fenugreek Leaves (Methi), or Spinach / Green Amaranth (Keerai / Bhajji).
       - NEVER assume or classify loose leafy bunches as Western salad greens like "Lettuce" or "Iceberg Lettuce" unless it is undeniably a whole spherical head of iceberg or romaine lettuce.
       - If there is ANY visual uncertainty between green herbs (e.g. looks like coriander, mint, or methi), DO NOT MAKE A LOOSE BLIND GUESS:
         - Set "needsReview": true
         - Set "confidence": "medium" (or "low")
         - Set "alternatives": ["Fresh Coriander Leaves (Kothmir)", "Fresh Mint Leaves (Pudina)", "Fresh Curry Leaves", "Fenugreek Leaves (Methi)", "Spinach / Greens (Keerai)", "Lettuce"]
         - Default "name" to the most likely South Indian culinary herb: "Fresh Coriander Leaves (Kothmir)" and "sourashtraName": "Kothmir".

    Respond STRICTLY with a valid JSON object. Do not include markdown formatting like \`\`\`json. Just the JSON object:
    {
      "rejected": false,
      "items": [
        { 
          "name": "Fresh Coriander Leaves (Kothmir)", 
          "sourashtraName": "Kothmir", 
          "quantity": 1, 
          "category": "Produce", 
          "confidence": "medium",
          "needsReview": true,
          "alternatives": ["Fresh Coriander Leaves (Kothmir)", "Fresh Mint Leaves (Pudina)", "Fresh Curry Leaves", "Fenugreek Leaves (Methi)", "Spinach / Greens (Keerai)", "Lettuce"],
          "expirationDate": "2026-11-12" 
        }
      ],
      "suggestions": [
        { "name": "Idli / Dosa Batter", "sourashtraName": "Maavu", "quantity": 1, "category": "Pantry", "hint": "White batter in vessel" }
      ]
    }
    `;

    // Helper to request content with exponential backoff retries for transient 503/429 errors across fallback models
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const generateContentWithFallback = async (contentParts: any[]): Promise<any> => {
      let lastError: unknown;
      for (const modelName of MODEL_CANDIDATES) {
        const geminiModel = genAI.getGenerativeModel({ model: modelName });
        let retryDelay = 1200;
        const retries = 2;
        for (let i = 0; i < retries; i++) {
          try {
            return await geminiModel.generateContent(contentParts);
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

    const responseText = result.response.text();
    let rawItems: unknown[] = [];
    let rawSuggestions: unknown[] = [];
    let wasRejected = false;

    try {
      const cleanJson = responseText.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
      const parsed = JSON.parse(cleanJson);
      if (Array.isArray(parsed)) {
        rawItems = parsed;
      } else if (parsed && typeof parsed === 'object') {
        if (parsed.rejected === true) {
          wasRejected = true;
        }
        if (Array.isArray(parsed.items)) rawItems = parsed.items;
        if (Array.isArray(parsed.suggestions)) rawSuggestions = parsed.suggestions;
      }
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
