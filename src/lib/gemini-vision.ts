import { Type, type Schema } from '@google/genai';

const VISION_ITEM_PROPERTIES: Record<string, Schema> = {
  name: { type: Type.STRING },
  sourashtraName: { type: Type.STRING },
  quantity: { type: Type.NUMBER },
  category: { type: Type.STRING },
  expirationDate: { type: Type.STRING },
  confidence: { type: Type.STRING },
  needsReview: { type: Type.BOOLEAN },
  alternatives: {
    type: Type.ARRAY,
    items: { type: Type.STRING },
  },
  hint: { type: Type.STRING },
};

export const FRIDGE_VISION_RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    rejected: { type: Type.BOOLEAN },
    items: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: VISION_ITEM_PROPERTIES,
        required: ['name', 'quantity', 'category'],
      },
    },
    suggestions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: VISION_ITEM_PROPERTIES,
        required: ['name', 'quantity', 'category'],
      },
    },
  },
  required: ['rejected', 'items', 'suggestions'],
};

export const INGREDIENT_SUBSTITUTION_RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    substitutions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          missingIngredient: { type: Type.STRING },
          substituteName: { type: Type.STRING },
          sourashtraName: { type: Type.STRING },
          ratio: { type: Type.STRING },
          flavorNote: { type: Type.STRING },
          fromInventory: { type: Type.BOOLEAN },
        },
        required: ['missingIngredient', 'substituteName', 'ratio', 'flavorNote', 'fromInventory'],
      },
    },
  },
  required: ['substitutions'],
};

export function buildFridgeVisionPrompt(todayIsoDate: string): string {
  return `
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
       - "sourashtraName": Authentic Sourashtra Latin transliteration (e.g. Tomato -> "Takkali", Milk -> "Taani", Rice -> "Bhaath", Brinjal -> "Vangi")
       - "quantity": Estimated count or pack quantity (number, default 1)
       - "category": One of "Produce", "Dairy", "Meat", "Pantry", "Other"
       - "expirationDate": Estimated YYYY-MM-DD from today (${todayIsoDate})

    5. SMART SUGGESTIONS FOR UNLABELED / HOMEMADE PREPS ("suggestions"):
       In Indian/Sourashtra fridges, people frequently keep homemade preparations in plain steel vessels or plastic dabbas with no label:
       - White batter in a vessel or container -> Suggest "Idli / Dosa Batter" (category: "Pantry", hint: "White batter in vessel", sourashtraName: "Maavu")
       - Cooked rice in a box/pot -> Suggest "Cooked Rice (Bhaath)" (category: "Pantry", hint: "Cooked rice in container", sourashtraName: "Bhaath")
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

    7. PREPARED SALADS, SANDWICHES & READY-TO-EAT MEALS:
       If the image shows a prepared salad (e.g. mixed greens, garden salad, Caesar salad, chicken salad, fruit salad in a bowl or plate) or a prepared sandwich/wrap/burger/toast, ALWAYS identify the edible food dish itself (e.g. "Mixed Green Salad", "Chicken Sandwich", "Garden Salad") with "rejected": false, and NEVER reject it as a bowl/plate or Western lettuce.

    Respond STRICTLY with a valid JSON object matching the schema.
  `;
}

export function parseFridgeVisionResponse(rawText: string): {
  wasRejected: boolean;
  rawItems: unknown[];
  rawSuggestions: unknown[];
} {
  const cleanJson = rawText.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
  const parsed: unknown = JSON.parse(cleanJson);
  if (Array.isArray(parsed)) {
    return { wasRejected: false, rawItems: parsed, rawSuggestions: [] };
  }
  if (parsed && typeof parsed === 'object') {
    const obj = parsed as { rejected?: unknown; items?: unknown; suggestions?: unknown };
    return {
      wasRejected: obj.rejected === true,
      rawItems: Array.isArray(obj.items) ? obj.items : [],
      rawSuggestions: Array.isArray(obj.suggestions) ? obj.suggestions : [],
    };
  }
  return { wasRejected: false, rawItems: [], rawSuggestions: [] };
}
