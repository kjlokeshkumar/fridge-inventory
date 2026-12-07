"use client";

import { useEffect, useState, useMemo, useRef } from 'react';
import Link from 'next/link';
import './recipes.css';
import { formatCategory, formatRecipeCategory, formatDateLabel, formatDayName, formatDishTitle, formatItemName, formatPairingNote, toTamilDayName, toTamilItemName, UI_TRANSLATIONS } from '@/lib/translations';
import { MADURAI_SOURASHTRA_BHURKOS } from '@/lib/sourashtra-recipes';
import { calculateWeeklyShopping } from '@/lib/weekly-shopping';
import { readCurrentWeeklyPlan, saveCurrentWeeklyPlan } from '@/lib/weekly-plan-storage';
import { getRecipeImageUrl } from '@/lib/recipe-images';
import { triggerSparkles, triggerSparklesAtElement } from '@/lib/sparkles';
import { getRamekinStyle, CulinaryCategory } from '@/lib/produce-styles';
import IngredientInspectionModal from '@/components/IngredientInspectionModal';

interface PrepPlateItem {
  name: string;
  quantity: string;
  source: 'fridge' | 'pantry';
  icon: string;
  bg: string;
  gradient: string;
  accentColor: string;
  category: CulinaryCategory;
  categoryLabelEn: string;
  categoryLabelTa: string;
  weightGrams?: number;
  calories?: number;
  image?: string;
}

function cleanQuantityString(rawQty: string): string {
  let q = (rawQty || '').trim();
  if (!q) return '';

  // 1. If starts with standard measurement (e.g. "2 tbsp - coarse pepper...", "1 cup diluted..."), grab just amount + unit
  const unitMatch = q.match(/^([0-9]+(?:\/[0-9]+)?(?:\.[0-9]+)?\s*(?:tbsp|tsp|cup|cups|g|kg|ml|l|pinch|pinches|pcs|piece|pieces|bunch|leaves|stalk|clove|cloves|pod|pods|inch))\b/i);
  if (unitMatch) {
    return unitMatch[1].trim();
  }

  // 2. Strip parenthetical or trailing notes after hyphens, dashes, or commas
  q = q.replace(/,\s*optional\b/i, '').trim();
  if (q.includes('–')) q = q.split('–')[0].trim();
  if (q.includes('—')) q = q.split('—')[0].trim();
  if (q.includes(' - ')) q = q.split(' - ')[0].trim();
  if (q.includes(',')) q = q.split(',')[0].trim();

  // 3. Compact long phrases
  if (/small lemon-sized/i.test(q) || /lemon-sized/i.test(q)) return 'Lemon-size';
  if (/small pinch/i.test(q)) return 'Pinch';
  if (/to taste/i.test(q)) return 'To taste';
  if (/as needed/i.test(q)) return 'As needed';

  // 4. Maximum length protection
  if (q.length > 14) {
    q = q.slice(0, 13).trim() + '…';
  }
  return q;
}

function parseIngredientString(raw: string, source: 'fridge' | 'pantry', breakdowns?: IngredientCalories[]): PrepPlateItem {
  const cleanRaw = raw.trim();
  let name = cleanRaw;
  let quantity = '';

  const parenMatch = cleanRaw.match(/^(.*?)\s*\(([^)]+)\)$/);
  if (parenMatch) {
    name = parenMatch[1].trim();
    const parenContent = parenMatch[2].trim();
    if (/^\d+$/.test(parenContent)) {
      quantity = `${parenContent} pcs`;
    } else {
      quantity = cleanQuantityString(parenContent.replace(/^for\s+/i, ''));
    }
  } else {
    const dashMatch = cleanRaw.match(/^(.*?)\s*-\s*([0-9]+(?:\.[0-9]+)?\s*[a-zA-Z]+|[a-zA-Z0-9\s]+)$/);
    if (dashMatch) {
      name = dashMatch[1].trim();
      quantity = cleanQuantityString(dashMatch[2].trim());
    }
  }

  let weightGrams: number | undefined;
  let calories: number | undefined;
  if (Array.isArray(breakdowns)) {
    const lowerName = name.toLowerCase();
    const matched = breakdowns.find((b) => {
      const bLower = (b.name || '').toLowerCase();
      return bLower.includes(lowerName) || lowerName.includes(bLower);
    });
    if (matched) {
      weightGrams = Number(matched.weightGrams) || undefined;
      calories = Number(matched.calories) || undefined;
      if (!quantity && weightGrams) {
        quantity = `${weightGrams}g`;
      }
    }
  }

  if (!quantity) {
    quantity = source === 'fridge' ? 'Fresh' : 'To taste';
  }

  if (quantity.length > 0) {
    quantity = quantity.charAt(0).toUpperCase() + quantity.slice(1);
    quantity = cleanQuantityString(quantity);
  }

  const ramekin = getRamekinStyle(name);

  return {
    name,
    quantity,
    source,
    icon: ramekin.icon,
    bg: ramekin.bg,
    gradient: ramekin.gradient,
    accentColor: ramekin.accentColor,
    category: ramekin.category,
    categoryLabelEn: ramekin.categoryLabelEn,
    categoryLabelTa: ramekin.categoryLabelTa,
    weightGrams,
    calories,
    image: ramekin.image,
  };
}

function buildPrepPlateItems(recipe: Recipe | undefined): PrepPlateItem[] {
  if (!recipe) return [];
  const items: PrepPlateItem[] = [];
  const seen = new Set<string>();

  if (Array.isArray(recipe.fridgeIngredientsUsed)) {
    for (const raw of recipe.fridgeIngredientsUsed) {
      if (!raw || typeof raw !== 'string') continue;
      const parsed = parseIngredientString(raw, 'fridge', recipe.ingredientsBreakdown);
      const key = parsed.name.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        items.push(parsed);
      }
    }
  }

  if (Array.isArray(recipe.pantryAdditives)) {
    for (const raw of recipe.pantryAdditives) {
      if (
        !raw ||
        typeof raw !== 'string' ||
        raw.toLowerCase().startsWith('channel ingredient note:') ||
        raw.toLowerCase().startsWith('note:')
      ) {
        continue;
      }
      const parsed = parseIngredientString(raw, 'pantry', recipe.ingredientsBreakdown);
      const key = parsed.name.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        items.push(parsed);
      }
    }
  }

  if (items.length === 0 && Array.isArray(recipe.ingredientsBreakdown)) {
    for (const b of recipe.ingredientsBreakdown) {
      if (
        !b?.name ||
        b.name.toLowerCase().startsWith('channel ingredient note:') ||
        b.name.toLowerCase().startsWith('note:')
      ) {
        continue;
      }
      const key = b.name.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        const ramekin = getRamekinStyle(b.name);
        items.push({
          name: b.name,
          quantity: `${Number(b.weightGrams) || 100}g`,
          source: 'fridge',
          icon: ramekin.icon,
          bg: ramekin.bg,
          gradient: ramekin.gradient,
          accentColor: ramekin.accentColor,
          category: ramekin.category,
          categoryLabelEn: ramekin.categoryLabelEn,
          categoryLabelTa: ramekin.categoryLabelTa,
          weightGrams: b.weightGrams,
          calories: b.calories,
          image: ramekin.image,
        });
      }
    }
  }

  return items;
}

interface IngredientCalories {
  name: string;
  weightGrams: number;
  calories: number;
}

interface BhurkoGuideItem {
  name: string;
  sourashtraName: string;
  usedFor: string;
  ingredients: string[];
  preparation: string;
  youtubeUrl?: string;
  webUrl?: string;
  additionalVideos?: {
    source: string;
    youtubeUrl: string;
    webUrl?: string;
  }[];
}

interface Recipe {
  id?: string;
  title: string;
  category?: string;
  dietaryType?: string;
  sourceAttribution?: string;
  youtubeUrl?: string;
  webUrl?: string;
  additionalVideos?: {
    source: string;
    youtubeUrl: string;
    webUrl?: string;
  }[];
  fridgeIngredientsUsed?: string[];
  pantryAdditives?: string[];
  bhurkoNote?: string;
  missingIngredients: string[];
  difficulty: string;
  steps: string[];
  totalCalories: number;
  ingredientsBreakdown: IngredientCalories[];
}

interface MealCombo {
  comboId: string;
  mainDishTitle: string;
  pairedWithTitle: string;
  pairingTraditionNote: string;
  primaryRecipe: Recipe;
  secondaryRecipe?: Recipe;
}

interface DayMealPlan {
  dayIndex: number;
  dayName: string;
  dateLabel: string;
  isoDate: string;
  breakfast: MealCombo;
  lunch: MealCombo;
  eveningSnack: MealCombo;
  dinner: MealCombo;
  pinnedSlots: {
    breakfast: boolean;
    lunch: boolean;
    eveningSnack: boolean;
    dinner: boolean;
  };
}

interface ActivePlannerModalState {
  dayName: string;
  slotLabel: string;
  combo: MealCombo;
  activeTab: 'main' | 'paired';
  isCatalogView?: boolean;
}

const FRIDGE_QUICK_ITEMS = [
  'Tomato (Takkali)',
  'Brinjal (Vangi)',
  'Potato (Batata)',
  'Onion (Kando)',
  'Drumstick (Sevvakailo)',
  'Beans / Butter Beans',
  'Garlic (Losan)',
  'Ginger & Green Chilli',
  'Curry Leaves & Coriander',
  'Mint Leaves (Pudina)',
  'Spinach / Greens (Bhajji)',
  'Lemon (Limbu)',
  'Gooseberry (Nellika)',
  'Coconut (Nalar)',
  'Milk / Curd (Doodh / Dheim)',
  'Eggs (Anda)',
  'Chicken (Koli / Kudi)',
  'Mutton (Chaino / Mansa)',
  'Fish (Meen / Koddi)'
];

// Built-in traditional Sourashtra Tiffin Base recipes (for Phalar/Diido & Phulka/Idiyappam when clicked as the Main Dish)
const PHALAR_DIIDO_BASE_RECIPE: Recipe = {
  id: 'madurai-phalar-diido-base',
  title: 'Soft Phalar (Sourashtra Steamed Idli)',
  category: 'Bhairi & Appam (Fritters & Tiffin)',
  sourceAttribution: 'Sourashtra Traditional Home Kitchens / Palkar.org',
  youtubeUrl: 'https://www.youtube.com/watch?v=ANrgSgIelP4',
  fridgeIngredientsUsed: ['Curry Leaves & Coriander (for garnish)'],
  pantryAdditives: [
    'Idli Parboiled Rice (4 cups)',
    'Whole White Urad Dal / Udidu Bela (1 cup)',
    'Fenugreek Seeds / Methi (1 tsp)',
    'Thick Poha / Aval (1/4 cup — for pillow-soft Phalar)',
    'Gingelly / Sesame Oil (for roasting Diido)',
    'Rock Salt (Mhoda Meet)'
  ],
  bhurkoNote: 'Traditionally served hot with Thakkali Ounty (made with Ounty Bhurko), Alla Chutni, or Chenna Bhurko drizzled with sesame oil.',
  missingIngredients: [],
  difficulty: 'Easy',
  steps: [
    'Wash and soak 4 cups idli parboiled rice (with 1/4 cup poha) and 1 cup whole urad dal (with 1 tsp fenugreek seeds) separately for 4–5 hours.',
    'Grind the urad dal first in a wet grinder adding ice-cold water gradually until fluffy and airy like butter, then grind the rice to a slightly silky-coarse texture.',
    'Mix both batters together with rock salt (Mhoda Meet) using clean hands and ferment overnight (8–10 hours) in a warm spot.',
    'Spoon the risen batter without deflating into greased idli plates and steam for 10–12 minutes until pillowy soft Phalar is ready.'
  ],
  totalCalories: 310,
  ingredientsBreakdown: [
    { name: 'Idli Rice & Poha', weightGrams: 180, calories: 210 },
    { name: 'Urad Dal (Udidu Bela)', weightGrams: 50, calories: 70 },
    { name: 'Gingelly Oil (Telu)', weightGrams: 5, calories: 30 }
  ]
};

const CRISPY_DIIDO_BASE_RECIPE: Recipe = {
  id: 'crispy-diido-dosa',
  title: 'Crispy Diido (Sourashtra Dosa)',
  category: 'Bhairi & Appam (Fritters & Tiffin)',
  sourceAttribution: 'Sugi Cooks / Sourashtra Home Kitchens',
  youtubeUrl: 'https://www.youtube.com/watch?v=xJ6_nO9V8mU',
  fridgeIngredientsUsed: [],
  pantryAdditives: [
    'Idli / Dosa Rice (3 cups) & Whole Urad Dal (1 cup)',
    'Fenugreek Seeds (Methi - 1 tsp)',
    'Salt (Mhoda Meet) & Gingelly Oil (Nalla Ennai)'
  ],
  bhurkoNote: 'Authentic Madurai Sourashtra Crispy Diido—served hot with Alla Chutni (Ginger Chutney) or Thakkali Ounty.',
  missingIngredients: [],
  difficulty: 'Easy',
  steps: [
    'Soak rice, urad dal, and fenugreek seeds for 4 hours, grind to a smooth batter, and ferment overnight with salt (Mhoda Meet).',
    'Heat a cast-iron tawa, pour a ladle of batter, and spread thinly in circular spirals.',
    'Drizzle gingelly oil or ghee (Thup) around the edges and roast until crisp and golden brown.',
    'Serve piping hot with Alla Chutni or Thakkali Ounty.'
  ],
  totalCalories: 260,
  ingredientsBreakdown: [
    { name: 'Fermented Rice & Urad Batter', weightGrams: 160, calories: 220 },
    { name: 'Gingelly Oil', weightGrams: 5, calories: 40 }
  ]
};

const PHULKA_IDIYAPPAM_BASE_RECIPE: Recipe = {
  id: 'madurai-phulka-idiyappam-base',
  title: 'Soft Phulka / Chappathi',
  category: 'Bhairi & Appam (Fritters & Tiffin)',
  sourceAttribution: 'Sugi Cooks / Sourashtra Home Kitchens',
  youtubeUrl: 'https://www.youtube.com/watch?v=pM3CsN9W5Gw',
  fridgeIngredientsUsed: [],
  pantryAdditives: [
    'Whole Wheat Flour (Atta - 2 cups)',
    'Gingelly Oil or Ghee (Thup - 2 tbsp)',
    'Salt (Mhoda Meet) & Warm Water'
  ],
  bhurkoNote: 'Paired with Nalar Doodh Ounty (Thengai Paal Kulambu) or Meal Maker Ambat (made with Sourashtra Ounty Bhurko).',
  missingIngredients: [],
  difficulty: 'Easy',
  steps: [
    'Knead 2 cups whole wheat flour (Atta) with salt (Mhoda Meet), 1 tsp oil, and warm water into a smooth, pliable dough; rest covered for 20 minutes.',
    'Divide into small balls and roll into thin, even discs.',
    'Cook on a hot tawa until bubbles appear, flip, and puff directly over the flame; brush lightly with ghee (Thup).',
    'Serve piping hot with Nalar Doodh Ounty (Coconut Milk Gravy) or Meal Maker Ambat.'
  ],
  totalCalories: 280,
  ingredientsBreakdown: [
    { name: 'Whole Wheat Flour (Atta)', weightGrams: 160, calories: 220 },
    { name: 'Ghee (Thup)', weightGrams: 10, calories: 60 }
  ]
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function safeString(val: any): string {
  if (typeof val === 'string') return val;
  if (typeof val === 'number') return String(val);
  if (val && typeof val === 'object') {
    return val.name || val.item || val.instruction || val.step || val.text || JSON.stringify(val);
  }
  return '';
}

function findRecipeByKeywords(catalog: Recipe[], keywords: string[], fallbackIndex = 0): Recipe {
  for (const kw of keywords) {
    if (kw === '__PHALAR_DIIDO__') return PHALAR_DIIDO_BASE_RECIPE;
    if (kw === '__CRISPY_DIIDO__') return CRISPY_DIIDO_BASE_RECIPE;
    if (kw === '__PHULKA_IDIYAPPAM__') return PHULKA_IDIYAPPAM_BASE_RECIPE;
    const low = kw.toLowerCase();
    const match = catalog.find(
      (r) =>
        (r.id && r.id.toLowerCase() === low) ||
        r.title.toLowerCase().includes(low)
    );
    if (match) return match;
  }
  return catalog[fallbackIndex % catalog.length];
}

function isNonVegRecipe(r?: Recipe): boolean {
  if (!r) return false;
  if (r.dietaryType?.toLowerCase() === 'non-veg') return true;
  if (r.category?.toLowerCase().includes('non-veg')) return true;
  return /\b(mutton|chicken|fish|prawn|egg|anda|kodhi|karuvadu|chaino|koli)\b/i.test(r.title || '');
}

function isNonVegCombo(c: MealCombo): boolean {
  if (isNonVegRecipe(c.primaryRecipe) || isNonVegRecipe(c.secondaryRecipe)) return true;
  return /\b(mutton|chicken|fish|prawn|egg|anda|kodhi|karuvadu|chaino|koli)\b/i.test(`${c.mainDishTitle} ${c.pairedWithTitle}`);
}

// Curated Authentic Sourashtra Breakfast, Lunch, Evening Snacks, and Dinner Combinations
// primaryKeys -> Main Dish Recipe; secondaryKeys -> Paired Side / Accompaniment Recipe
function buildAuthenticSourashtraCombos(rawCatalog: Recipe[], includeNonVeg = false) {
  const catalog = includeNonVeg ? rawCatalog : rawCatalog.filter((r) => !isNonVegRecipe(r));
  if (!catalog || catalog.length === 0) {
    return { breakfastCombos: [], lunchCombos: [], eveningSnackCombos: [], dinnerCombos: [] };
  }

  const hasNonVeg = includeNonVeg && catalog.some(
    (r) =>
      r.category?.toLowerCase().includes('non-veg') ||
      r.title.toLowerCase().includes('mutton') ||
      r.title.toLowerCase().includes('chicken')
  );

  // 1. AUTHENTIC BREAKFAST (PHALAR / TIFFIN) COMBINATIONS
  const breakfastBlueprints = [
    {
      comboId: 'bf-phalar-thakkali-ounty',
      mainDishTitle: 'Soft Phalar (Sourashtra Steamed Idli)',
      pairedWithTitle: 'Thakkali Ounty',
      pairingTraditionNote: 'Classic Sourashtra morning tiffin—Ounty Bhurko thickened tomato gravy poured generously over hot Phalar (idli).',
      primaryKeys: ['__PHALAR_DIIDO__'],
      secondaryKeys: ['thakkali-ounty', 'Thakkali Ounty']
    },
    {
      comboId: 'bf-mudha-pongal-vangi-budith',
      mainDishTitle: 'Mudha Pongal (Velvety Milk & Ghee Ven Pongal)',
      pairedWithTitle: 'Vangi Budith (Pressure-Cooked Brinjal Chutney) & Tiffin Sambar',
      pairingTraditionNote: 'The #1 iconic Sourashtra breakfast marriage—creamy pepper-cumin Mudha Pongal is always eaten with smoky Vangi Budith.',
      primaryKeys: ['mudha-pongal', 'Mudha Pongal', 'Muddha pongal'],
      secondaryKeys: ['vangi-budith', 'Vangi Budith']
    },
    {
      comboId: 'bf-diido-alla-chutni',
      mainDishTitle: 'Crispy Diido (Sourashtra Dosa)',
      pairedWithTitle: 'Alla Chutni (Ginger Chutney)',
      pairingTraditionNote: "Sugi Cooks' famous Madurai 'Killer Combo'—crispy Diido paired with tangy, fiery Alla Chutni.",
      primaryKeys: ['__CRISPY_DIIDO__'],
      secondaryKeys: ['alla-chutni', 'Alla chutni']
    },
    {
      comboId: 'bf-dhowra-pongal-chenna-thuvaiyal',
      mainDishTitle: 'Mudha Ambat Bhaath (Soft One-Pot Tamarind Rice)',
      pairedWithTitle: 'Vangi Budith (Brinjal Chutney)',
      pairingTraditionNote: 'Traditional Madurai temple & household breakfast—soft tangy Mudha Ambat Bhaath paired with smoky brinjal chutney.',
      primaryKeys: ['mudha-ambat-bhaath'],
      secondaryKeys: ['vangi-budith', 'pudina-kothmir-losto']
    },
    {
      comboId: 'bf-kenni-paes-pudina-losto',
      mainDishTitle: 'Kenni Paes / Ulundhu Kanji (Nourishing Urad Dal & Coconut Milk Porridge)',
      pairedWithTitle: 'Sourashtra Pudina Losto (Zero-Oil Fiery Mint-Tamarind Thogayal)',
      pairingTraditionNote: 'Traditional cooling morning kanji—creamy coconut-urad porridge contrasted with a fiery dab of Pudina Losto.',
      primaryKeys: ['kenni-paes', 'Kenni Paes'],
      secondaryKeys: ['pudina-kothmir-losto', 'Losto']
    },
    {
      comboId: 'bf-mhuri-pongal-bela-chutney',
      mainDishTitle: 'Mhuri Pongal (Sourashtra Mustard-Coconut Seasoned Rice)',
      pairedWithTitle: 'Vangi Budith (Brinjal Chutney)',
      pairingTraditionNote: 'Unique Sourashtra tiffin rice flavored with freshly ground raw mustard and green chilli paste.',
      primaryKeys: ['mhuri-pongal', 'Mhuri Pongal'],
      secondaryKeys: ['vangi-budith', 'pudina-kothmir-losto']
    },
    {
      comboId: 'bf-limbu-thoop-lovebirds',
      mainDishTitle: 'Limbu Pongal (Tangy Lemon Rice)',
      pairedWithTitle: 'Vangi Budith (Brinjal Chutney)',
      pairingTraditionNote: 'Vibrant Sourashtra lemon rice with roasted peanuts and curry leaves paired with smoky brinjal chutney.',
      primaryKeys: ['limbu-thoop-mhuri-pongal', 'Limbu Pongal'],
      secondaryKeys: ['vangi-budith', 'alla-chutni']
    },
    {
      comboId: 'bf-phalar-pongal-sambar',
      mainDishTitle: 'Soft Phalar (Sourashtra Steamed Idli)',
      pairedWithTitle: 'Sevvakailo-Vangi-Batata Sambar',
      pairingTraditionNote: 'Classic Madurai tiffin—fluffy Phalar dunked in aromatic Sourashtra Sambar.',
      primaryKeys: ['__PHALAR_DIIDO__'],
      secondaryKeys: ['sengu-vangi-batata-sambar']
    }
  ];

  // 2. AUTHENTIC LUNCH (FULL MEAL) COMBINATIONS
  const lunchBlueprints = [
    {
      comboId: 'ln-losan-kolkar-joman-pilchar',
      mainDishTitle: 'Steamed Rice (Bhaath) + Losan Kolkar (Whole Garlic & Sesame Oil Tamarind Gravy)',
      pairedWithTitle: 'Joman Pilchar (Wedding-Style Tomato Rasam) + Kachana Bela Kutkiri (Chana Dal Masiyal)',
      pairingTraditionNote: 'Rich sesame-oil garlic Kolkar balanced with soothing chana dal kutkiri and pepper-cumin Joman Pilchar.',
      primaryKeys: ['losan-kolkar', 'Losan Kolgar'],
      secondaryKeys: ['joman-pilchar', 'Kachana Bela Kutkiri']
    },
    {
      comboId: 'ln-sambar-thakkali-charu-polte-bhajji',
      mainDishTitle: 'Steamed Rice (Bhaath) + Sevvakailo-Vangi-Batata Sambar (Drumstick, Brinjal & Potato Sambar)',
      pairedWithTitle: 'Thakkali Charu (Sourashtra Tomato Broth) + Polte Bhajji (Mashed Greens / Keerai Kadayal)',
      pairingTraditionNote: 'Everyday Sourashtra family lunch thali with freshly ground Sambar Bhurko and iron-rich mashed greens.',
      primaryKeys: ['sengu-vangi-batata-sambar', 'Sambhar'],
      secondaryKeys: ['polte-bhajji', 'Thakkali charu', 'Ambad Bhajji']
    },
    {
      comboId: 'ln-ambat-bhaath-losto-curd',
      mainDishTitle: 'Sourashtra Ambat Bhaath (Roast Methi & Sesame Tamarind Rice)',
      pairedWithTitle: 'Pudina / Kothmir Losto + Nellika Rubbin (Zero-Oil Gooseberry Pickle) & Vangi Budith',
      pairingTraditionNote: 'Festival & travel favorite—tangy Ambat Bhaath paired with fiery green Losto and brinjal chutney.',
      primaryKeys: ['ambat-bhaath', 'Ambat Bhath', 'Ambad Bhaath'],
      secondaryKeys: ['nellika-rubbin', 'Lubbin', 'pudina-kothmir-losto']
    },
    {
      comboId: 'ln-koduk-ounty-polte-bhajji',
      mainDishTitle: 'Steamed Rice + Ancient Sourashtra Koduk Ounty (Fermented Rice-Starch Probiotic Gravy)',
      pairedWithTitle: 'Polte Bhajji (Arai Keerai Masiyal) + Crispy Roasted Beans / Curd',
      pairingTraditionNote: 'Centuries-old Sourashtra heritage lunch—tangy fermented kanji gravy is traditionally paired with mashed greens.',
      primaryKeys: ['koduk-ounty', 'Koduk Ounty'],
      secondaryKeys: ['polte-bhajji', 'Ambad Bhajji']
    },
    {
      comboId: 'ln-bhajji-charu-vangi-pitla',
      mainDishTitle: 'Steamed Rice (Bhaath) + Bhajji Charu (Keerai Chaaru — Greens, Coconut & Milk Broth)',
      pairedWithTitle: 'Beans & Batata Ambat (Double Beans & Potato Gravy)',
      pairingTraditionNote: 'Mild, nourishing greens-and-milk broth paired with a hearty double beans and potato gravy.',
      primaryKeys: ['bhajji-keerai-charu', 'Bhajji Char'],
      secondaryKeys: ['beans-batata-ambat', 'vangi-budith']
    },
    {
      comboId: 'ln-kachchana-ambat-kachana-pani',
      mainDishTitle: 'Steamed Rice (Bhaath) + Kachchana Ambat (Sourashtra Black Chickpea Gravy)',
      pairedWithTitle: 'Joman Pilchar (Tomato Rasam) + Nellika Rubbin',
      pairingTraditionNote: 'Protein-rich Madurai meal pairing black chickpea gravy with aromatic wedding-style Pilchar rasam.',
      primaryKeys: ['kachchana-ambat', 'Kachana Ambat'],
      secondaryKeys: ['joman-pilchar', 'nellika-rubbin']
    },
    {
      comboId: 'ln-mithi-kolkar-paruppu-rasam',
      mainDishTitle: 'Steamed Rice (Bhaath) + Mithi Kolkar (Vendhaya Kuzhambu)',
      pairedWithTitle: 'Joman Pilchar (Tomato Rasam) + Polte Bhajji (Mashed Greens)',
      pairingTraditionNote: 'Cooling fenugreek gravy paired with soothing tomato rasam and iron-rich mashed greens.',
      primaryKeys: ['mithi-kolkar', 'Mithi Kolkar'],
      secondaryKeys: ['joman-pilchar', 'polte-bhajji']
    },
    hasNonVeg
      ? {
          comboId: 'ln-sunday-chaino-kolkar-polte-chaino',
          mainDishTitle: 'Sunday Feast: Steamed Rice + Chaino Kolkar (Sourashtra Mutton Ounty)',
          pairedWithTitle: 'Polte Chaino (Mutton Uppu Kari with Crunchy Coconut Bits) + Joman Pilchar',
          pairingTraditionNote: 'The ultimate Sourashtra Sunday feast—bone-in Mutton Ounty paired with oil-free coconut-studded Polte Chaino and rasam.',
          primaryKeys: ['chaino-kolkar', 'Chaiena Ounty', 'Mutton ounty'],
          secondaryKeys: ['polte-chaino', 'Poulda Chaieno', 'CHAINA POLDAYO']
        }
      : {
          comboId: 'ln-sunday-kajali-ambat-gullu-pongal',
          mainDishTitle: 'Sunday Feast: Steamed Rice + Kajali Ambat (Madurai Special Veg Eral / Saiva Liver Gravy)',
          pairedWithTitle: 'Joman Pilchar (Wedding Rasam) + Vangi Budith (Brinjal Chutney)',
          pairingTraditionNote: 'Famous Sourashtra vegetarian feast curry (Kajali Ambat) served with wedding-style Pilchar and smoky brinjal chutney.',
          primaryKeys: ['Kajali Ambat', 'Veg Kajali Ambat'],
          secondaryKeys: ['joman-pilchar', 'vangi-budith']
        },
    hasNonVeg
      ? {
          comboId: 'ln-koli-ounty-pilchar-chicken',
          mainDishTitle: 'Steamed Rice + Saurashtra Koli Ounty (Pepper & Poppy Seed Chicken Curry)',
          pairedWithTitle: 'Pilchar Bhurko Koli Varuval (Rasam Powder Dry Chicken Roast) + Garlic Rasam',
          pairingTraditionNote: "Aromatic white poppy-pepper chicken gravy paired with Sugi Cooks' grandmother-style Pilchar Bhurko chicken roast.",
          primaryKeys: ['jaleela-koli-ounty', 'Kudi Avunti', 'Chicken Ounty'],
          secondaryKeys: ['sugi-pilchar-bhurko-chicken-varuval', 'Garlic Pepper Rasam']
        }
      : {
          comboId: 'ln-beans-batata-ambat-more-kulambu',
          mainDishTitle: 'Steamed Rice + Beans & Batata Ambat (Double Beans & Potato Gravy)',
          pairedWithTitle: 'Dheim Ounty / More Kulambu (Spiced Buttermilk Curry) & Potato Roast',
          pairingTraditionNote: 'Hearty Madurai feast double-beans curry paired with soothing spiced buttermilk Ounty.',
          primaryKeys: ['beans-batata-ambat', 'Beans ambat'],
          secondaryKeys: ['Dheim Ounty', 'More Kulambu']
        },
    hasNonVeg
      ? {
          comboId: 'ln-meen-kodhi-anda-ounty',
          mainDishTitle: 'Steamed Rice + Sourashtra Meen / Koddi Ounty (Tamarind & Whole Garlic Fish Curry)',
          pairedWithTitle: 'Sourashtra Anda Ounty (Boiled Egg Masala) + Lemon Rasam (Limbu Pilchar)',
          pairingTraditionNote: 'No-coconut tangy Madurai fish/dry-fish curry simmered in gingelly oil with whole garlic pods.',
          primaryKeys: ['meen-karuvadu-kodhi', 'Koddi Ounty'],
          secondaryKeys: ['anda-ounty', 'Anda Ounty']
        }
      : {
          comboId: 'ln-bela-ounty-cauliflower',
          mainDishTitle: 'Steamed Rice + Sourashtra Bela Ounty (Wholesome Lentil-Vegetable Gravy)',
          pairedWithTitle: 'Cauliflower Kulambu + Sourashtra Instant Pepper Rasam',
          pairingTraditionNote: 'Comforting forgotten heritage lentil gravy paired with hot pepper rasam.',
          primaryKeys: ['Bela Ounty', 'Paruppu Kulambu'],
          secondaryKeys: ['Cauliflower Kulambu', 'Instant pepper rasam']
        }
  ];

  // 3. AUTHENTIC EVENING SNACKS COMBINATIONS
  const eveningSnackBlueprints = [
    {
      comboId: 'sn-pangarapaan-bhairi-chenna',
      mainDishTitle: 'Pangarapaan Bhairi (Herbal Greens Rice Vadai)',
      pairedWithTitle: 'Kandha Chutney (Madurai Thanni Chutney) & Alla Chutni',
      pairingTraditionNote: 'Iconic Sourashtra evening street-food tiffin—puffed crispy rice-and-greens Bhairi served hot with spicy chutney.',
      primaryKeys: ['pangarapaan-nalar-bhairi', 'Pangarappan Bhairi'],
      secondaryKeys: ['Kandha Chutney', 'Alla Chutni']
    },
    {
      comboId: 'sn-nalar-bhairi-alla',
      mainDishTitle: 'Nalar Bhairi (Crispy Coconut Rice Fritters)',
      pairedWithTitle: 'Alla Chutni (Ginger Chutney) & Thakkali Ounty',
      pairingTraditionNote: 'Crispy Madurai tea-time coconut rice fritters paired with fiery-sweet ginger chutney.',
      primaryKeys: ['nalar-bhairi', 'Nalar Bhairi'],
      secondaryKeys: ['Alla Chutni', 'Thakkali Ounty']
    },
    {
      comboId: 'sn-loni-karupatti-appam',
      mainDishTitle: 'Loni Appam (Madurai Karupatti Palm Jaggery Appam)',
      pairedWithTitle: 'Kandha Chutney (Madurai Thanni Chutney)',
      pairingTraditionNote: 'Traditional evening sweet karupatti appam balanced with spicy Madurai thanni chutney.',
      primaryKeys: ['loni-karupatti-appam', 'Karuppatti appam', 'Loni Appam'],
      secondaryKeys: ['Kandha Chutney', 'Alla Chutni']
    },
    {
      comboId: 'sn-thengai-pooranam-dhowlo',
      mainDishTitle: 'Thengai Pooranam Dhowlo (Sweet Coconut-Jaggery Kozhukattai)',
      pairedWithTitle: 'Sourashtra Kothmir Losto',
      pairingTraditionNote: 'Warm steamed rice dumplings stuffed with fresh grated coconut and jaggery for evening tea time.',
      primaryKeys: ['thengai-pooranam-dhowlo', 'Pooranam Dhowlo', 'Kozhukattai'],
      secondaryKeys: ['Kothmir Losto', 'Pudina Losto']
    },
    {
      comboId: 'sn-serki-bhaath-evening',
      mainDishTitle: 'Serki Bhaath (Cottonseed-Milk & Palm Jaggery Sweet Rice)',
      pairedWithTitle: 'Nellika Rubbin (Spiced Gooseberry Relish)',
      pairingTraditionNote: 'Nourishing evening heritage treat featuring Paruthi Paal (cottonseed milk) and palm jaggery.',
      primaryKeys: ['serki-bhaath-gullu-pongal', 'Serki Bhaath'],
      secondaryKeys: ['nellika-rubbin', 'Pudina Losto']
    },
    {
      comboId: 'sn-gullu-pongal-evening',
      mainDishTitle: 'Gullu Pongal (Sweet Jaggery & Moong Dal Pongal)',
      pairedWithTitle: 'Vangi Budith (Brinjal Chutney)',
      pairingTraditionNote: 'Warm cardamom-ghee jaggery pongal enjoyed as an evening snack.',
      primaryKeys: ['gullu-pongal', 'Gullu Pongal'],
      secondaryKeys: ['vangi-budith', 'Alla Chutni']
    }
  ];

  // 4. AUTHENTIC DINNER COMBINATIONS
  const dinnerBlueprints = [
    {
      comboId: 'dn-chappathi-nalar-doodh-ounty',
      mainDishTitle: 'Soft Phulka / Chappathi',
      pairedWithTitle: 'Sourashtra Cauliflower Kulambu (Spiced Coconut Gravy)',
      pairingTraditionNote: 'Tender cauliflower florets simmered in roasted spice and coconut gravy, paired with soft wheat phulka.',
      primaryKeys: ['__PHULKA_IDIYAPPAM__'],
      secondaryKeys: ['cauliflower-kulambu', 'bela-ounty']
    },
    {
      comboId: 'dn-thakkali-pongal-raita',
      mainDishTitle: 'Sourashtra Thakkali Pongal (Cinnamon-Clove Spiced Tomato Pulao)',
      pairedWithTitle: 'Vangi Budith (Brinjal Chutney) & Alla Chutni',
      pairingTraditionNote: 'One-pot pressure-cooker Madurai tomato pongal fragrant with cinnamon, mint, and coconut.',
      primaryKeys: ['thakkali-pongal', 'Thakkali Pongal'],
      secondaryKeys: ['vangi-budith', 'alla-chutni']
    },
    {
      comboId: 'dn-kal-dosa-bela-ounty',
      mainDishTitle: 'Crispy Diido (Sourashtra Dosa)',
      pairedWithTitle: 'Sourashtra Bela Ounty (Paruppu Kulambu) & Alla Chutni (Ginger Chutney)',
      pairingTraditionNote: 'Light, digestible evening tiffin pairing crispy diido with lentil-based Bela Ounty.',
      primaryKeys: ['__CRISPY_DIIDO__'],
      secondaryKeys: ['bela-ounty', 'Bela Ounty']
    },
    {
      comboId: 'dn-chappathi-meal-maker-ambat',
      mainDishTitle: 'Soft Phulka / Chappathi',
      pairedWithTitle: 'Sourashtra Meal Maker Ambat (Spiced Soya Chunks Gravy) & Onion Salad',
      pairingTraditionNote: 'High-protein Sourashtra dinner curry made with Ounty Bhurko and soya chunks.',
      primaryKeys: ['__PHULKA_IDIYAPPAM__'],
      secondaryKeys: ['Meal Maker Ambat', 'beans-batata-ambat']
    },
    {
      comboId: 'dn-idli-dheim-ounty-podi',
      mainDishTitle: 'Soft Phalar (Sourashtra Steamed Idli)',
      pairedWithTitle: 'Dheim Ounty (Seasoned Curd & Besan Gravy) & Sesame Oil Idli Bhurko',
      pairingTraditionNote: 'Comforting, light evening curd-based Ounty that settles the stomach at night.',
      primaryKeys: ['__PHALAR_DIIDO__'],
      secondaryKeys: ['Dheim Ounty', 'More Kulambu']
    }
  ];

  const mapBlueprint = (bp: typeof breakfastBlueprints[0], idx: number): MealCombo => {
    const primary = findRecipeByKeywords(catalog, bp.primaryKeys, idx);
    const secondary = findRecipeByKeywords(catalog, bp.secondaryKeys, idx + 7);
    return {
      comboId: bp.comboId,
      mainDishTitle: primary?.title || bp.mainDishTitle,
      pairedWithTitle: secondary?.title || bp.pairedWithTitle,
      pairingTraditionNote: bp.pairingTraditionNote,
      primaryRecipe: primary,
      secondaryRecipe: secondary
    };
  };

  const breakfastCombos: MealCombo[] = breakfastBlueprints.map(mapBlueprint);
  const lunchCombos: MealCombo[] = lunchBlueprints.map(mapBlueprint);
  const eveningSnackCombos: MealCombo[] = eveningSnackBlueprints.map(mapBlueprint);
  const dinnerCombos: MealCombo[] = dinnerBlueprints.map(mapBlueprint);

  const cleanDishTitle = (raw: string): string => {
    return (raw || '')
      .replace(/\|.*$/g, '')
      .replace(/#[A-Za-z0-9_]+/g, '')
      .replace(/\s+in\s+(Sourashtra|Tamil|English).*$/i, '')
      .replace(/^With only \d+ ingredients make yummy\s+/i, '')
      .replace(/\s{2,}/g, ' ')
      .trim();
  };

  const isSpicePowderOrSnack = (text: string): boolean => {
    const t = text.toLowerCase();
    return (
      t.includes('podi') ||
      t.includes('bhurko') ||
      t.includes('burko') ||
      t.includes('powder') ||
      t.includes('bonda') ||
      t.includes('bajji') && !t.includes('bhajji') ||
      t.includes('murukku') ||
      t.includes('mixture') ||
      t.includes('halwa') ||
      t.includes('laddu') ||
      t.includes('kesari') ||
      t.includes('payasam') ||
      t.includes('kheer') ||
      t.includes('jamun') ||
      t.includes('sweet') ||
      t.includes('cake') ||
      t.includes('biscuit')
    );
  };

  // Dynamically expand Breakfast, Lunch, and Dinner Paired Combinations from all 323 catalog recipes
  const chutneysAndSides = catalog.filter((r) => {
    const t = `${r.title} ${r.category || ''}`.toLowerCase();
    if (isSpicePowderOrSnack(t)) return false;
    return (
      t.includes('chutni') ||
      t.includes('chutney') ||
      t.includes('budith') ||
      t.includes('bhudith') ||
      t.includes('losto') ||
      t.includes('rubbin') ||
      t.includes('lubbin') ||
      t.includes('thuvaiyal') ||
      t.includes('polte') ||
      t.includes('kutkiri') ||
      t.includes('podimas') ||
      t.includes('fry') ||
      t.includes('varuval')
    );
  });

  const pilcharsAndBroths = catalog.filter((r) => {
    const t = `${r.title} ${r.category || ''}`.toLowerCase();
    if (isSpicePowderOrSnack(t)) return false;
    return (
      t.includes('pilchar') ||
      t.includes('rasam') ||
      t.includes('charu') ||
      t.includes('chaaru') ||
      t.includes('pani') ||
      t.includes('soup')
    );
  });

  const ountiesAndGravies = catalog.filter((r) => {
    const t = `${r.title} ${r.category || ''}`.toLowerCase();
    if (isSpicePowderOrSnack(t)) return false;
    return (
      t.includes('ounty') ||
      t.includes('avunty') ||
      t.includes('avunti') ||
      t.includes('ambat') ||
      t.includes('ambad') ||
      t.includes('kolkar') ||
      t.includes('kolgar') ||
      t.includes('pitla') ||
      t.includes('sambar') ||
      t.includes('sambhar') ||
      t.includes('kulambu') ||
      t.includes('kurma') ||
      t.includes('kuzhambu')
    );
  });

  const seenComboIds = new Set<string>([
    ...breakfastCombos.map((c) => c.comboId),
    ...lunchCombos.map((c) => c.comboId),
    ...eveningSnackCombos.map((c) => c.comboId),
    ...dinnerCombos.map((c) => c.comboId)
  ]);

  catalog.forEach((r, idx) => {
    const titleLow = r.title.toLowerCase();
    const catLow = (r.category || '').toLowerCase();
    if (isSpicePowderOrSnack(titleLow)) return;

    const cleanMain = cleanDishTitle(r.title);
    const side1 = chutneysAndSides[idx % Math.max(1, chutneysAndSides.length)] || catalog[(idx + 5) % catalog.length];
    const rasam1 = pilcharsAndBroths[idx % Math.max(1, pilcharsAndBroths.length)] || catalog[(idx + 11) % catalog.length];
    const gravy1 = ountiesAndGravies[idx % Math.max(1, ountiesAndGravies.length)] || catalog[(idx + 17) % catalog.length];

    const isEveningSnackOnly =
      titleLow.includes('bhairi') ||
      titleLow.includes('loni appam') ||
      titleLow.includes('karupatti appam') ||
      titleLow.includes('dhowlo') ||
      titleLow.includes('kolukattai') ||
      titleLow.includes('kozhukattai') ||
      titleLow.includes('gullu pongal') ||
      titleLow.includes('serki bhaath');

    // 1. Dynamic Breakfast Combinations (Only genuine morning tiffins + Paired Chutney or Ounty)
    if (
      !isEveningSnackOnly &&
      (titleLow.includes('pongal') ||
        titleLow.includes('upma') ||
        titleLow.includes('kichadi') ||
        titleLow.includes('kanji') ||
        titleLow.includes('paes') ||
        titleLow.includes('dosai') ||
        titleLow.includes('dosa') ||
        titleLow.includes('diido') ||
        titleLow.includes('idli') ||
        titleLow.includes('phalar') ||
        titleLow.includes('poori') ||
        titleLow.includes('paniyaram') ||
        titleLow.includes('appam') ||
        titleLow.includes('idiyappam') ||
        titleLow.includes('adai'))
    ) {
      const cid = `bf-dyn-${r.id || idx}`;
      if (!seenComboIds.has(cid)) {
        seenComboIds.add(cid);
        breakfastCombos.push({
          comboId: cid,
          mainDishTitle: cleanMain,
          pairedWithTitle: `${cleanDishTitle(side1.title)} & Tiffin Sambar`,
          pairingTraditionNote: 'Authentic Sourashtra morning tiffin paired with freshly ground chutney/budith.',
          primaryRecipe: r,
          secondaryRecipe: side1
        });
      }
    }

    // Also pair Morning Chutneys / Tiffin Ounties with Soft Phalar & Crispy Diido
    if (
      titleLow.includes('chutni') ||
      titleLow.includes('chutney') ||
      titleLow.includes('budith') ||
      titleLow.includes('thakkali ounty') ||
      titleLow.includes('tiffin sambar') ||
      titleLow.includes('kurma') ||
      titleLow.includes('vadacurry')
    ) {
      const cid = `bf-phalar-pair-${r.id || idx}`;
      if (!seenComboIds.has(cid)) {
        seenComboIds.add(cid);
        breakfastCombos.push({
          comboId: cid,
          mainDishTitle: idx % 2 === 0
            ? 'Soft Phalar (Steamed Madurai Idli) & Crispy Diido (Dosa)'
            : 'Hot Kal Diido (Sponge Dosa) & Onion Uttapam',
          pairedWithTitle: cleanMain,
          pairingTraditionNote: 'Traditional Sourashtra Phalar & Diido served with a flavorful homemade accompaniment.',
          primaryRecipe: PHALAR_DIIDO_BASE_RECIPE,
          secondaryRecipe: r
        });
      }
    }

    // 2. Dynamic Full Lunch Combinations (Steamed Rice + Ounty/Ambat/Kolkar/Curry + Pilchar/Polte, or Variety Rice + Gravy/Chutney)
    if (
      !isEveningSnackOnly &&
      !titleLow.includes('mudha pongal') &&
      !titleLow.includes('kenni paes') &&
      (catLow.includes('ounty') ||
        catLow.includes('ambat') ||
        catLow.includes('non-veg') ||
        titleLow.includes('ounty') ||
        titleLow.includes('ambat') ||
        titleLow.includes('kolkar') ||
        titleLow.includes('sambar') ||
        titleLow.includes('kulambu') ||
        titleLow.includes('pitla') ||
        titleLow.includes('bhaath') ||
        titleLow.includes('bhath') ||
        titleLow.includes('biryani') ||
        titleLow.includes('pulav'))
    ) {
      const cid = `ln-dyn-${r.id || idx}`;
      if (!seenComboIds.has(cid)) {
        seenComboIds.add(cid);
        const isRiceDish =
          titleLow.includes('bhaath') ||
          titleLow.includes('bhath') ||
          titleLow.includes('biryani') ||
          titleLow.includes('pulav') ||
          titleLow.includes('rice');
        lunchCombos.push({
          comboId: cid,
          mainDishTitle: isRiceDish ? cleanMain : `Steamed Rice (Bhaath) + ${cleanMain}`,
          pairedWithTitle: isRiceDish
            ? `${cleanDishTitle(gravy1.title)} + ${cleanDishTitle(side1.title)}`
            : `${cleanDishTitle(rasam1.title)} + ${cleanDishTitle(side1.title)}`,
          pairingTraditionNote: isRiceDish
            ? 'Traditional Sourashtra variety rice meal balanced with a complementary gravy and chutney/losto (never double rice).'
            : 'Complete Sourashtra afternoon meal pairing a signature gravy over hot rice with soothing rasam and stir-fry/budith.',
          primaryRecipe: r,
          secondaryRecipe: isRiceDish ? gravy1 : rasam1
        });
      }
    }

    // 3. Dynamic Evening Snacks Combinations (Bhairi, Loni Appam, Dhowlo, Sweet Pongal/Serki)
    if (isEveningSnackOnly) {
      const cid = `sn-dyn-${r.id || idx}`;
      if (!seenComboIds.has(cid)) {
        seenComboIds.add(cid);
        eveningSnackCombos.push({
          comboId: cid,
          mainDishTitle: cleanMain,
          pairedWithTitle: cleanDishTitle(side1.title),
          pairingTraditionNote: 'Traditional Sourashtra evening snack pairing.',
          primaryRecipe: r,
          secondaryRecipe: side1
        });
      }
    }

    // 4. Dynamic Dinner Combinations (excluding evening snacks)
    if (
      !isEveningSnackOnly &&
      (titleLow.includes('chappathi') ||
        titleLow.includes('chapati') ||
        titleLow.includes('parotta') ||
        titleLow.includes('kurma') ||
        titleLow.includes('idiyappam') ||
        titleLow.includes('sevai') ||
        titleLow.includes('adai') ||
        titleLow.includes('oothappam') ||
        titleLow.includes('uttapam') ||
        titleLow.includes('pongal'))
    ) {
      const cid = `dn-dyn-${r.id || idx}`;
      if (!seenComboIds.has(cid)) {
        seenComboIds.add(cid);
        const isGravy = titleLow.includes('kurma') || titleLow.includes('ounty') || titleLow.includes('ambat') || titleLow.includes('masala');
        dinnerCombos.push({
          comboId: cid,
          mainDishTitle: isGravy ? 'Soft Phulka / Chappathi' : cleanMain,
          pairedWithTitle: isGravy ? cleanMain : `${cleanDishTitle(gravy1.title)} / ${cleanDishTitle(side1.title)}`,
          pairingTraditionNote: 'Wholesome Sourashtra dinner combination.',
          primaryRecipe: isGravy ? PHULKA_IDIYAPPAM_BASE_RECIPE : r,
          secondaryRecipe: isGravy ? r : side1
        });
      }
    }
  });

  // Breakfast tiffins & lighter Lunch gravies can also be eaten occasionally for Dinner
  const breakfastForDinnerIds = new Set([
    'bf-soft-phalar-idli',
    'bf-crispy-diido-alla',
    'bf-mudha-pongal-vangi-budith',
    'bf-mhuri-pongal-bela'
  ]);
  for (const b of breakfastCombos) {
    if (breakfastForDinnerIds.has(b.comboId)) {
      dinnerCombos.push({
        ...b,
        comboId: `dn-from-${b.comboId}`,
        pairingTraditionNote: `${b.pairingTraditionNote} (Light tiffin option for dinner too.)`
      });
    }
  }

  const lunchForDinnerIds = new Set([
    'ln-sengu-vangi-batata-sambar',
    'ln-bela-ounty-cauliflower',
    'ln-beans-batata-ambat-more-kulambu',
    'ln-ambat-bhaath-losto-curd',
    'ln-koli-ounty-pilchar-chicken'
  ]);
  for (const l of lunchCombos) {
    if (lunchForDinnerIds.has(l.comboId)) {
      dinnerCombos.push({
        ...l,
        comboId: `dn-from-${l.comboId}`
      });
    }
  }

  return {
    breakfastCombos,
    lunchCombos,
    eveningSnackCombos,
    dinnerCombos
  };
}

// Deterministic seeded Fisher-Yates shuffle so every click on Regenerate / Resample
// selects a completely fresh set of combinations from across the full pool
function seededShufflePool<T>(items: T[], seed: number): T[] {
  const arr = [...items];
  if (seed <= 0) return arr;
  let s = (seed * 2654435761) >>> 0;
  for (let i = arr.length - 1; i > 0; i--) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const j = s % (i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

function getUpcoming7Days(): { dayName: string; dateLabel: string; isoDate: string }[] {
  const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const result = [];
  const base = new Date();

  for (let i = 0; i < 7; i++) {
    const d = new Date(base);
    d.setDate(base.getDate() + i);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    result.push({
      dayName: i === 0 ? `Today (${days[d.getDay()]})` : days[d.getDay()],
      dateLabel: `${months[d.getMonth()]} ${d.getDate()}, ${yyyy}`,
      isoDate: `${yyyy}${mm}${dd}`
    });
  }
  return result;
}

function getPlanCheckedKey(plan: DayMealPlan[]): string {
  const signature = plan.map((day) => [
    day.isoDate || day.dayName,
    day.breakfast?.comboId || day.breakfast?.primaryRecipe?.title || '',
    day.lunch?.comboId || day.lunch?.primaryRecipe?.title || '',
    day.eveningSnack?.comboId || day.eveningSnack?.primaryRecipe?.title || '',
    day.dinner?.comboId || day.dinner?.primaryRecipe?.title || ''
  ].join(':')).join('|');
  return `checkedWeeklyShoppingItemsV1:${signature || 'no-plan'}`;
}

export default function RecipesPage() {
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [bhurkoGuide, setBhurkoGuide] = useState<BhurkoGuideItem[]>(MADURAI_SOURASHTRA_BHURKOS as BhurkoGuideItem[]);
  const [currentFridgeInventory, setCurrentFridgeInventory] = useState<string[]>([]);
  const [selectedFridgeItems, setSelectedFridgeItems] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [visibleCount, setVisibleCount] = useState(60);
  const [isUsingSampleBasket, setIsUsingSampleBasket] = useState(false);
  const [showBhurkoModal, setShowBhurkoModal] = useState(false);
  const [showFridgeFilter, setShowFridgeFilter] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [authChecked, setAuthChecked] = useState(false);
  const [activeRecipesTab, setActiveRecipesTab] = useState<'planner' | 'shopping' | 'recipes'>('planner');
  const isAuthenticatedRef = useRef(false);
  const [selectedDayIndex, setSelectedDayIndex] = useState(0);
  const [weeklyPlan, setWeeklyPlan] = useState<DayMealPlan[]>([]);
  const [checkedShoppingItems, setCheckedShoppingItems] = useState<string[]>([]);
  const [activePlannerModal, setActivePlannerModal] = useState<ActivePlannerModalState | null>(null);
  const [modalScrolled, setModalScrolled] = useState(false);
  const [showModalMetaPullout, setShowModalMetaPullout] = useState(false);
  const modalScrollRef = useRef<HTMLDivElement>(null);
  const [isWeekPinned, setIsWeekPinned] = useState(false);
  const [plannerSeed, setPlannerSeed] = useState(0);
  const [shuffleSeed, setShuffleSeed] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [language, setLanguage] = useState('English');
  const [dietPreference, setDietPreference] = useState<'veg' | 'nonveg' | 'both'>('veg');
  const [showWalkthrough, setShowWalkthrough] = useState(false);
  const [inspectingIngredient, setInspectingIngredient] = useState<string | null>(null);
  const [calendarTargetDay, setCalendarTargetDay] = useState<DayMealPlan | null>(null);
  const [calendarSyncStatus, setCalendarSyncStatus] = useState<'idle' | 'sent' | 'google_opened'>('idle');
  const [lastIcsDownloadUrl, setLastIcsDownloadUrl] = useState<string | null>(null);
  const [showMobilePrintModal, setShowMobilePrintModal] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((cur) => (cur === msg ? null : cur));
    }, 4500);
  };

  const historyPushedRef = useRef(false);

  // Synchronize modal open states with browser history so the Android hardware / gesture Back button
  // smoothly closes open modals instead of exiting the entire app to the home screen!
  useEffect(() => {
    const isAnyModalOpen = Boolean(
      activePlannerModal ||
      calendarTargetDay ||
      showMobilePrintModal ||
      showBhurkoModal ||
      inspectingIngredient ||
      showWalkthrough
    );

    if (isAnyModalOpen && !historyPushedRef.current) {
      window.history.pushState({ modalOpen: true }, '');
      historyPushedRef.current = true;
    } else if (!isAnyModalOpen && historyPushedRef.current) {
      historyPushedRef.current = false;
      if (window.history.state?.modalOpen) {
        window.history.back();
      }
    }

    const handlePopState = () => {
      if (historyPushedRef.current) {
        historyPushedRef.current = false;
        setActivePlannerModal(null);
        setCalendarTargetDay(null);
        setCalendarSyncStatus('idle');
        setShowMobilePrintModal(false);
        setShowBhurkoModal(false);
        setInspectingIngredient(null);
        setShowWalkthrough(false);
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
    };
  }, [
    activePlannerModal,
    calendarTargetDay,
    showMobilePrintModal,
    showBhurkoModal,
    inspectingIngredient,
    showWalkthrough
  ]);

  useEffect(() => {
    const stored = localStorage.getItem('appLanguage') || 'English';
    setLanguage(stored);

    const rawDiet = localStorage.getItem('sourashtraDietPreference');
    const storedDiet: 'veg' | 'nonveg' | 'both' =
      rawDiet === 'nonveg' ? 'nonveg' : rawDiet === 'both' || rawDiet === 'all' ? 'both' : 'veg';
    setDietPreference(storedDiet);

    const walkthroughDismissed = localStorage.getItem('fridge_chef_walkthrough_dismissed_v1');
    if (!walkthroughDismissed) {
      setShowWalkthrough(true);
    }

    let cancelled = false;
    let authChangeVersion = 0;

    const restoreWeeklyPlan = () => {
      const savedPlan = localStorage.getItem('pinnedSourashtraWeeklyCombosV4');
      if (savedPlan) {
        try {
          const parsed = JSON.parse(savedPlan);
          if (Array.isArray(parsed) && parsed.length === 7 && parsed[0]?.breakfast?.mainDishTitle) {
            setWeeklyPlan(parsed);
            saveCurrentWeeklyPlan(parsed);
            setIsWeekPinned(true);
            return;
          }
        } catch {
          console.error('Unable to restore the pinned weekly meal plan.');
        }
      }

      const currentPlan = readCurrentWeeklyPlan();
      if (currentPlan.length > 0) setWeeklyPlan(currentPlan as DayMealPlan[]);
      setIsWeekPinned(false);
    };

    const applyAuthState = (authenticated: boolean) => {
      isAuthenticatedRef.current = authenticated;
      setIsAuthenticated(authenticated);
      setActiveRecipesTab(authenticated ? 'planner' : 'recipes');
      if (authenticated) {
        restoreWeeklyPlan();
      } else {
        setWeeklyPlan([]);
        setIsWeekPinned(false);
        setActivePlannerModal(null);
        setSelectedFridgeItems([]);
        setCurrentFridgeInventory([]);
        setIsUsingSampleBasket(false);
      }
      setAuthChecked(true);
    };

    const handleLang = (e: Event) => {
      const newLang = (e as CustomEvent).detail;
      setLanguage(newLang);
    };
    const handleProfile = () => {
      fetchRecipes(selectedFridgeItems, shuffleSeed);
    };
    const handleAuth = (event: Event) => {
      authChangeVersion += 1;
      applyAuthState(Boolean((event as CustomEvent).detail));
    };
    window.addEventListener('languageChange', handleLang);
    window.addEventListener('profileChange', handleProfile);
    window.addEventListener('userAuthChange', handleAuth);
    const requestVersion = authChangeVersion;
    void fetch('/api/auth')
      .then(async (response) => {
        if (!response.ok && response.status !== 401) {
          throw new Error(`Session check failed (${response.status}).`);
        }
        const data = response.ok ? await response.json() : null;
        if (!cancelled && requestVersion === authChangeVersion) {
          applyAuthState(Boolean(data?.success && data?.user));
        }
      })
      .catch((error: unknown) => {
        if (!cancelled && requestVersion === authChangeVersion) {
          console.error('Unable to verify recipe-page sign-in:', error);
          applyAuthState(false);
        }
      });
    return () => {
      cancelled = true;
      window.removeEventListener('languageChange', handleLang);
      window.removeEventListener('profileChange', handleProfile);
      window.removeEventListener('userAuthChange', handleAuth);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (activePlannerModal || showBhurkoModal) {
      const originalOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      const handleKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape') {
          setActivePlannerModal(null);
          setShowBhurkoModal(false);
        }
      };
      window.addEventListener('keydown', handleKeyDown);
      return () => {
        document.body.style.overflow = originalOverflow;
        window.removeEventListener('keydown', handleKeyDown);
      };
    }
  }, [activePlannerModal, showBhurkoModal]);

  useEffect(() => {
    if (weeklyPlan.length === 0) return;
    const key = getPlanCheckedKey(weeklyPlan);
    const stored = localStorage.getItem(key);
    if (stored) {
      try {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) setCheckedShoppingItems(parsed);
      } catch {
        setCheckedShoppingItems([]);
      }
    } else {
      setCheckedShoppingItems([]);
    }
  }, [weeklyPlan]);

  const dismissWalkthrough = () => {
    localStorage.setItem('fridge_chef_walkthrough_dismissed_v1', 'true');
    setShowWalkthrough(false);
    triggerSparkles(window.innerWidth / 2, window.innerHeight / 3, 'celebrate');
  };

  const scrollToModalSection = (sectionId: string) => {
    const el = document.getElementById(sectionId);
    const container = modalScrollRef.current;
    if (el && container) {
      // Scroll only the modal container so the backdrop/viewport never scrolls under the status bar.
      const containerRect = container.getBoundingClientRect();
      const elRect = el.getBoundingClientRect();
      const targetTop = container.scrollTop + (elRect.top - containerRect.top) - 12;
      container.scrollTo({ top: Math.max(0, targetTop), behavior: 'smooth' });
      setModalScrolled(true);
    } else if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      setModalScrolled(true);
    }
  };

  const openPlannerModal = (state: ActivePlannerModalState, e?: React.MouseEvent) => {
    if (e) triggerSparklesAtElement(e.currentTarget as HTMLElement, 'open');
    else triggerSparkles(window.innerWidth / 2, window.innerHeight / 3, 'open');
    setModalScrolled(false);
    setShowModalMetaPullout(false);
    setActivePlannerModal(state);
    if (modalScrollRef.current) modalScrollRef.current.scrollTop = 0;
  };

  const openCatalogRecipeModal = (recipe: Recipe, e?: React.MouseEvent) => {
    (document.activeElement as HTMLElement)?.blur();
    if (typeof document !== 'undefined') {
      document.body.classList.remove('keyboard-open');
    }
    if (e) triggerSparklesAtElement(e.currentTarget as HTMLElement, 'open');
    else triggerSparkles(window.innerWidth / 2, window.innerHeight / 3, 'open');
    setModalScrolled(false);
    setShowModalMetaPullout(false);
    setActivePlannerModal({
      dayName: '',
      slotLabel: language === 'Tamil' ? 'சமையல் குறிப்பு விவரம்' : 'Recipe Details',
      combo: {
        comboId: recipe.id || String(recipe.title).toLowerCase().replace(/\s+/g, '-'),
        mainDishTitle: recipe.title,
        pairedWithTitle: '',
        pairingTraditionNote: recipe.category || 'Traditional Recipe',
        primaryRecipe: recipe,
        secondaryRecipe: undefined,
      },
      activeTab: 'main',
      isCatalogView: true,
    });
    if (modalScrollRef.current) modalScrollRef.current.scrollTop = 0;
  };

  const closePlannerModal = () => {
    triggerSparkles(window.innerWidth / 2, window.innerHeight / 2, 'close');
    setShowModalMetaPullout(false);
    setActivePlannerModal(null);
  };

  const openBhurkoModal = (e?: React.MouseEvent) => {
    if (e) triggerSparklesAtElement(e.currentTarget as HTMLElement, 'open');
    else triggerSparkles(window.innerWidth / 2, window.innerHeight / 3, 'open');
    setShowBhurkoModal(true);
  };

  const closeBhurkoModal = () => {
    triggerSparkles(window.innerWidth / 2, window.innerHeight / 2, 'close');
    setShowBhurkoModal(false);
  };

  // Keyboard Shortcuts (Heuristic #7 - Flexibility & Efficiency)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (activePlannerModal) {
          closePlannerModal();
        } else if (showBhurkoModal) {
          closeBhurkoModal();
        } else if (showWalkthrough) {
          setShowWalkthrough(false);
        }
      }
      if (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement)?.tagName)) {
        e.preventDefault();
        setActiveRecipesTab('recipes');
        setTimeout(() => {
          const searchInput = document.querySelector<HTMLInputElement>('input.recipe-search-input, input.search-input, input[type="search"]');
          if (searchInput) {
            searchInput.focus();
            searchInput.select();
          }
        }, 80);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activePlannerModal, showBhurkoModal, showWalkthrough]);

  const toggleCheckedShoppingItem = (itemName: string, e?: React.MouseEvent) => {
    const lower = itemName.toLowerCase();
    const willCheck = !checkedShoppingItems.includes(lower);
    if (willCheck && e) {
      triggerSparklesAtElement(e.currentTarget as HTMLElement, 'celebrate');
    }
    const next = willCheck
      ? [...checkedShoppingItems, lower]
      : checkedShoppingItems.filter((i) => i !== lower);
    setCheckedShoppingItems(next);
    if (weeklyPlan.length > 0) {
      localStorage.setItem(getPlanCheckedKey(weeklyPlan), JSON.stringify(next));
    }
  };

  useEffect(() => {
    if (!authChecked) return;
    fetchRecipes(selectedFridgeItems, shuffleSeed);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [language, authChecked, isAuthenticated]);

  const generateOrUpdateWeeklyPlan = (
    catalog: Recipe[],
    seedVal: number,
    existingPlan: DayMealPlan[] = [],
    preserveWholeWeekPin = isWeekPinned,
    persistPinnedPlan = isWeekPinned,
    dietMode: 'veg' | 'nonveg' | 'both' = dietPreference
  ) => {
    if (!catalog || catalog.length === 0) return;
    const includeNonVeg = dietMode !== 'veg';
    const { breakfastCombos, lunchCombos, eveningSnackCombos, dinnerCombos } = buildAuthenticSourashtraCombos(catalog, includeNonVeg);
    if (breakfastCombos.length === 0) return;

    const upcomingDays = getUpcoming7Days();
    const usedComboIds = new Set<string>();
    const prevUnpinnedIds = new Set<string>();

    for (const day of existingPlan) {
      if (day?.pinnedSlots?.breakfast && day.breakfast?.comboId) {
        usedComboIds.add(day.breakfast.comboId);
      } else if (day?.breakfast?.comboId) {
        prevUnpinnedIds.add(day.breakfast.comboId);
      }

      if (day?.pinnedSlots?.lunch && day.lunch?.comboId) {
        usedComboIds.add(day.lunch.comboId);
      } else if (day?.lunch?.comboId) {
        prevUnpinnedIds.add(day.lunch.comboId);
      }

      if (day?.pinnedSlots?.eveningSnack && day.eveningSnack?.comboId) {
        usedComboIds.add(day.eveningSnack.comboId);
      } else if (day?.eveningSnack?.comboId) {
        prevUnpinnedIds.add(day.eveningSnack.comboId);
      }

      if (day?.pinnedSlots?.dinner && day.dinner?.comboId) {
        usedComboIds.add(day.dinner.comboId);
      } else if (day?.dinner?.comboId) {
        prevUnpinnedIds.add(day.dinner.comboId);
      }
    }

    const vegLunchCombos = lunchCombos.filter((c) => !isNonVegCombo(c));
    const nonVegLunchCombos = lunchCombos.filter((c) => isNonVegCombo(c));
    const vegDinnerCombos = dinnerCombos.filter((c) => !isNonVegCombo(c));

    // Keep curated signature order on initial load (seedVal === 0), and shuffle on Regenerate / Resample (seedVal > 0)
    const shuffledBreakfast = seedVal === 0 ? breakfastCombos : seededShufflePool(breakfastCombos, seedVal * 13 + 1);
    const shuffledVegLunch = seedVal === 0 ? vegLunchCombos : seededShufflePool(vegLunchCombos, seedVal * 29 + 7);
    const shuffledNonVegLunch = seedVal === 0 ? nonVegLunchCombos : seededShufflePool(nonVegLunchCombos, seedVal * 31 + 3);
    const shuffledAllLunch = seedVal === 0 ? lunchCombos : seededShufflePool(lunchCombos, seedVal * 29 + 7);
    const shuffledEveningSnacks = seedVal === 0 ? eveningSnackCombos : seededShufflePool(eveningSnackCombos, seedVal * 37 + 11);
    const shuffledVegDinner = seedVal === 0 ? vegDinnerCombos : seededShufflePool(vegDinnerCombos, seedVal * 47 + 19);
    const shuffledAllDinner = seedVal === 0 ? dinnerCombos : seededShufflePool(dinnerCombos, seedVal * 53 + 23);

    const pickUniqueCombo = (pool: MealCombo[], fallbackIdx: number): MealCombo => {
      // First pass: pick a combo not used this week AND not in the previous unpinned week
      if (seedVal > 0 && pool.length > 7) {
        for (const candidate of pool) {
          if (!usedComboIds.has(candidate.comboId) && !prevUnpinnedIds.has(candidate.comboId)) {
            usedComboIds.add(candidate.comboId);
            return candidate;
          }
        }
      }
      // Second pass: pick any combo not yet used this week
      for (const candidate of pool) {
        if (!usedComboIds.has(candidate.comboId)) {
          usedComboIds.add(candidate.comboId);
          return candidate;
        }
      }
      return pool[fallbackIdx % pool.length];
    };

    const newPlan: DayMealPlan[] = upcomingDays.map((dayMeta, idx) => {
      const prevDay = existingPlan[idx];

      const bf =
        (preserveWholeWeekPin || prevDay?.pinnedSlots?.breakfast) && prevDay?.breakfast?.mainDishTitle
          ? prevDay.breakfast
          : pickUniqueCombo(shuffledBreakfast, idx);

      const lunchPool =
        dietMode === 'nonveg' && shuffledNonVegLunch.length > 0
          ? shuffledNonVegLunch
          : dietMode === 'both'
          ? shuffledAllLunch
          : shuffledVegLunch;
      const ln =
        (preserveWholeWeekPin || prevDay?.pinnedSlots?.lunch) && prevDay?.lunch?.mainDishTitle
          ? prevDay.lunch
          : pickUniqueCombo(lunchPool, idx);

      const sn =
        (preserveWholeWeekPin || prevDay?.pinnedSlots?.eveningSnack) && prevDay?.eveningSnack?.mainDishTitle
          ? prevDay.eveningSnack
          : pickUniqueCombo(shuffledEveningSnacks, idx);

      const dinnerPool = dietMode === 'veg' ? shuffledVegDinner : shuffledAllDinner;
      const dn =
        (preserveWholeWeekPin || prevDay?.pinnedSlots?.dinner) && prevDay?.dinner?.mainDishTitle
          ? prevDay.dinner
          : pickUniqueCombo(dinnerPool, idx);

      return {
        dayIndex: idx,
        dayName: dayMeta.dayName,
        dateLabel: dayMeta.dateLabel,
        isoDate: dayMeta.isoDate,
        breakfast: bf,
        lunch: ln,
        eveningSnack: sn,
        dinner: dn,
        pinnedSlots: {
          breakfast: Boolean(prevDay?.pinnedSlots?.breakfast),
          lunch: Boolean(prevDay?.pinnedSlots?.lunch),
          eveningSnack: Boolean(prevDay?.pinnedSlots?.eveningSnack),
          dinner: Boolean(prevDay?.pinnedSlots?.dinner)
        }
      };
    });

    setWeeklyPlan(newPlan);
    saveCurrentWeeklyPlan(newPlan);
    if (persistPinnedPlan) {
      localStorage.setItem('pinnedSourashtraWeeklyCombosV4', JSON.stringify(newPlan));
    }
  };

  const fetchRecipes = async (
    customItems: string[] = selectedFridgeItems,
    seed = shuffleSeed,
    forceResamplePlanner = false,
    preserveWholeWeekPin = isWeekPinned
  ) => {
    if (recipes.length === 0) {
      setLoading(true);
    }
    setError(null);
    try {
      const storedProfileId = localStorage.getItem('activeProfileId') || '';
      const fridgeParam = customItems.length > 0 ? `&fridgeItems=${encodeURIComponent(customItems.join(','))}` : '';
      const seedParam = seed > 0 ? `&seed=${seed}` : '';
      const res = await fetch(
        `/api/recipes?lang=${encodeURIComponent(language)}&profileId=${encodeURIComponent(storedProfileId)}${fridgeParam}${seedParam}`
      );
      const data = await res.json();

      if (!res.ok) throw new Error(data.error || 'Failed to fetch');

      const loadedRecipes: Recipe[] = Array.isArray(data.recipes) ? data.recipes : [];
      setRecipes(loadedRecipes);

      if (Array.isArray(data.bhurkoGuide)) {
        setBhurkoGuide(data.bhurkoGuide);
      }
      if (Array.isArray(data.fridgeItemsUsed)) {
        setCurrentFridgeInventory(data.fridgeItemsUsed);
      }
      const usingSample = Boolean(data.isUsingSampleBasket) && customItems.length === 0;
      setIsUsingSampleBasket(usingSample);

      const savedPlan = localStorage.getItem('pinnedSourashtraWeeklyCombosV4');
      const currentPlan = readCurrentWeeklyPlan();
      if (isAuthenticatedRef.current && loadedRecipes.length > 0 && (forceResamplePlanner || (!savedPlan && currentPlan.length === 0))) {
        const activeSeed = forceResamplePlanner ? seed : plannerSeed;
        generateOrUpdateWeeklyPlan(
          loadedRecipes,
          activeSeed,
          weeklyPlan,
          preserveWholeWeekPin,
          preserveWholeWeekPin,
          (() => {
            const raw = localStorage.getItem('sourashtraDietPreference');
            return raw === 'nonveg' ? 'nonveg' : raw === 'both' || raw === 'all' ? 'both' : 'veg';
          })()
        );
      }
    } catch (e: unknown) {
      const err = e as Error;
      setError(err.message || 'Failed to craft Sourashtra recipes');
    } finally {
      setLoading(false);
    }
  };

  const toggleFridgeItem = (item: string) => {
    const updated = selectedFridgeItems.includes(item)
      ? selectedFridgeItems.filter((i) => i !== item)
      : [...selectedFridgeItems, item];
    setSelectedFridgeItems(updated);
    fetchRecipes(updated, shuffleSeed, false);
  };

  // Weekly Planner Controls: Shuffle & re-formulate unpinned combinations
  const handleResampleWeek = () => {
    if (
      isWeekPinned &&
      !window.confirm(t.pinnedPlanConfirmResample)
    ) {
      return;
    }

    if (isWeekPinned) {
      localStorage.removeItem('pinnedSourashtraWeeklyCombosV4');
      setIsWeekPinned(false);
    }

    const nextSeed = Math.max(plannerSeed, shuffleSeed) + 1;
    setPlannerSeed(nextSeed);
    setShuffleSeed(nextSeed);
    if (recipes.length > 0) {
      generateOrUpdateWeeklyPlan(recipes, nextSeed, weeklyPlan, false, false);
    }
    fetchRecipes(selectedFridgeItems, nextSeed, true, false);
  };

  const toggleSlotPin = (dayIdx: number, slot: 'breakfast' | 'lunch' | 'eveningSnack' | 'dinner') => {
    const updated = weeklyPlan.map((d, i) => {
      if (i !== dayIdx) return d;
      return {
        ...d,
        pinnedSlots: {
          ...d.pinnedSlots,
          [slot]: !d.pinnedSlots[slot]
        }
      };
    });
    setWeeklyPlan(updated);
    saveCurrentWeeklyPlan(updated);
    if (isWeekPinned) {
      localStorage.setItem('pinnedSourashtraWeeklyCombosV4', JSON.stringify(updated));
    }
  };

  const selectDietPreference = (next: 'veg' | 'nonveg' | 'both') => {
    setDietPreference(next);
    localStorage.setItem('sourashtraDietPreference', next);
    if (next === 'veg' && selectedCategory.toLowerCase().includes('non-veg')) {
      setSelectedCategory('All');
    }
    if (recipes.length > 0) {
      generateOrUpdateWeeklyPlan(recipes, plannerSeed, [], false, false, next);
    }
  };

  const swapSingleSlot = (dayIdx: number, slot: 'breakfast' | 'lunch' | 'eveningSnack' | 'dinner') => {
    if (recipes.length === 0) return;
    const includeNonVeg = dietPreference !== 'veg';
    const { breakfastCombos, lunchCombos, eveningSnackCombos, dinnerCombos } = buildAuthenticSourashtraCombos(recipes, includeNonVeg);
    let pool =
      slot === 'breakfast'
        ? breakfastCombos
        : slot === 'lunch'
        ? lunchCombos
        : slot === 'eveningSnack'
        ? eveningSnackCombos
        : dinnerCombos;
    if (dietPreference === 'veg') {
      const vegPool = pool.filter((c) => !isNonVegCombo(c));
      if (vegPool.length > 0) pool = vegPool;
    } else if (dietPreference === 'nonveg' && slot === 'lunch') {
      const nvPool = pool.filter((c) => isNonVegCombo(c));
      if (nvPool.length > 0) pool = nvPool;
    }

    const currentlyUsedIds = new Set(weeklyPlan.map((d) => d[slot]?.comboId));
    const available = pool.filter((c) => !currentlyUsedIds.has(c.comboId));
    const nextCombo =
      available.length > 0
        ? available[Math.floor(Math.random() * available.length)]
        : pool[(dayIdx + plannerSeed + 1) % pool.length];

    const updated = weeklyPlan.map((d, i) => {
      if (i !== dayIdx) return d;
      return {
        ...d,
        [slot]: nextCombo
      };
    });
    setWeeklyPlan(updated);
    saveCurrentWeeklyPlan(updated);
    if (isWeekPinned) {
      localStorage.setItem('pinnedSourashtraWeeklyCombosV4', JSON.stringify(updated));
    }
  };

  const togglePinEntireWeek = () => {
    if (isWeekPinned) {
      localStorage.removeItem('pinnedSourashtraWeeklyCombosV4');
      setIsWeekPinned(false);
    } else {
      localStorage.setItem('pinnedSourashtraWeeklyCombosV4', JSON.stringify(weeklyPlan));
      saveCurrentWeeklyPlan(weeklyPlan);
      setIsWeekPinned(true);
    }
  };

  // Compute Weekly Shopping List based on 7-Day Plan vs Current Fridge Inventory
  const weeklyShoppingAnalysis = useMemo(() => {
    const activeFridge =
      selectedFridgeItems.length > 0
        ? selectedFridgeItems
        : isUsingSampleBasket
        ? []
        : currentFridgeInventory;
    return calculateWeeklyShopping(weeklyPlan, activeFridge);
  }, [weeklyPlan, selectedFridgeItems, isUsingSampleBasket, currentFridgeInventory]);

  const buildGoogleCalendarDayUrl = (day: DayMealPlan): string => {
    const title = `🍲 Sourashtra Menu (${day.dayName})`;
    const details = [
      `🌅 BREAKFAST: ${day.breakfast?.mainDishTitle} + ${day.breakfast?.pairedWithTitle}`,
      day.breakfast?.primaryRecipe?.youtubeUrl ? `   YouTube: ${day.breakfast.primaryRecipe.youtubeUrl}` : '',
      '',
      `☀️ LUNCH: ${day.lunch?.mainDishTitle} + ${day.lunch?.pairedWithTitle}`,
      day.lunch?.primaryRecipe?.youtubeUrl ? `   YouTube: ${day.lunch.primaryRecipe.youtubeUrl}` : '',
      '',
      `☕ EVENING SNACKS: ${day.eveningSnack?.mainDishTitle} + ${day.eveningSnack?.pairedWithTitle}`,
      day.eveningSnack?.primaryRecipe?.youtubeUrl ? `   YouTube: ${day.eveningSnack.primaryRecipe.youtubeUrl}` : '',
      '',
      `🌙 DINNER: ${day.dinner?.mainDishTitle} + ${day.dinner?.pairedWithTitle}`,
      day.dinner?.primaryRecipe?.youtubeUrl ? `   YouTube: ${day.dinner.primaryRecipe.youtubeUrl}` : '',
      '',
      `🛒 Weekly To-Buy Reminder: ${weeklyShoppingAnalysis.toPurchase.map((p) => p.item).join(', ') || 'All stocked!'}`
    ]
      .filter(Boolean)
      .join('\n');

    const cleanDate = (day.isoDate || '').replace(/-/g, '');
    const dates = cleanDate ? `${cleanDate}T080000/${cleanDate}T210000` : '';
    return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(
      title
    )}&dates=${dates}&details=${encodeURIComponent(details)}`;
  };

  const handleOpenOrShareIcs = async (url: string, filename: string, title: string, text: string) => {
    try {
      showToast('⏳ Downloading calendar (.ics)...');
      const fullUrl = url.startsWith('http') ? url : `${window.location.origin}${url}`;

      // Standard direct download with Content-Disposition
      const a = document.createElement('a');
      a.href = fullUrl;
      a.download = filename;
      a.target = '_blank';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      showToast('✓ Calendar (.ics) downloading! Check your Downloads folder.');
    } catch (_) {
      try {
        window.location.href = url;
      } catch (_) {}
    }
  };

  const handleDownloadDayIcs = (day: DayMealPlan) => {
    const params = new URLSearchParams({
      type: 'day',
      isoDate: day.isoDate || '',
      dayName: day.dayName || '',
      breakfast: day.breakfast?.mainDishTitle || '',
      b_side: day.breakfast?.pairedWithTitle || '',
      b_note: day.breakfast?.pairingTraditionNote || '',
      lunch: day.lunch?.mainDishTitle || '',
      l_side: day.lunch?.pairedWithTitle || '',
      l_note: day.lunch?.pairingTraditionNote || '',
      snack: day.eveningSnack?.mainDishTitle || '',
      s_side: day.eveningSnack?.pairedWithTitle || '',
      s_note: day.eveningSnack?.pairingTraditionNote || '',
      dinner: day.dinner?.mainDishTitle || '',
      d_side: day.dinner?.pairedWithTitle || '',
      d_note: day.dinner?.pairingTraditionNote || ''
    });

    const serverUrl = `/api/calendar/ics?${params.toString()}`;
    setLastIcsDownloadUrl(serverUrl);
    handleOpenOrShareIcs(
      serverUrl,
      `Sourashtra_Menu_${day.isoDate || day.dayName}.ics`,
      `Sourashtra Menu (${day.dayName})`,
      `Breakfast: ${day.breakfast?.mainDishTitle || ''}\nLunch: ${day.lunch?.mainDishTitle || ''}\nEvening Snacks: ${day.eveningSnack?.mainDishTitle || ''}\nDinner: ${day.dinner?.mainDishTitle || ''}`
    );
  };

  const handleLaunchCalendarSync = (day: DayMealPlan, type: 'google' | 'device') => {
    if (type === 'google') {
      const gcalUrl = buildGoogleCalendarDayUrl(day);
      window.open(gcalUrl, '_blank', 'noopener,noreferrer');
      setCalendarSyncStatus('google_opened');
      return;
    }

    if (type === 'device') {
      const mealLines: string[] = [];
      if (day.breakfast) mealLines.push(`🌅 Breakfast: ${day.breakfast.mainDishTitle} + ${day.breakfast.pairedWithTitle}`);
      if (day.lunch) mealLines.push(`☀️ Lunch: ${day.lunch.mainDishTitle} + ${day.lunch.pairedWithTitle}`);
      if (day.eveningSnack) mealLines.push(`☕ Evening Snacks: ${day.eveningSnack.mainDishTitle} + ${day.eveningSnack.pairedWithTitle}`);
      if (day.dinner) mealLines.push(`🌙 Dinner: ${day.dinner.mainDishTitle} + ${day.dinner.pairedWithTitle}`);
      const descText = mealLines.join('\n');
      const titleText = `🍲 Sourashtra Menu (${day.dayName})`;

      const startIso = day.isoDate ? `${day.isoDate}T08:00:00` : new Date().toISOString();
      const endIso = day.isoDate ? `${day.isoDate}T21:00:00` : new Date().toISOString();
      const startTimeMs = new Date(startIso).getTime() || Date.now();
      const endTimeMs = new Date(endIso).getTime() || (Date.now() + 12 * 3600 * 1000);

      // 1. If running inside the Android App (AAB / APK) with AndroidCalendarBridge:
      if (
        typeof window !== 'undefined' &&
        (window as unknown as { AndroidCalendarBridge?: { openCalendarEvent?: (t: string, d: string, s: number, e: number) => boolean } })
          .AndroidCalendarBridge?.openCalendarEvent
      ) {
        try {
          const bridge = (window as unknown as { AndroidCalendarBridge: { openCalendarEvent: (t: string, d: string, s: number, e: number) => boolean } }).AndroidCalendarBridge;
          bridge.openCalendarEvent(titleText, descText, startTimeMs, endTimeMs);
          setCalendarSyncStatus('sent');
          return;
        } catch (_) {}
      }

      // 2. Trigger real HTTP .ics download / share for Android / iOS / Desktop:
      handleDownloadDayIcs(day);
      setCalendarSyncStatus('sent');
    }
  };

  const handleDownloadIcsCalendar = () => {
    let url = '/api/calendar/ics?type=week';
    try {
      const daysPayload = weeklyPlan.map((d) => ({
        dayName: d.dayName,
        isoDate: d.isoDate,
        breakfast: {
          mainDishTitle: d.breakfast?.mainDishTitle,
          pairedWithTitle: d.breakfast?.pairedWithTitle,
          pairingTraditionNote: d.breakfast?.pairingTraditionNote,
          youtubeUrl: d.breakfast?.primaryRecipe?.youtubeUrl
        },
        lunch: {
          mainDishTitle: d.lunch?.mainDishTitle,
          pairedWithTitle: d.lunch?.pairedWithTitle,
          pairingTraditionNote: d.lunch?.pairingTraditionNote,
          youtubeUrl: d.lunch?.primaryRecipe?.youtubeUrl
        },
        dinner: {
          mainDishTitle: d.dinner?.mainDishTitle,
          pairedWithTitle: d.dinner?.pairedWithTitle,
          pairingTraditionNote: d.dinner?.pairingTraditionNote,
          youtubeUrl: d.dinner?.primaryRecipe?.youtubeUrl
        }
      }));
      const json = JSON.stringify(daysPayload);
      const b64 = btoa(unescape(encodeURIComponent(json)));
      url += `&plan=${encodeURIComponent(b64)}`;
    } catch (_) {}

    handleOpenOrShareIcs(
      url,
      'Sourashtra_7Day_Meal_Plan.ics',
      '7-Day Sourashtra Meal Plan Calendar',
      'Full 7-day breakfast, lunch and dinner meal schedule.'
    );
  };

  const handlePrintPlan = () => {
    // 1. If running inside Android WebView with native PrintBridge
    if (
      typeof window !== 'undefined' &&
      (window as unknown as { AndroidPrintBridge?: { print?: (docName: string) => boolean } })
        .AndroidPrintBridge?.print
    ) {
      try {
        const bridge = (window as unknown as { AndroidPrintBridge: { print: (docName: string) => boolean } }).AndroidPrintBridge;
        const res = bridge.print('Sourashtra Chef 7-Day Meal Plan');
        if (res) return;
      } catch (_) {}
    }

    // 2. On desktop, trigger native window.print()
    const isMobile = typeof window !== 'undefined' && (window.innerWidth < 768 || /Android|iPhone|iPad/i.test(navigator.userAgent));
    if (!isMobile) {
      window.print();
      return;
    }

    // 3. On mobile phone (Galaxy Flip 5 / Android / iOS):
    // Open dedicated mobile print & export preview modal with 1-tap Print / Save PDF and Copy Checklist!
    setShowMobilePrintModal(true);
  };

  const handleCopyFullPlan = async () => {
    const lines: string[] = [
      `🍲 ${t.printPlanHeader || '7-Day Sourashtra Meal Plan'}`,
      '===================================='
    ];

    for (const d of weeklyPlan) {
      lines.push(`\n🗓️ ${formatDayName(d.dayName, language)} (${formatDateLabel(d.dateLabel, language)})`);
      if (d.breakfast) {
        lines.push(`  🌅 Breakfast: ${d.breakfast.mainDishTitle} + ${d.breakfast.pairedWithTitle}`);
      }
      if (d.lunch) {
        lines.push(`  ☀️ Lunch: ${d.lunch.mainDishTitle} + ${d.lunch.pairedWithTitle}`);
      }
      if (d.dinner) {
        lines.push(`  🌙 Dinner: ${d.dinner.mainDishTitle} + ${d.dinner.pairedWithTitle}`);
      }
    }

    if (weeklyShoppingAnalysis && weeklyShoppingAnalysis.toPurchase.length > 0) {
      lines.push('\n🛒 WEEKLY GROCERY CHECKLIST (TO BUY):');
      lines.push('------------------------------------');
      for (const item of weeklyShoppingAnalysis.toPurchase) {
        lines.push(`  ☐ ${formatItemName(item.item, language)}${item.quantity ? ` (${item.quantity})` : ''}`);
      }
    }

    const fullText = lines.join('\n');

    if (
      typeof window !== 'undefined' &&
      (window as unknown as { AndroidShareBridge?: { shareText?: (t: string, text: string) => boolean } })
        .AndroidShareBridge?.shareText
    ) {
      try {
        const ok = (window as unknown as { AndroidShareBridge: { shareText: (t: string, text: string) => boolean } }).AndroidShareBridge.shareText(t.printPlanHeader || '7-Day Sourashtra Meal Plan', fullText);
        if (ok) {
          showToast(t.copyPlanSuccess || '✓ 7-Day Plan & Grocery List ready to share!');
          return;
        }
      } catch (_) {}
    }

    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: t.printPlanHeader || '7-Day Sourashtra Meal Plan',
          text: fullText
        });
        showToast(t.copyPlanSuccess || '✓ 7-Day Plan & Grocery List ready to share!');
        return;
      } catch (err: unknown) {
        if (err instanceof Error && err.name === 'AbortError') {
          return;
        }
      }
    }

    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(fullText).then(() => {
        showToast(t.copyPlanSuccess || '✓ 7-Day Plan & Grocery List copied to clipboard!');
      }).catch(() => {
        showToast('✓ 7-Day Plan text ready');
      });
    } else {
      showToast('✓ 7-Day Plan text ready');
    }
  };

  const handleDownloadOfflinePlan = () => {
    try {
      showToast('⏳ Generating offline meal plan document...');
      const rows = weeklyPlan.map(d => `
        <tr style="border-bottom: 1px solid #e2d9cd;">
          <td style="padding: 10px; font-weight: bold; background: #faf4e8; vertical-align: top;">${d.dayName}<br><span style="font-size: 0.8rem; color: #5c4d42; font-weight: normal;">${d.dateLabel}</span></td>
          <td style="padding: 10px; vertical-align: top;">🍽️ ${safeString(d.breakfast?.mainDishTitle)}${d.breakfast?.pairedWithTitle ? `<br><span style="color:#245961; font-size:0.85rem;">+ ${safeString(d.breakfast?.pairedWithTitle)}</span>` : ''}</td>
          <td style="padding: 10px; vertical-align: top;">🍽️ ${safeString(d.lunch?.mainDishTitle)}${d.lunch?.pairedWithTitle ? `<br><span style="color:#245961; font-size:0.85rem;">+ ${safeString(d.lunch?.pairedWithTitle)}</span>` : ''}</td>
          <td style="padding: 10px; vertical-align: top;">🍽️ ${safeString(d.dinner?.mainDishTitle)}${d.dinner?.pairedWithTitle ? `<br><span style="color:#245961; font-size:0.85rem;">+ ${safeString(d.dinner?.pairedWithTitle)}</span>` : ''}</td>
        </tr>
      `).join('');

      const groceryList = weeklyShoppingAnalysis && weeklyShoppingAnalysis.toPurchase.length > 0
        ? `<div style="margin-top: 24px; padding: 16px; background: #faf4e8; border-radius: 8px; border: 1.5px solid #245961;">
             <h3 style="margin-top: 0; color: #245961; font-size: 1.05rem;">🛒 Weekly Grocery Checklist (${weeklyShoppingAnalysis.toPurchase.length} items to buy)</h3>
             <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 8px;">
               ${weeklyShoppingAnalysis.toPurchase.map(i => `<div style="background: #fff; padding: 6px 10px; border-radius: 6px; border: 1px solid #d5c8b7; font-size: 0.88rem;">☐ <strong>${formatItemName(i.item, language)}</strong> ${i.quantity ? `<span style="color:#5c4d42;">(${i.quantity})</span>` : ''}</div>`).join('')}
             </div>
           </div>`
        : '';

      const htmlContent = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Sourashtra Chef - 7-Day Meal Plan & Grocery Checklist</title>
<style>
body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #fffdf6; color: #1f1a17; padding: 18px; line-height: 1.5; margin: 0; }
h1 { color: #245961; margin: 0 0 4px 0; font-size: 1.35rem; }
p { color: #5c4d42; margin: 0 0 16px 0; font-size: 0.9rem; }
table { width: 100%; border-collapse: collapse; background: #ffffff; border: 1.5px solid #245961; border-radius: 8px; overflow: hidden; }
th { background: #245961; color: #ffffff; text-align: left; padding: 10px; font-size: 0.85rem; font-weight: 600; }
@media print { body { padding: 0; } }
</style>
</head>
<body>
<h1>🍲 Sourashtra Chef — 7-Day Meal Plan</h1>
<p>Traditional Madurai Sourashtra Breakfast, Lunch & Dinner with Paired Combinations</p>
<table>
<thead><tr><th style="width: 18%;">Day</th><th style="width: 27%;">🌅 Breakfast</th><th style="width: 27%;">☀️ Lunch</th><th style="width: 28%;">🌙 Dinner</th></tr></thead>
<tbody>${rows}</tbody>
</table>
${groceryList}
</body>
</html>`;

      const filename = `Sourashtra_7Day_Meal_Plan_${new Date().toISOString().slice(0, 10)}.html`;
      const isNativeAndroidWebView =
        typeof window !== 'undefined' &&
        Boolean(
          (window as unknown as { AndroidShareBridge?: unknown; AndroidPrintBridge?: unknown }).AndroidShareBridge ||
          (window as unknown as { AndroidPrintBridge?: unknown }).AndroidPrintBridge
        );

      if (isNativeAndroidWebView || /Android/i.test(navigator.userAgent)) {
        const form = document.createElement('form');
        form.method = 'POST';
        form.action = '/api/recipes/offline-html';
        form.style.display = 'none';

        const htmlInput = document.createElement('input');
        htmlInput.type = 'hidden';
        htmlInput.name = 'html';
        htmlInput.value = htmlContent;
        form.appendChild(htmlInput);

        const nameInput = document.createElement('input');
        nameInput.type = 'hidden';
        nameInput.name = 'filename';
        nameInput.value = filename;
        form.appendChild(nameInput);

        document.body.appendChild(form);
        form.submit();
        setTimeout(() => {
          if (form.parentNode) form.parentNode.removeChild(form);
        }, 2000);
        showToast('✓ Downloading offline meal plan to Downloads folder!');
        return;
      }

      const blob = new Blob([htmlContent], { type: 'text/html;charset=utf-8' });
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(blobUrl), 10000);
      showToast('✓ Saved offline meal plan to Downloads folder!');
    } catch (_) {
      showToast('Could not save offline plan.');
    }
  };

  // Canonical culinary synonym mapping for rich, resilient Sourashtra search
  const SOURASHTRA_SEARCH_SYNONYMS: Record<string, string[]> = useMemo(() => ({
    // Tiffin & Breakfast
    dosa: ['diido', 'dosa', 'dosai', 'thosai', 'தோசை', 'phalar', 'appam'],
    dosai: ['diido', 'dosa', 'dosai', 'thosai', 'தோசை', 'phalar'],
    diido: ['dosa', 'dosai', 'diido', 'தோசை', 'phalar'],
    தோசை: ['dosa', 'dosai', 'diido', 'தோசை'],
    idli: ['phalar', 'idli', 'idly', 'இட்லி', 'batter'],
    idly: ['phalar', 'idli', 'idly', 'இட்லி'],
    phalar: ['idli', 'phalar', 'இட்லி', 'dosa'],
    இட்லி: ['idli', 'phalar', 'idly', 'இட்லி'],
    appam: ['appam', 'loni', 'அப்பம்'],
    அப்பம்: ['appam', 'loni', 'அப்பம்'],
    poori: ['poori', 'puri', 'பூரி', 'lovule'],
    puri: ['poori', 'puri', 'பூரி', 'lovule'],
    பூரி: ['poori', 'puri', 'பூரி'],
    vadai: ['vadai', 'vada', 'bhairi', 'வடை', 'பைரி', 'pakoda', 'bonda'],
    vada: ['vadai', 'vada', 'bhairi', 'வடை', 'பைரி'],
    bhairi: ['bhairi', 'bhaeri', 'vadai', 'vada', 'பைரி'],
    வடை: ['vadai', 'vada', 'bhairi', 'வடை', 'பைரி'],
    upma: ['upma', 'uppuma', 'kichadi', 'உப்மா', 'கிச்சடி', 'semiya'],
    கிச்சடி: ['kichadi', 'upma', 'கிச்சடி'],

    // Gravies, Curries & Stews
    ounty: ['ounty', 'avundi', 'avunti', 'ownty', 'அவுண்டி', 'அவ்வுண்டி', 'gravy', 'curry'],
    avundi: ['ounty', 'avundi', 'அவுண்டி'],
    அவுண்டி: ['ounty', 'avundi', 'அவுண்டி', 'அவ்வுண்டி'],
    kolkar: ['kolkar', 'kolkhaar', 'கொல்கார்', 'kulambu', 'kozhambu', 'kuzhambu', 'குழம்பு'],
    kulambu: ['kolkar', 'kulambu', 'kozhambu', 'kuzhambu', 'குழம்பு', 'curry'],
    kozhambu: ['kolkar', 'kulambu', 'kozhambu', 'kuzhambu', 'குழம்பு'],
    kuzhambu: ['kolkar', 'kulambu', 'kozhambu', 'kuzhambu', 'குழம்பு'],
    குழம்பு: ['kolkar', 'kulambu', 'kozhambu', 'kuzhambu', 'குழம்பு', 'ounty'],
    curry: ['curry', 'gravy', 'kolkar', 'ounty', 'ambat', 'pitla', 'குழம்பு'],
    gravy: ['gravy', 'curry', 'kolkar', 'ounty', 'ambat', 'pitla'],
    sambar: ['sambar', 'sambhar', 'sambaar', 'சாம்பார்', 'bela'],
    sambhar: ['sambar', 'sambhar', 'சாம்பார்'],
    சாம்பார்: ['sambar', 'sambhar', 'சாம்பார்'],
    ambat: ['ambat', 'ambath', 'அம்பட்', 'curry', 'stew'],
    அம்பட்: ['ambat', 'அம்பட்'],
    pitla: ['pitla', 'pithla', 'பிட்லா'],
    பிட்லா: ['pitla', 'பிட்லா'],

    // Chutneys & Mashes
    chutney: ['chutney', 'chutni', 'budith', 'losto', 'thuvaiyal', 'thovaiyal', 'thokku', 'சட்னி', 'துவையல்'],
    chutni: ['chutney', 'chutni', 'budith', 'losto', 'சட்னி'],
    சட்னி: ['chutney', 'chutni', 'budith', 'losto', 'சட்னி'],
    budith: ['budith', 'budeeth', 'புடித்', 'chutney', 'masiyal', 'smash', 'thokku', 'brinjal', 'vangi'],
    புடித்: ['budith', 'புடித்', 'chutney'],
    losto: ['losto', 'losuto', 'லொஸ்தோ', 'லோஸ்டோ', 'chutney', 'thuvaiyal'],
    polte: ['polte', 'பொல்தே', 'masiyal', 'keerai', 'greens'],

    // Rasam & Broths
    rasam: ['rasam', 'pilchar', 'charu', 'chaaru', 'ரசம்', 'சாரூ', 'பில்கார்'],
    pilchar: ['pilchar', 'pulchar', 'rasam', 'charu', 'பில்கார்', 'ரசம்'],
    charu: ['charu', 'chaaru', 'rasam', 'pilchar', 'சாரூ', 'ரசம்'],
    ரசம்: ['rasam', 'pilchar', 'charu', 'ரசம்', 'சாரூ'],

    // Rice Varieties
    rice: ['rice', 'bhaath', 'sadam', 'சோறு', 'சாதம்', 'பாத்', 'pongal'],
    bhaath: ['bhaath', 'bath', 'baath', 'rice', 'பாத்', 'சாதம்'],
    pongal: ['pongal', 'mudha', 'பொங்கல்', 'ven pongal'],
    பொங்கல்: ['pongal', 'mudha', 'பொங்கல்'],
    biryani: ['biryani', 'briyani', 'pulao', 'pulav', 'kuska', 'பிரியாணி'],
    பிரியாணி: ['biryani', 'briyani', 'பிரியாணி'],

    // Produce & Ingredients
    tomato: ['tomato', 'thakkali', 'takkali', 'தக்காளி'],
    thakkali: ['tomato', 'thakkali', 'takkali', 'தக்காளி'],
    தக்காளி: ['tomato', 'thakkali', 'தக்காளி'],
    onion: ['onion', 'kando', 'kandha', 'chinna vengayam', 'vengayam', 'வெங்காயம்', 'கந்தா'],
    kando: ['onion', 'kando', 'kandha', 'வெங்காயம்'],
    vengayam: ['onion', 'vengayam', 'வெங்காயம்'],
    வெங்காயம்: ['onion', 'vengayam', 'வெங்காயம்'],
    potato: ['potato', 'batata', 'urulaikilangu', 'urulai', 'aloo', 'உருளைக்கிழங்கு', 'படாடா'],
    batata: ['potato', 'batata', 'உருளைக்கிழங்கு'],
    urulai: ['potato', 'urulaikilangu', 'urulai', 'உருளைக்கிழங்கு'],
    உருளைக்கிழங்கு: ['potato', 'batata', 'உருளைக்கிழங்கு'],
    brinjal: ['brinjal', 'vangi', 'eggplant', 'kathirikai', 'baingan', 'கத்திரிக்காய்', 'வாங்கி', 'budith'],
    vangi: ['brinjal', 'vangi', 'eggplant', 'kathirikai', 'வாங்கி', 'கத்திரிக்காய்', 'budith'],
    eggplant: ['brinjal', 'vangi', 'eggplant', 'கத்திரிக்காய்', 'வாங்கி'],
    kathirikai: ['brinjal', 'vangi', 'kathirikai', 'கத்திரிக்காய்', 'வாங்கி'],
    கத்திரிக்காய்: ['brinjal', 'vangi', 'kathirikai', 'கத்திரிக்காய்'],
    வாங்கி: ['brinjal', 'vangi', 'வாங்கி', 'கத்திரிக்காய்'],
    garlic: ['garlic', 'losan', 'poondu', 'பூண்டு', 'லோசன்'],
    losan: ['garlic', 'losan', 'பூண்டு'],
    poondu: ['garlic', 'poondu', 'பூண்டு'],
    பூண்டு: ['garlic', 'poondu', 'பூண்டு', 'losan'],
    ginger: ['ginger', 'alla', 'allam', 'inji', 'இஞ்சி', 'அல்லா'],
    alla: ['ginger', 'alla', 'inji', 'இஞ்சி'],
    inji: ['ginger', 'inji', 'இஞ்சி'],
    இஞ்சி: ['ginger', 'inji', 'இஞ்சி'],
    drumstick: ['drumstick', 'sevvakailo', 'sevvakai', 'sengu', 'murungakkai', 'முருங்கைக்காய்', 'செங்கு'],
    sevvakailo: ['drumstick', 'sevvakailo', 'sevvakai', 'sengu', 'murungakkai', 'முருங்கைக்காய்'],
    sengu: ['drumstick', 'sevvakailo', 'sengu', 'murungakkai', 'செங்கு'],
    curd: ['curd', 'dheim', 'dhi', 'yogurt', 'buttermilk', 'taak', 'more', 'மோர்', 'தயிர்'],
    dheim: ['curd', 'dheim', 'buttermilk', 'மோர்', 'தயிர்'],
    மோர்: ['curd', 'dheim', 'buttermilk', 'மோர்', 'தயிர்'],
    தயிர்: ['curd', 'dheim', 'தயிர்'],
    coconut: ['coconut', 'nalar', 'thengai', 'தேங்காய்', 'நளர்'],
    nalar: ['coconut', 'nalar', 'thengai', 'நளர்'],
    தேங்காய்: ['coconut', 'thengai', 'தேங்காய்'],
    mint: ['mint', 'pudina', 'புதினா'],
    pudina: ['mint', 'pudina', 'புதினா'],
    புதினா: ['mint', 'pudina', 'புதினா'],
    coriander: ['coriander', 'kothmir', 'kothamalli', 'கொத்தமல்லி'],
    greens: ['greens', 'keerai', 'bhajji', 'polte', 'கீரை'],
    keerai: ['greens', 'keerai', 'bhajji', 'polte', 'கீரை'],
    கீரை: ['greens', 'keerai', 'கீரை'],
    tamarind: ['tamarind', 'amli', 'puli', 'புளி'],
    puli: ['tamarind', 'puli', 'புளி'],
    புளி: ['tamarind', 'puli', 'புளி'],
    lemon: ['lemon', 'limbu', 'elumichai', 'எலுமிச்சை'],

    // Non-Veg
    mutton: ['mutton', 'chaino', 'mansa', 'kari', 'meat', 'மட்டன்', 'கறி', 'சைனோ'],
    chaino: ['mutton', 'chaino', 'mansa', 'மட்டன்', 'கறி'],
    மட்டன்: ['mutton', 'chaino', 'மட்டன்', 'கறி'],
    chicken: ['chicken', 'koli', 'kudi', 'kozhi', 'சிக்கன்', 'கோழி', 'கோலி'],
    koli: ['chicken', 'koli', 'கோழி', 'சிக்கன்'],
    கோழி: ['chicken', 'koli', 'கோழி', 'சிக்கன்'],
    சிக்கன்: ['chicken', 'koli', 'சிக்கன்', 'கோழி'],
    fish: ['fish', 'meen', 'koddi', 'karuvadu', 'மீன்'],
    meen: ['fish', 'meen', 'மீன்'],
    மீன்: ['fish', 'meen', 'மீன்'],
    egg: ['egg', 'eggs', 'anda', 'muttai', 'முட்டை', 'அண்டா'],
    muttai: ['egg', 'muttai', 'முட்டை'],
    anda: ['egg', 'anda', 'muttai', 'முட்டை'],
    முட்டை: ['egg', 'muttai', 'முட்டை'],

    // Sweets & Desserts
    sweet: ['sweet', 'halwa', 'laddu', 'kesari', 'payasam', 'gullu', 'இனிப்பு'],
    halwa: ['halwa', 'அல்வா'],
    laddu: ['laddu', 'boondi', 'லட்டு'],
    kesari: ['kesari', 'கேசரி'],
    payasam: ['payasam', 'kheer', 'paes', 'பாயாசம்'],
    bhurko: ['bhurko', 'burko', 'masala', 'podi', 'powder', 'மசாலா', 'பொடி']
  }), []);

  const getRecipeSearchHaystack = (r: Recipe): string => {
    const enTitle = (r.title || '').toLowerCase();
    const taTitle = formatDishTitle(r.title, 'Tamil').toLowerCase();
    const enCategory = (r.category || '').toLowerCase();
    const taCategory = formatRecipeCategory(r.category || '', 'Tamil').toLowerCase();
    const author = (r.sourceAttribution || '').toLowerCase();
    const frIngredients = (r.fridgeIngredientsUsed || []).join(' ').toLowerCase();
    const paIngredients = (r.pantryAdditives || []).join(' ').toLowerCase();
    const missing = (r.missingIngredients || []).join(' ').toLowerCase();
    return `${enTitle} ${taTitle} ${enCategory} ${taCategory} ${author} ${frIngredients} ${paIngredients} ${missing}`;
  };

  const isRecipeMatch = (haystack: string, queryWords: string[]): boolean => {
    if (queryWords.length === 0) return true;
    return queryWords.every((word) => {
      const syns = SOURASHTRA_SEARCH_SYNONYMS[word] || [];
      const terms = [word, ...syns];
      return terms.some((term) => haystack.includes(term));
    });
  };

  const dietVisibleRecipes = useMemo(
    () => (dietPreference === 'veg' ? recipes.filter((r) => !isNonVegRecipe(r)) : recipes),
    [recipes, dietPreference]
  );

  const categoryList = useMemo(() => {
    const rawQ = searchQuery.trim().toLowerCase();
    const queryWords = rawQ ? rawQ.split(/[\s,+/–-]+/).map((w) => w.trim()).filter((w) => w.length > 0) : [];

    const baseList = queryWords.length > 0
      ? dietVisibleRecipes.filter((r) => isRecipeMatch(getRecipeSearchHaystack(r), queryWords))
      : dietVisibleRecipes;

    const counts: Record<string, number> = { All: baseList.length };
    for (const r of baseList) {
      const cat = r.category || 'Other';
      counts[cat] = (counts[cat] || 0) + 1;
    }
    return Object.entries(counts);
  }, [dietVisibleRecipes, searchQuery, SOURASHTRA_SEARCH_SYNONYMS]);

  const filteredRecipes = useMemo(() => {
    const rawQ = searchQuery.trim().toLowerCase();
    const queryWords = rawQ ? rawQ.split(/[\s,+/–-]+/).map((w) => w.trim()).filter((w) => w.length > 0) : [];

    if (queryWords.length === 0) {
      if (selectedCategory === 'All') return dietVisibleRecipes;
      return dietVisibleRecipes.filter((r) => r.category === selectedCategory);
    }

    const matchesQuery = (r: Recipe) => isRecipeMatch(getRecipeSearchHaystack(r), queryWords);

    if (selectedCategory !== 'All') {
      const inCat = dietVisibleRecipes.filter((r) => r.category === selectedCategory && matchesQuery(r));
      return inCat;
    }

    return dietVisibleRecipes.filter(matchesQuery);
  }, [dietVisibleRecipes, selectedCategory, searchQuery, SOURASHTRA_SEARCH_SYNONYMS]);

  const displayedRecipes = useMemo(
    () => filteredRecipes.slice(0, visibleCount),
    [filteredRecipes, visibleCount]
  );

  const getDifficultyClass = (diff?: string) => {
    const d = safeString(diff).toLowerCase();
    if (d.includes('easy') || d.includes('suluva') || d.includes('எளிது')) return 'easy';
    if (d.includes('hard') || d.includes('kastam') || d.includes('கடினம்')) return 'hard';
    return 'medium';
  };

  const t = UI_TRANSLATIONS[language] || UI_TRANSLATIONS.English;

  // Currently displayed recipe inside the 7-Day Planner Popup Modal
  const modalRecipe: Recipe | undefined = useMemo(() => {
    if (!activePlannerModal) return undefined;
    if (activePlannerModal.activeTab === 'paired' && activePlannerModal.combo.secondaryRecipe) {
      return activePlannerModal.combo.secondaryRecipe;
    }
    return activePlannerModal.combo.primaryRecipe;
  }, [activePlannerModal]);

  return (
    <div className="recipes-container">
      <header className="dashboard-header flex-header">
        <div>
          <h1 className="page-title">
            🍲 {t.recipesTitle}{recipes.length > 0 ? ` (${recipes.length} ${t.dishCountLabel})` : ''}
          </h1>
          <p className="page-subtitle">
            {isAuthenticated ? t.recipesPageSubtitle : t.publicRecipesPageSubtitle}
          </p>
        </div>
      </header>

      {isAuthenticated && <div className="recipe-view-tabs" role="tablist" aria-label="Recipe sections">
        <button
          type="button"
          role="tab"
          aria-selected={activeRecipesTab === 'planner'}
          className={`recipe-view-tab ${activeRecipesTab === 'planner' ? 'active' : ''}`}
          onClick={() => setActiveRecipesTab('planner')}
        >
          📅 {t.plannerTab}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeRecipesTab === 'shopping'}
          className={`recipe-view-tab ${activeRecipesTab === 'shopping' ? 'active' : ''}`}
          onClick={() => setActiveRecipesTab('shopping')}
        >
          🛒 {t.shoppingTab}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeRecipesTab === 'recipes'}
          className={`recipe-view-tab ${activeRecipesTab === 'recipes' ? 'active' : ''}`}
          onClick={() => setActiveRecipesTab('recipes')}
        >
          🍲 {t.recipesTab}
        </button>
      </div>}
      {/* =====================================================================
          RECIPE VIEWER MODAL (OPENS WHEN ANY DISH IN THE 7-DAY PLANNER IS CLICKED,
          AND RETURNS DIRECTLY BACK TO THE 7-DAY PLANNER WHEN CLOSED)
          ===================================================================== */}
      {activePlannerModal && modalRecipe && (
        <div
          className="planner-recipe-modal-backdrop"
          onClick={closePlannerModal}
        >
          <div
            ref={modalScrollRef}
            className="planner-recipe-modal"
            onClick={(e) => e.stopPropagation()}
            onScroll={(e) => {
              const target = e.currentTarget;
              if (target.scrollTop > 45) {
                if (!modalScrolled) setModalScrolled(true);
              } else {
                if (modalScrolled) setModalScrolled(false);
              }
            }}
          >
            <div className="modal-recipe-image-hero">
              <img
                src={getRecipeImageUrl(modalRecipe)}
                alt={safeString(modalRecipe?.title)}
                className="modal-recipe-img"
              />
              {/* Left-edge vertical pull-out dock (keeps right scrollbar clear & saves vertical space) */}
              <div className="modal-side-pullout-dock" aria-label="Recipe Quick Info and Links">
                <div className="modal-pullout-item">
                  <button
                    type="button"
                    className={`modal-pullout-tab ${showModalMetaPullout ? 'active' : ''}`}
                    onClick={() => setShowModalMetaPullout((prev) => !prev)}
                    aria-expanded={showModalMetaPullout}
                    title={language === 'Tamil' ? 'நாள் & சமையல் நிலை' : 'Schedule & Difficulty'}
                    aria-label={language === 'Tamil' ? 'நாள் & சமையல் நிலை' : 'Schedule & Difficulty'}
                  >
                    {activePlannerModal.isCatalogView || !activePlannerModal.dayName ? '📖' : '📅'}
                  </button>
                  {showModalMetaPullout && (
                    <div className="modal-pullout-drawer">
                      <span className="pullout-chip">
                        {activePlannerModal.isCatalogView || !activePlannerModal.dayName
                          ? (language === 'Tamil' ? 'சமையல் குறிப்பு' : 'Recipe Details')
                          : `${formatDayName(activePlannerModal.dayName, language)} • ${activePlannerModal.slotLabel}`}
                      </span>
                      <span className={`pullout-chip diff-${getDifficultyClass(modalRecipe.difficulty)}`}>
                        {getDifficultyClass(modalRecipe.difficulty) === 'easy' ? '🟢' : getDifficultyClass(modalRecipe.difficulty) === 'medium' ? '🟡' : '🔴'} {safeString(modalRecipe.difficulty || 'Easy')}
                      </span>
                    </div>
                  )}
                </div>
                {modalRecipe.youtubeUrl && (
                  <a
                    href={modalRecipe.youtubeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="modal-pullout-tab modal-pullout-yt"
                    title={language === 'Tamil' ? 'காணொளியைக் காண்க' : 'Watch Video'}
                    aria-label={language === 'Tamil' ? 'காணொளியைக் காண்க' : 'Watch Video'}
                  >
                    ▶️
                  </a>
                )}
              </div>
              <button
                type="button"
                className="modal-floating-close-btn"
                onClick={closePlannerModal}
                aria-label={language === 'Tamil' ? 'மூடு' : 'Close'}
              >
                ✕
              </button>
            </div>

            {/* Dish Heading immediately after Image */}
            <div className="modal-recipe-title-group">
              <h3 className="modal-recipe-title">
                {formatDishTitle(safeString(modalRecipe.title), language)}
              </h3>
            </div>

            {/* Symmetrical 50/50 Segmented Combo Switcher (only shown when secondary recipe exists) */}
            {activePlannerModal.combo.secondaryRecipe && (
              <div className="modal-segmented-combo-bar" role="tablist" aria-label="Combo Recipe Switcher">
                <button
                  type="button"
                  role="tab"
                  aria-selected={activePlannerModal.activeTab === 'main'}
                  className={`modal-segmented-tab ${activePlannerModal.activeTab === 'main' ? 'active' : ''}`}
                  onClick={() => {
                    setModalScrolled(false);
                    setShowModalMetaPullout(false);
                    setActivePlannerModal({ ...activePlannerModal, activeTab: 'main' });
                    if (modalScrollRef.current) modalScrollRef.current.scrollTop = 0;
                  }}
                  title={formatDishTitle(safeString(activePlannerModal.combo.mainDishTitle), language)}
                >
                  🍽️ <span className="tab-label-prefix">{language === 'Tamil' ? 'முக்கிய:' : 'Main:'}</span> <span className="tab-dish-name">{formatDishTitle(safeString(activePlannerModal.combo.mainDishTitle), language)}</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activePlannerModal.activeTab === 'paired'}
                  className={`modal-segmented-tab ${activePlannerModal.activeTab === 'paired' ? 'active' : ''}`}
                  onClick={() => {
                    setModalScrolled(false);
                    setShowModalMetaPullout(false);
                    setActivePlannerModal({ ...activePlannerModal, activeTab: 'paired' });
                    if (modalScrollRef.current) modalScrollRef.current.scrollTop = 0;
                  }}
                  title={formatDishTitle(safeString(activePlannerModal.combo.pairedWithTitle), language)}
                >
                  🥣 <span className="tab-label-prefix">{language === 'Tamil' ? 'துணை:' : 'Side:'}</span> <span className="tab-dish-name">{formatDishTitle(safeString(activePlannerModal.combo.pairedWithTitle), language)}</span>
                </button>
              </div>
            )}

            {/* 🍽️ Fresh Prep Plate • Ingredients at a Glance */}
            {(() => {
              const plateItems = buildPrepPlateItems(modalRecipe);
              const stepCount = Array.isArray(modalRecipe.steps) ? modalRecipe.steps.length : 0;
              const totalWeight = Array.isArray(modalRecipe.ingredientsBreakdown)
                ? modalRecipe.ingredientsBreakdown.reduce((sum, item) => sum + (Number(item?.weightGrams) || 100), 0)
                : 0;
              const totalKcal = modalRecipe.totalCalories || (Array.isArray(modalRecipe.ingredientsBreakdown)
                ? modalRecipe.ingredientsBreakdown.reduce((sum, item) => sum + (Number(item?.calories) || 50), 0)
                : 0);
              const hasNutrition = Array.isArray(modalRecipe.ingredientsBreakdown) && modalRecipe.ingredientsBreakdown.length > 0;
              const hasSecret = Boolean(modalRecipe.bhurkoNote);

              return (
                <>
                  {/* 🧭 Quick Jump / Recipe Content Overview Bar */}
                  <div className="modal-recipe-quick-nav">
                    <div className="quick-nav-header">
                      <span className="quick-nav-title">
                        🧭 {language === 'Tamil' ? 'பிரிவுகள் & விவரங்கள்:' : 'Recipe Contents:'}
                      </span>
                      <span className="quick-nav-hint">
                        {language === 'Tamil' ? '👇 செய்முறை காண கீழே உருட்டவும் அல்லது தட்டவும்' : '👇 Scroll down or tap to jump'}
                      </span>
                    </div>
                    <div className="quick-nav-pills-row">
                      <button
                        type="button"
                        className="quick-nav-pill pill-ingredients"
                        onClick={() => scrollToModalSection('modal-section-ingredients')}
                        title={language === 'Tamil' ? 'பொருட்கள் பகுதிக்குச் செல்' : 'Jump to Ingredients'}
                      >
                        🥣 {language === 'Tamil' ? 'பொருட்கள்' : 'Ingredients'} ({plateItems.length})
                      </button>
                      {stepCount > 0 && (
                        <button
                          type="button"
                          className="quick-nav-pill pill-steps"
                          onClick={() => scrollToModalSection('modal-section-steps')}
                          title={language === 'Tamil' ? 'செய்முறை பகுதிக்குச் செல்' : 'Jump to Steps'}
                        >
                          👩‍🍳 {language === 'Tamil' ? 'செய்முறை' : 'Steps'} ({stepCount})
                        </button>
                      )}
                      {hasNutrition && (
                        <button
                          type="button"
                          className="quick-nav-pill pill-nutrition"
                          onClick={() => scrollToModalSection('modal-section-nutrition')}
                          title={language === 'Tamil' ? 'ஊட்டச்சத்து பகுதிக்குச் செல்' : 'Jump to Nutrition'}
                        >
                          ⚖️ {language === 'Tamil' ? 'ஊட்டச்சத்து' : 'Nutrition'}
                        </button>
                      )}
                      {hasSecret && (
                        <button
                          type="button"
                          className="quick-nav-pill pill-secret"
                          onClick={() => scrollToModalSection('modal-section-secret')}
                          title={language === 'Tamil' ? 'சௌராஷ்டிர ரகசியம்' : 'Jump to Sourashtra Secret'}
                        >
                          💡 {language === 'Tamil' ? 'ரகசியம்' : 'Secret'}
                        </button>
                      )}
                    </div>
                  </div>

                  <div id="modal-section-ingredients" className="culinary-prep-plate-container">
                    <div className="prep-plate-header">
                      <div className="prep-plate-title-group">
                        <span className="prep-plate-icon" aria-hidden="true">🍽️</span>
                        <div>
                          <h4 className="prep-plate-title">
                            {language === 'Tamil' ? "சமையல் பொருட்கள் & அளவுகள்" : "Prepped Ingredients & Quantities"}
                          </h4>
                          <p className="prep-plate-subtitle">
                            {language === 'Tamil'
                              ? 'இன்வென்டரி இருப்பும் சமையலுக்கு தேவையான துல்லிய அளவுகளும்'
                              : 'Fresh ingredients and measured pantry items ready for cooking'}
                          </p>
                        </div>
                      </div>
                      <div className="prep-plate-legend">
                        <span className="legend-chip legend-fridge">🫙 {language === 'Tamil' ? 'குளிர்சாதனப் பெட்டி' : 'Fridge'}</span>
                        <span className="legend-chip legend-pantry">🌾 {language === 'Tamil' ? 'அஞ்சறைப் பெட்டி' : 'Pantry'}</span>
                      </div>
                    </div>

                    <div className="ramekin-mise-en-place-board" role="region" aria-label="Mise-en-place ingredients board">
                      <div className="ramekin-grid">
                        {plateItems.map((item, idx) => (
                          <div key={idx} className={`ramekin-item-card source-${item.source} cat-${item.category}`}>
                            <div className="ramekin-bowl-wrap">
                              <span className="plate-qty-hover-pill" title={`Quantity: ${item.quantity}`}>
                                {item.quantity}
                              </span>
                              <div
                                className="chef-ramekin-bowl"
                                style={{ background: item.image ? '#f8fafc' : (item.gradient || item.bg) }}
                                title={`${item.name} (${item.quantity}) - Click to inspect`}
                                aria-label={`${item.name}: ${item.quantity}`}
                                onClick={() => setInspectingIngredient(item.name)}
                              >
                                {item.image ? (
                                  <img
                                    src={item.image}
                                    alt={item.name}
                                    className="ramekin-photo-img"
                                    loading="lazy"
                                  />
                                ) : (
                                  <div className="ramekin-inner-depth">
                                    <span className="ramekin-ingredient-icon" aria-hidden="true">{item.icon}</span>
                                  </div>
                                )}
                              </div>
                            </div>
                            <div className="ramekin-label">
                              <span className="ramekin-name" title={item.name}>
                                {formatItemName(safeString(item.name), language)}
                              </span>
                              <span className={`ramekin-source-tag tag-${item.source}`}>
                                {item.source === 'fridge'
                                  ? (language === 'Tamil' ? '🫙 குளிர்சாதனம்' : '🫙 Fridge')
                                  : (language === 'Tamil' ? '🌾 அஞ்சறை' : '🌾 Pantry')}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Sourashtra Secret */}
                  {modalRecipe.bhurkoNote && (
                    <div id="modal-section-secret" className="bhurko-note-box">
                      <strong>🥣 {language === 'Tamil' ? 'சௌராஷ்டிர ரகசியம்:' : 'Sourashtra Secret:'}</strong> {safeString(modalRecipe.bhurkoNote)}
                    </div>
                  )}

                  {/* ⚖️ Weight & Nutrition Breakdown Table */}
                  <div id="modal-section-nutrition" className="recipe-section nutrition-summary-section">
                    <h4>
                      ⚖️ {language === 'Tamil' ? 'எடை மற்றும் ஊட்டச்சத்து விவரம்' : 'Weight & Nutrition Breakdown'} ({t.approx} {totalKcal > 0 ? totalKcal : 320} {t.kcal})
                    </h4>
                    {Array.isArray(modalRecipe.ingredientsBreakdown) && modalRecipe.ingredientsBreakdown.length > 0 ? (
                      <div className="recipe-nutrition-table-container">
                        <table className="recipe-nutrition-table">
                          <thead>
                            <tr>
                              <th style={{ textAlign: 'left' }}>{t.tableIngredient || (language === 'Tamil' ? 'பொருள்' : 'Ingredient')}</th>
                              <th style={{ textAlign: 'center', width: '28%' }}>{t.tableWeight || (language === 'Tamil' ? 'எடை' : 'Weight')}</th>
                              <th style={{ textAlign: 'right', width: '28%' }}>{t.tableCalories || (language === 'Tamil' ? 'கலோரி' : 'Calories')}</th>
                            </tr>
                          </thead>
                          <tbody>
                            {modalRecipe.ingredientsBreakdown.map((item, i) => (
                              <tr key={i}>
                                <td className="nutrition-col-item">{formatItemName(safeString(item?.name), language)}</td>
                                <td className="nutrition-col-weight">{Number(item?.weightGrams) || 100} g</td>
                                <td className="nutrition-col-cal">{Number(item?.calories) || 50} {t.kcal}</td>
                              </tr>
                            ))}
                          </tbody>
                          <tfoot>
                            <tr className="nutrition-total-row">
                              <td><strong>{t.tableTotal || (language === 'Tamil' ? 'மொத்தம்' : 'Total')}</strong></td>
                              <td className="nutrition-col-weight">
                                <strong>
                                  {totalWeight > 0 ? `${totalWeight} g` : 'Approx. 400 g'}
                                </strong>
                              </td>
                              <td className="nutrition-col-cal">
                                <strong>{totalKcal > 0 ? `${totalKcal} ${t.kcal}` : `320 ${t.kcal}`}</strong>
                              </td>
                            </tr>
                          </tfoot>
                        </table>
                      </div>
                    ) : (
                      <p>{t.noCalorieData || 'No calorie data available.'}</p>
                    )}
                  </div>

                  {/* Step-by-Step Cooking Process */}
                  <div id="modal-section-steps" className="recipe-section">
                    <h4>👩‍🍳 {language === 'Tamil' ? 'பாரம்பரிய சமையல் முறை' : 'Traditional Cooking Process'} ({t.instructions})</h4>
                    <ol className="steps-list">
                      {Array.isArray(modalRecipe.steps) &&
                        modalRecipe.steps.map((step, i) => (
                          <li key={i} className="step-card-item">
                            <span className="step-number-badge">Step {i + 1}</span>
                            <p className="step-card-text">{safeString(step)}</p>
                          </li>
                        ))}
                    </ol>
                  </div>
                </>
              );
            })()}

            {/* Floating Bottom Scroll Cue (Visible when near top to prompt users) */}
            {!modalScrolled && (
              <button
                type="button"
                className="modal-floating-scroll-cue"
                onClick={() => scrollToModalSection('modal-section-ingredients')}
                aria-label={language === 'Tamil' ? 'பொருட்கள் மற்றும் செய்முறை காண கீழே உருட்டவும்' : 'Scroll down for ingredients and instructions'}
              >
                <span className="scroll-cue-arrow">↓</span>
                <span className="scroll-cue-text">
                  {language === 'Tamil'
                    ? 'செய்முறை & பொருட்கள் காண கீழே உருட்டவும்'
                    : 'Scroll down for Prepped Ingredients & Cooking Steps'}
                </span>
                <span className="scroll-cue-arrow">↓</span>
              </button>
            )}

            <div className="modal-bottom-sticky-bar">
              <button
                type="button"
                className="btn-back-planner modal-sticky-close-btn"
                onClick={closePlannerModal}
              >
                ← {language === 'Tamil' ? 'மூடிவிட்டு 7 நாள் உணவுத் திட்டத்திற்குச் செல்' : 'Close & Return to 7-Day Meal Planner'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          AUTHENTIC SOURASHTRA BHURKO (SPICE BLEND) GUIDE MODAL
          ===================================================================== */}
      {showBhurkoModal && (
        <div
          className="planner-recipe-modal-backdrop"
          onClick={closeBhurkoModal}
        >
          <div
            className="planner-recipe-modal bhurko-guide-modal"
            onClick={(e) => e.stopPropagation()}
            style={{ maxWidth: '820px', maxHeight: '90vh', overflowY: 'auto' }}
          >
            <div className="modal-top-bar">
              <div>
                <span className="recipe-category-badge">🥣 {t.bhurkoSpiceGuide || 'Sourashtra Bhurko Guide'}</span>
                <h3 style={{ margin: '8px 0 2px 0', fontSize: '1.25rem', color: 'var(--primary-teal)' }}>
                  {t.bhurkoModalTitle || 'Authentic Sourashtra Bhurko Spice Guide (Homemade Powders)'}
                </h3>
              </div>
              <button
                type="button"
                className="btn-back-planner"
                onClick={closeBhurkoModal}
              >
                ✕ {t.hideBhurkoGuide || 'Close Guide'}
              </button>
            </div>

            <p className="selector-sub" style={{ margin: '4px 0 14px 0', lineHeight: 1.5 }}>
              {t.bhurkoModalSub || 'In Sourashtra kitchens, these foundational sun-dried and roasted spice blends are kept in airtight glass jars and added to gravies (Ounty), broths (Pilchar), and stews (Sambar):'}
            </p>

            <div className="bhurko-modal-grid" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {bhurkoGuide.map((b, idx) => (
                <div key={idx} className="bhurko-card" style={{ padding: '16px', borderRadius: '10px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '8px' }}>
                    <h4 style={{ margin: 0, fontSize: '1.05rem', color: '#78350f' }}>{safeString(b.name)}</h4>
                    <span className="recipe-category-badge">{safeString(b.sourashtraName || 'Bhurko')}</span>
                  </div>

                  <p className="bhurko-used-for" style={{ margin: '8px 0 10px 0', fontWeight: 600 }}>
                    <strong>{t.bhurkoUsedFor || '🍲 Used in:'}</strong> {safeString(b.usedFor)}
                  </p>

                  <div style={{ background: '#fdfbf7', padding: '10px 14px', borderRadius: '8px', border: '1px solid rgba(45, 110, 119, 0.18)', margin: '8px 0' }}>
                    <strong style={{ fontSize: '0.85rem', color: '#245961' }}>
                      {t.bhurkoIngredients || '📋 Ingredients & Exact Proportions:'}
                    </strong>
                    <ul className="bhurko-ing-list" style={{ marginTop: '6px' }}>
                      {Array.isArray(b.ingredients) && b.ingredients.map((ing, i) => (
                        <li key={i}>{safeString(ing)}</li>
                      ))}
                    </ul>
                  </div>

                  <div style={{ margin: '8px 0' }}>
                    <strong style={{ fontSize: '0.85rem', color: '#245961' }}>
                      {t.bhurkoMethod || '👩‍🍳 Traditional Roasting & Grinding Method:'}
                    </strong>
                    <p className="bhurko-prep" style={{ margin: '4px 0 0 0', lineHeight: 1.5 }}>
                      {safeString(b.preparation)}
                    </p>
                  </div>

                  <div className="recipe-source-links" style={{ marginTop: '10px' }}>
                    {b.youtubeUrl && (
                      <a
                        href={b.youtubeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="source-link-btn source-link-yt"
                      >
                        {t.bhurkoWatchVideo || '▶️ Watch Bhurko Preparation Video'}
                      </a>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="modal-bottom-sticky-bar">
              <button
                type="button"
                className="btn-back-planner modal-sticky-close-btn"
                onClick={closeBhurkoModal}
              >
                ✕ {t.hideBhurkoGuide || (language === 'Tamil' ? 'வழிகாட்டியை மூடு' : 'Close Guide')}
              </button>
            </div>
          </div>
        </div>
      )}



      {/* Loading state before auth check */}
      {!authChecked && (
        <div className="recipes-loading glass-pane" style={{ margin: '36px auto', textAlign: 'center', padding: '36px 20px' }}>
          <div className="spinner" style={{ width: '40px', height: '40px', margin: '0 auto 12px' }}></div>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>{t.loadingRecipes}</p>
        </div>
      )}

      {/* =====================================================================
          7-DAY Sourashtra WEEKLY MEAL PLANNER (COMPLETE PAIRED MEALS)
          ===================================================================== */}
      {authChecked && isAuthenticated && activeRecipesTab === 'planner' && weeklyPlan.length > 0 && (
        <section className="weekly-planner-panel glass-pane mb-24">
          {/* First-Time Walkthrough Card (Heuristic #10 - Help & Documentation) */}
          {showWalkthrough && (
            <div className="walkthrough-card glass-pane">
              <div className="walkthrough-header">
                <div className="walkthrough-title-row">
                  <span className="walkthrough-sparkle-icon" aria-hidden="true">✨</span>
                  <h3>{t.walkthroughTitle || 'How Sourashtra Chef Works'}</h3>
                </div>
                <button
                  type="button"
                  className="walkthrough-dismiss-btn"
                  onClick={dismissWalkthrough}
                  aria-label={t.gotIt || 'Got it'}
                >
                  ✕
                </button>
              </div>
              <p className="walkthrough-intro">
                {t.walkthroughIntro || 'Your authentic smart culinary companion in 3 simple steps:'}
              </p>
              <div className="walkthrough-steps-grid">
                <div className="walkthrough-step">
                  <div className="step-badge">1</div>
                  <div className="step-content">
                    <h4>🥗 {t.walkthroughStep1Title || 'Fridge Inventory'}</h4>
                    <p>{t.walkthroughStep1Desc || 'Mark what fresh vegetables, dairy & groceries you have on hand in your kitchen.'}</p>
                  </div>
                </div>
                <div className="walkthrough-step">
                  <div className="step-badge">2</div>
                  <div className="step-content">
                    <h4>📅 {t.walkthroughStep2Title || '7-Day Meal Plan'}</h4>
                    <p>{t.walkthroughStep2Desc || 'Enjoy complete authentic main dishes paired with traditional side dishes.'}</p>
                  </div>
                </div>
                <div className="walkthrough-step">
                  <div className="step-badge">3</div>
                  <div className="step-content">
                    <h4>🛒 {t.walkthroughStep3Title || 'Smart Shopping List'}</h4>
                    <p>{t.walkthroughStep3Desc || 'Missing ingredients are calculated automatically. Check them off as you shop!'}</p>
                  </div>
                </div>
              </div>
              <div className="walkthrough-actions">
                <button
                  type="button"
                  className="btn-walkthrough-confirm"
                  onClick={dismissWalkthrough}
                >
                  ✨ {t.gotIt || 'Got it, let’s cook!'}
                </button>
              </div>
            </div>
          )}

          <div className="planner-top-bar">
            <div>
              <h2>
                📅 {t.plannerTitle}{' '}
                <span style={{ color: '#10b981', fontSize: '0.88em' }}>
                  ({t.sampleSet} #{plannerSeed + 1} • {t.completePairs})
                </span>
              </h2>
              <p className="selector-sub">{t.chooseRecipePrompt}</p>
            </div>
            <div className="planner-actions">
              <div
                role="group"
                aria-label="Dietary preference for 7-day plan"
                className="planner-diet-toggle"
              >
                {([
                  { key: 'veg', label: language === 'Tamil' ? '🥬 சைவம்' : '🥬 Veg' },
                  { key: 'nonveg', label: language === 'Tamil' ? '🍗 அசைவம்' : '🍗 Non-Veg' },
                  { key: 'both', label: language === 'Tamil' ? '🍽️ இரண்டும்' : '🍽️ Both' }
                ] as const).map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => selectDietPreference(opt.key)}
                    className={dietPreference === opt.key ? 'active' : ''}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <div className="planner-icon-bar">
                <button
                  type="button"
                  className={`planner-icon-btn btn-pin-plan ${isWeekPinned ? 'pinned' : ''}`}
                  onClick={(e) => {
                    if (!isWeekPinned) triggerSparklesAtElement(e.currentTarget, 'celebrate');
                    togglePinEntireWeek();
                  }}
                  title={isWeekPinned ? t.planPinned : t.pinAndSavePlan}
                  aria-label={isWeekPinned ? t.planPinned : t.pinAndSavePlan}
                >
                  <span className="pib-icon" aria-hidden="true">{isWeekPinned ? '📌✓' : '📌'}</span>
                  <span className="pib-label">{language === 'Tamil' ? (isWeekPinned ? 'பின்' : 'சேமி') : (isWeekPinned ? 'Pinned' : 'Pin')}</span>
                </button>
                <button
                  type="button"
                  className="planner-icon-btn btn-resample-plan"
                  onClick={(e) => {
                    triggerSparklesAtElement(e.currentTarget, 'add');
                    handleResampleWeek();
                  }}
                  title={t.resamplePlan}
                  aria-label={t.resamplePlan}
                >
                  <span className="pib-icon" aria-hidden="true">🔀</span>
                  <span className="pib-label">{language === 'Tamil' ? 'மாற்று' : 'Shuffle'}</span>
                </button>
                <button
                  type="button"
                  className="planner-icon-btn btn-secondary"
                  onClick={() => {
                    triggerSparkles(window.innerWidth / 2, window.innerHeight / 3, 'open');
                    setShowWalkthrough((v) => !v);
                  }}
                  title={t.howItWorks || (language === 'Tamil' ? 'இது எப்படி வேலை செய்கிறது?' : 'How It Works')}
                  aria-label={t.howItWorks || 'How It Works'}
                >
                  <span className="pib-icon" aria-hidden="true">❓</span>
                  <span className="pib-label">{language === 'Tamil' ? 'உதவி' : 'Guide'}</span>
                </button>
                <button
                  type="button"
                  className="planner-icon-btn btn-secondary"
                  onClick={handlePrintPlan}
                  title={t.printPlan}
                  aria-label={t.printPlan}
                >
                  <span className="pib-icon" aria-hidden="true">🖨️</span>
                  <span className="pib-label">{language === 'Tamil' ? 'அச்சு' : 'Print'}</span>
                </button>
                <button
                  type="button"
                  className="planner-icon-btn btn-secondary"
                  onClick={handleDownloadIcsCalendar}
                  title={t.exportCalendar}
                  aria-label={t.exportCalendar}
                >
                  <span className="pib-icon" aria-hidden="true">📅</span>
                  <span className="pib-label">{language === 'Tamil' ? 'நாட்காட்டி' : 'Cal'}</span>
                </button>
                <button
                  type="button"
                  className="planner-icon-btn btn-secondary"
                  onClick={(e) => openBhurkoModal(e)}
                  title={t.bhurkoSpiceGuide || 'Bhurko Spice Guide'}
                  aria-label={t.bhurkoSpiceGuide || 'Bhurko Spice Guide'}
                >
                  <span className="pib-icon" aria-hidden="true">🌶️</span>
                  <span className="pib-label">{language === 'Tamil' ? 'மசாலா' : 'Spices'}</span>
                </button>
                <button
                  type="button"
                  className="planner-icon-btn planner-quick-search-btn"
                  onClick={() => {
                    setActiveRecipesTab('recipes');
                    window.scrollTo({ top: 0, behavior: 'instant' });
                  }}
                  title={language === 'Tamil' ? `${recipes.length || 329} குறிப்புகளைத் தேடு` : `Search All ${recipes.length || 329} Recipes`}
                  aria-label={language === 'Tamil' ? `${recipes.length || 329} குறிப்புகளைத் தேடு` : `Search All ${recipes.length || 329} Recipes`}
                >
                  <span className="pib-icon" aria-hidden="true">🔍</span>
                  <span className="pib-label">{language === 'Tamil' ? 'தேடு' : 'Search'}</span>
                </button>
              </div>
            </div>
          </div>

          <div className="planner-day-tabs screen-only" role="tablist" aria-label="Choose a day">
            {weeklyPlan.map((day, index) => (
              <button
                key={day.isoDate}
                type="button"
                role="tab"
                aria-selected={selectedDayIndex === index}
                className={`planner-day-tab ${selectedDayIndex === index ? 'active' : ''}`}
                onClick={() => setSelectedDayIndex(index)}
              >
                <span>{formatDayName(day.dayName.split(' ')[0], language)}</span>
                <small>{formatDateLabel(day.dateLabel.split(',')[0], language)}</small>
              </button>
            ))}
          </div>

          {/* Show only the selected day's meals to keep the planner compact. */}
          <div className="weekly-days-grid screen-only">
            {weeklyPlan[selectedDayIndex] && [weeklyPlan[selectedDayIndex]].map((day) => {
              const dIdx = selectedDayIndex;
              return (
              <div key={day.isoDate} className="day-plan-card">
                <div className="day-card-header">
                  <div className="day-title-group">
                    <h4>{formatDayName(day.dayName, language)}</h4>
                    <span className="day-date-sub">{formatDateLabel(day.dateLabel, language)}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCalendarTargetDay(day)}
                    className="gcal-day-link"
                    title={`${t.addToCalendar} (${day.dayName})`}
                    aria-label={`${t.addToCalendar} (${day.dayName})`}
                  >
                    📆
                  </button>
                </div>

                {/* Breakfast, Lunch, Evening Snacks, Dinner Paired Combination Slots */}
                {(['breakfast', 'lunch', 'eveningSnack', 'dinner'] as const).map((slotKey) => {
                  const combo = day[slotKey];
                  const isSlotPinned = Boolean(day.pinnedSlots?.[slotKey]);
                  const slotIcon =
                    slotKey === 'breakfast'
                      ? `🌅 ${t.breakfast}`
                      : slotKey === 'lunch'
                      ? `☀️ ${t.lunch}`
                      : slotKey === 'eveningSnack'
                      ? `☕ ${t.eveningSnack || 'Evening Snacks'}`
                      : `🌙 ${t.dinner}`;

                  return (
                    <div
                      key={slotKey}
                      className={`meal-slot-box ${isSlotPinned ? 'slot-pinned' : ''}`}
                    >
                      <div className="meal-slot-top">
                        <span className="meal-type-label">{slotIcon}</span>
                        <div className="meal-slot-controls">
                          <button
                            type="button"
                            className={`slot-mini-btn ${isSlotPinned ? 'active' : ''}`}
                            onClick={() => toggleSlotPin(dIdx, slotKey)}
                            title={isSlotPinned ? t.unpinMeal : t.pinMeal}
                            aria-label={isSlotPinned ? t.unpinMeal : t.pinMeal}
                          >
                            {isSlotPinned ? '📌✓' : '📌'}
                          </button>
                          <button
                            type="button"
                            className="slot-mini-btn"
                            onClick={() => swapSingleSlot(dIdx, slotKey)}
                            title={t.swapMeal || 'Swap meal'}
                            aria-label={t.swapMeal || 'Swap meal'}
                          >
                            🔄
                          </button>
                        </div>
                      </div>

                      {/* Clickable Main Dish Hyperlink -> Opens Full Recipe Modal on 'main' tab */}
                      <button
                        type="button"
                        className="combo-dish-link"
                        onClick={(e) =>
                          openPlannerModal({
                            dayName: day.dayName,
                            slotLabel: slotIcon,
                            combo,
                            activeTab: 'main'
                          }, e)
                        }
                        title="Click to view full recipe & returns to 7-Day Planner on close"
                      >
                        <div className="combo-dish-content">
                          <img
                            src={getRecipeImageUrl(combo?.primaryRecipe)}
                            alt=""
                            className="combo-dish-thumb"
                            aria-hidden="true"
                          />
                          <span className="combo-dish-text">🍽️ {formatDishTitle(safeString(combo?.mainDishTitle), language)}</span>
                        </div>
                        <span className="view-recipe-pill" aria-hidden="true">📖 →</span>
                      </button>

                      {/* Clickable Paired Side Dish Hyperlink -> Opens Full Recipe Modal on 'paired' tab */}
                      <button
                        type="button"
                        className="combo-paired-link"
                        onClick={(e) =>
                          openPlannerModal({
                            dayName: day.dayName,
                            slotLabel: slotIcon,
                            combo,
                            activeTab: 'paired'
                          }, e)
                        }
                        title="Click to view paired side/curry recipe & returns to 7-Day Planner on close"
                      >
                        <div className="combo-dish-content">
                          {combo?.secondaryRecipe && (
                            <img
                              src={getRecipeImageUrl(combo.secondaryRecipe)}
                              alt=""
                              className="combo-dish-thumb"
                              aria-hidden="true"
                            />
                          )}
                          <span className="combo-dish-text">
                            <strong className="combo-side-label">+ {t.pairedWith}</strong>
                            {formatDishTitle(safeString(combo?.pairedWithTitle), language)}
                          </span>
                        </div>
                        <span className="view-recipe-pill" aria-hidden="true">📖 →</span>
                      </button>

                      {/* Traditional Pairing Note */}
                      {combo?.pairingTraditionNote && (
                        <div className="combo-why-note">
                          ✨ {formatPairingNote(safeString(combo.pairingTraditionNote), language)}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
              );
            })}
          </div>

          {/* Dedicated 7-Day Print Sheet: Compact, ink-friendly, prints all 7 days + shopping checklist across 1-2 pages */}
          <div className="print-only weekly-print-sheet" aria-hidden="true">
            <div className="print-header">
              <h1 className="print-title">🍲 {t.printPlanHeader || t.plannerTitle}</h1>
              <p className="print-subtitle">
                {t.sampleSet} #{plannerSeed + 1} • {t.completePairs}
              </p>
            </div>

            <table className="print-plan-table">
              <thead>
                <tr>
                  <th style={{ width: '12%' }}>{t.printDayCol || 'Day'}</th>
                  <th style={{ width: '22%' }}>🌅 {t.breakfast}</th>
                  <th style={{ width: '22%' }}>☀️ {t.lunch}</th>
                  <th style={{ width: '22%' }}>☕ {t.eveningSnack || 'Evening Snacks'}</th>
                  <th style={{ width: '22%' }}>🌙 {t.dinner}</th>
                </tr>
              </thead>
              <tbody>
                {weeklyPlan.map((day) => (
                  <tr key={day.isoDate}>
                    <td className="print-day-col">
                      <strong>{language === 'Tamil' ? toTamilDayName(day.dayName.split(' ')[0]) : day.dayName.split(' ')[0]}</strong>
                      <span className="print-day-date">{day.dateLabel.split(',')[0]}</span>
                    </td>
                    <td>
                      <div className="print-dish-main">🍽️ {formatDishTitle(safeString(day.breakfast?.mainDishTitle), language)}</div>
                      {day.breakfast?.secondaryRecipe && (
                        <div className="print-dish-side">+ {formatDishTitle(safeString(day.breakfast.pairedWithTitle), language)}</div>
                      )}
                    </td>
                    <td>
                      <div className="print-dish-main">🍽️ {formatDishTitle(safeString(day.lunch?.mainDishTitle), language)}</div>
                      {day.lunch?.secondaryRecipe && (
                        <div className="print-dish-side">+ {formatDishTitle(safeString(day.lunch.pairedWithTitle), language)}</div>
                      )}
                    </td>
                    <td>
                      <div className="print-dish-main">🍽️ {formatDishTitle(safeString(day.eveningSnack?.mainDishTitle), language)}</div>
                      {day.eveningSnack?.secondaryRecipe && (
                        <div className="print-dish-side">+ {formatDishTitle(safeString(day.eveningSnack.pairedWithTitle), language)}</div>
                      )}
                    </td>
                    <td>
                      <div className="print-dish-main">🍽️ {formatDishTitle(safeString(day.dinner?.mainDishTitle), language)}</div>
                      {day.dinner?.secondaryRecipe && (
                        <div className="print-dish-side">+ {formatDishTitle(safeString(day.dinner.pairedWithTitle), language)}</div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {weeklyShoppingAnalysis && weeklyShoppingAnalysis.toPurchase.length > 0 && (
              <div className="print-shopping-section">
                <h3 className="print-shopping-title">🛒 {t.printGroceryChecklist || t.weeklyShoppingList}</h3>
                <div className="print-shopping-grid">
                  {weeklyShoppingAnalysis.toPurchase.map((item, idx) => (
                    <div key={idx} className="print-shopping-item">
                      <span className="print-checkbox">☐</span>
                      <span className="print-item-name">{formatItemName(item.item, language)}</span>
                      {item.quantity ? (
                        <span className="print-item-qty">({item.quantity})</span>
                      ) : null}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {isAuthenticated && activeRecipesTab === 'planner' && weeklyPlan.length === 0 && (
        <div className="recipes-loading glass-pane">
          <div className="spinner" style={{ width: '40px', height: '40px' }}></div>
          <p>{t.loadingRecipes}</p>
        </div>
      )}

      {isAuthenticated && activeRecipesTab === 'shopping' && (
        <section className="weekly-shopping-box shopping-view-panel glass-pane">
          <div className="shopping-section-heading" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px' }}>
            <div>
              <h3>🛒 {t.weeklyShoppingList}</h3>
              <p className="selector-sub shopping-view-subtitle">{t.fullShoppingListDescription}</p>
            </div>
            <div className="shopping-share-actions">
              <Link href="/shopping-list" className="btn-primary" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                {t.openFullShoppingList} →
              </Link>
            </div>
          </div>

          <div style={{ margin: '16px 0 20px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div style={{ background: '#ffffff', borderRadius: '10px', padding: '14px 16px', border: '1.5px solid rgba(45, 110, 119, 0.22)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                <h4 style={{ margin: 0, color: 'var(--primary-teal)', fontSize: '0.98rem' }}>
                  🥬 {t.plannedItemsToBuy}
                </h4>
                {weeklyShoppingAnalysis && weeklyShoppingAnalysis.toPurchase.length > 0 && (
                  <span style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                    {checkedShoppingItems.length} / {weeklyShoppingAnalysis.toPurchase.length} {t.checkedOff}
                  </span>
                )}
              </div>
              <p style={{ margin: '0 0 12px', fontSize: '0.80rem', color: 'var(--text-secondary)' }}>
                {t.planShoppingDescription}
              </p>
              {weeklyShoppingAnalysis && weeklyShoppingAnalysis.toPurchase.length > 0 ? (
                <div className="planner-shopping-checklist">
                  {weeklyShoppingAnalysis.toPurchase.map((item, idx) => {
                    const isChecked = checkedShoppingItems.includes(item.item.toLowerCase());
                    return (
                      <label key={idx} className={`planner-shopping-check-row ${isChecked ? 'checked' : ''}`}>
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={(e) => toggleCheckedShoppingItem(item.item, e as unknown as React.MouseEvent)}
                        />
                        <span className="planner-check-item-name">
                          {formatItemName(item.item, language)}
                        </span>
                        <span className="planner-check-qty">
                          {t.quantityNeeded}: {item.quantity || t.quantityNotSpecified}
                        </span>
                      </label>
                    );
                  })}
                </div>
              ) : (
                <p style={{ margin: 0, fontSize: '0.82rem', color: '#166534' }}>✓ {t.noPlannedItems}</p>
              )}
            </div>

            <div style={{ background: '#fffdf6', borderRadius: '10px', padding: '14px 16px', border: '1.5px solid rgba(180, 83, 9, 0.25)' }}>
              <h4 style={{ margin: '0 0 6px', color: '#78350f', fontSize: '0.95rem' }}>
                🏺 {t.checkPantryTitle}
              </h4>
              <p style={{ margin: '0 0 10px', fontSize: '0.80rem', color: 'var(--text-secondary)' }}>
                {t.checkPantryDescription}
              </p>
              {weeklyShoppingAnalysis && weeklyShoppingAnalysis.pantryChecklist.length > 0 ? (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                  {weeklyShoppingAnalysis.pantryChecklist.map((item, idx) => (
                    <span key={idx} className="badge-pantry" style={{ fontSize: '0.78rem', padding: '3px 9px' }}>
                      {formatItemName(item, language)}
                    </span>
                  ))}
                </div>
              ) : null}
            </div>
          </div>
        </section>
      )}

      {authChecked && activeRecipesTab === 'recipes' && (
        <>
          {/* 1. SEARCH & CATEGORY FILTER HERO PANEL (Front and Center) */}
          <section className="catalog-search-hero-panel glass-pane mb-20">
            {!searchQuery.trim() && (
              <div className="search-hero-header">
                <div className="search-hero-title-group">
                  <h3 className="search-hero-title">
                    🔍 {language === 'Tamil' ? 'சௌராஷ்டிர சமையல் தேடல்' : 'Search Sourashtra Recipes'}
                  </h3>
                  <p className="search-hero-subtitle">
                    {language === 'Tamil'
                      ? 'உணவுப் பெயர், பொருட்கள் அல்லது வகையின் அடிப்படையில் தேடலாம்'
                      : `Search ${recipes.length || 329} authentic recipes by dish name, ingredient, or Tamil title`}
                  </p>
                </div>
                <button
                  type="button"
                  className="btn-secondary btn-sm bhurko-quick-trigger"
                  onClick={() => setShowBhurkoModal(true)}
                >
                  🥣 {t.bhurkoSpiceGuide || 'Bhurko Spice Guide'}
                </button>
              </div>
            )}

            {/* Dedicated Search Input */}
            <div className="recipe-search-box-wrap">
              <span className="recipe-search-icon" aria-hidden="true">🔍</span>
              <input
                type="search"
                inputMode="search"
                enterKeyHint="search"
                className="recipe-search-input"
                placeholder={
                  language === 'Tamil'
                    ? 'சமையல் குறிப்பு, பொருள் அல்லது வகையைத் தேடுங்கள் (எ.கா. தோசை, சாம்பார், தக்காளி, ரசம், பிரியாணி)...'
                    : 'Search recipes (e.g. Dosa, Budith, Ounty, Pilchar, Biryani, Sambar, தக்காளி)...'
                }
                value={searchQuery}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    (e.target as HTMLInputElement).blur();
                  }
                }}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setVisibleCount(60);
                }}
              />
              {searchQuery.length > 0 && (
                <button
                  type="button"
                  className="recipe-search-clear-btn"
                  aria-label="Clear search"
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedCategory('All');
                    setVisibleCount(60);
                  }}
                >
                  ✕
                </button>
              )}
            </div>

            {/* Clean Search Status Row */}
            <div className="search-meta-bar">
              <span className="search-count-pill">
                {searchQuery.trim().length > 0
                  ? (language === 'Tamil' ? `தேடல் முடிவு: ${filteredRecipes.length} குறிப்புகள்` : `Found ${filteredRecipes.length} recipes matching "${searchQuery}"`)
                  : (language === 'Tamil' ? `${recipes.length} குறிப்புகள்` : `Showing ${displayedRecipes.length} of ${filteredRecipes.length} Recipes`)}
              </span>
              <div className="search-meta-actions">
                {searchQuery.trim().length > 0 && (
                  <button
                    type="button"
                    className="btn-secondary btn-xs"
                    onClick={() => {
                      setSearchQuery('');
                      setSelectedCategory('All');
                      setVisibleCount(60);
                    }}
                  >
                    ✕ Clear Search
                  </button>
                )}
                {visibleCount < filteredRecipes.length && (
                  <button
                    type="button"
                    className="btn-secondary btn-xs"
                    onClick={() => setVisibleCount(filteredRecipes.length)}
                  >
                    Show All ({filteredRecipes.length})
                  </button>
                )}
              </div>
            </div>

            {/* Sleek Horizontal Scrollable Category Filter Strip (shown when not actively searching) */}
            {!searchQuery.trim() && (
              <div className="category-scroll-strip" role="tablist" aria-label="Recipe categories">
                {categoryList.map(([cat, count]) => (
                  <button
                    key={cat}
                    type="button"
                    className={`category-chip ${selectedCategory === cat ? 'active' : ''}`}
                    onClick={() => {
                      setSelectedCategory(cat);
                      setVisibleCount(60);
                    }}
                  >
                    {formatCategory(cat, language)} ({count})
                  </button>
                ))}
              </div>
            )}
          </section>

          {/* 2. COLLAPSIBLE FRIDGE INGREDIENTS FILTER ACCORDION (shown when not actively searching) */}
          {isAuthenticated && !searchQuery.trim() && (
            <section className="fridge-accordion-panel glass-pane mb-20">
              <button
                type="button"
                className="fridge-accordion-header-btn"
                onClick={() => setShowFridgeFilter((prev) => !prev)}
                aria-expanded={showFridgeFilter}
              >
                <div className="fridge-accordion-title-wrap">
                  <span className="fridge-accordion-icon">🥗</span>
                  <div>
                    <span className="fridge-accordion-label">
                      {language === 'Tamil' ? 'இருப்பில் உள்ள பொருட்களைக் கொண்டு வடிகட்டவும்' : 'Filter by Ingredients on Hand'}
                    </span>
                    {selectedFridgeItems.length > 0 ? (
                      <span className="fridge-active-count-tag">
                        {selectedFridgeItems.length} {language === 'Tamil' ? 'தேர்வு' : 'active'}
                      </span>
                    ) : (
                      <span className="fridge-accordion-hint">
                        ({language === 'Tamil' ? 'தட்டி 31 பொருட்களைக் காணவும்' : 'Tap to expand 31 ingredients'})
                      </span>
                    )}
                  </div>
                </div>
                <span className="fridge-accordion-arrow">{showFridgeFilter ? '▲' : '▼'}</span>
              </button>

              {showFridgeFilter && (
                <div className="fridge-accordion-body">
                  <div className="fridge-accordion-actions-row">
                    <p className="fridge-accordion-desc">{t.fridgeSelectionIntro}</p>
                    {selectedFridgeItems.length > 0 && (
                      <button
                        type="button"
                        className="btn-secondary btn-xs"
                        onClick={() => {
                          setSelectedFridgeItems([]);
                          setShuffleSeed(0);
                          fetchRecipes([], 0);
                        }}
                        disabled={loading}
                      >
                        ✕ Reset Selection
                      </button>
                    )}
                  </div>
                  <div className="fridge-pills-grid">
                    {FRIDGE_QUICK_ITEMS.map((item) => {
                      const active = selectedFridgeItems.includes(item);
                      return (
                        <button
                          key={item}
                          type="button"
                          className={`fridge-pill ${active ? 'active' : ''}`}
                          onClick={() => toggleFridgeItem(item)}
                        >
                          {active ? '✓ ' : '+ '}
                          {language === 'Tamil' ? toTamilItemName(item) : item}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Compact active chips row when accordion is collapsed */}
              {!showFridgeFilter && selectedFridgeItems.length > 0 && (
                <div className="fridge-compact-active-row">
                  <span className="compact-active-label">Filtering with:</span>
                  {selectedFridgeItems.map((item) => (
                    <span key={item} className="compact-active-chip">
                      {language === 'Tamil' ? toTamilItemName(item) : item}
                      <button
                        type="button"
                        onClick={() => toggleFridgeItem(item)}
                        className="chip-remove-btn"
                        aria-label={`Remove ${item}`}
                      >
                        ✕
                      </button>
                    </span>
                  ))}
                  <button
                    type="button"
                    className="compact-clear-all-btn"
                    onClick={() => {
                      setSelectedFridgeItems([]);
                      setShuffleSeed(0);
                      fetchRecipes([], 0);
                    }}
                  >
                    Clear All
                  </button>
                </div>
              )}
            </section>
          )}

      {error && <div className="error-message mb-24">{error}</div>}

      {loading ? (
        <div className="recipes-loading glass-pane">
          <div className="spinner" style={{ width: '40px', height: '40px' }}></div>
          <p>{t.loadingRecipes}</p>
        </div>
      ) : displayedRecipes.length === 0 && !error ? (
        <div className="empty-state glass-pane">
          <div className="card-icon">🍳</div>
          <h2>{searchQuery ? `No recipes found matching "${searchQuery}"` : t.noMatchingRecipes}</h2>
          <p>{searchQuery ? 'Try another keyword (e.g. Dosa, Budith, Ounty, Pilchar, Mutton, Sambar) or tap below to reset:' : t.noMatchingRecipesHint}</p>
          {searchQuery && (
            <button
              type="button"
              className="btn-primary"
              style={{ marginTop: '14px' }}
              onClick={() => {
                setSearchQuery('');
                setSelectedCategory('All');
                setVisibleCount(60);
              }}
            >
              ✕ Clear Search & Show All Recipes
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="recipes-grid">
            {displayedRecipes.map((recipe, idx) => (
              <div key={recipe.id || idx} className="recipe-card glass-pane">
                <div
                  className="recipe-card-image-box"
                  onClick={() => openCatalogRecipeModal(recipe)}
                  style={{ cursor: 'pointer' }}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      openCatalogRecipeModal(recipe);
                    }
                  }}
                  aria-label={`View recipe for ${safeString(recipe.title)}`}
                >
                  <img
                    src={getRecipeImageUrl(recipe)}
                    alt={safeString(recipe.title)}
                    loading="lazy"
                    className="recipe-card-image"
                  />
                  <span className={`recipe-image-difficulty ${getDifficultyClass(recipe.difficulty)}`}>
                    {safeString(recipe.difficulty || 'Easy')}
                  </span>
                </div>

                <div className="recipe-card-body">
                  <div className="recipe-header">
                    <div>
                      <h3
                        onClick={() => openCatalogRecipeModal(recipe)}
                        style={{ cursor: 'pointer' }}
                      >
                        {formatDishTitle(safeString(recipe.title), language)}
                      </h3>
                    </div>
                  </div>

                  <div className="catalog-card-meta-row">
                    <span className="meta-badge">
                      🍽️ {recipe.fridgeIngredientsUsed?.length || recipe.ingredientsBreakdown?.length || 4} {language === 'Tamil' ? 'பொருட்கள்' : 'items'}
                    </span>
                    <span className="meta-badge">
                      ⚖️ {recipe.totalCalories || 300} {t.kcal}
                    </span>
                  </div>

                  <div className="catalog-card-actions">
                    <button
                      type="button"
                      className="btn-primary full-width"
                      onClick={() => openCatalogRecipeModal(recipe)}
                    >
                      📖 {language === 'Tamil' ? 'செய்முறை & தட்டு விவரம்' : 'View Recipe & Prep Plate'}
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {visibleCount < filteredRecipes.length && (
            <div className="load-more-bar">
              <button
                type="button"
                className="btn-primary"
                onClick={() => setVisibleCount((prev) => prev + 60)}
              >
                Load 60 More Recipes ({filteredRecipes.length - visibleCount} remaining)
              </button>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setVisibleCount(filteredRecipes.length)}
              >
                Show All {filteredRecipes.length} Recipes
              </button>
            </div>
          )}
        </>
      )}
        </>
      )}

      <IngredientInspectionModal
        isOpen={Boolean(inspectingIngredient)}
        onClose={() => setInspectingIngredient(null)}
        ingredientName={inspectingIngredient || ''}
        language={language}
      />

      {calendarTargetDay && (
        <div
          className="calendar-choice-overlay"
          onClick={() => {
            setCalendarTargetDay(null);
            setCalendarSyncStatus('idle');
          }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="calendar-modal-title"
        >
          <div
            className="calendar-choice-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="calendar-choice-close"
              onClick={() => {
                setCalendarTargetDay(null);
                setCalendarSyncStatus('idle');
              }}
              aria-label="Close calendar options"
            >
              ✕
            </button>

            <div className="cal-modal-header">
              <h3 id="calendar-modal-title" className="cal-modal-title">
                📆 {t.calendarModalTitle || 'Add to Calendar'}
              </h3>
              <p className="cal-modal-sub">
                {t.calendarModalSubtitle || "Sync this day's Sourashtra meal plan with your device calendar"}
              </p>
            </div>

            <div className="cal-preview-box">
              <span className="cal-preview-day-badge">
                🗓️ {formatDayName(calendarTargetDay.dayName, language)} • {formatDateLabel(calendarTargetDay.dateLabel, language)}
              </span>
              <div className="cal-preview-meals">
                {calendarTargetDay.breakfast && (
                  <div>
                    <strong>🌅 {language === 'Tamil' ? 'காலை:' : 'Breakfast:'}</strong>{' '}
                    {calendarTargetDay.breakfast.mainDishTitle} + {calendarTargetDay.breakfast.pairedWithTitle}
                  </div>
                )}
                {calendarTargetDay.lunch && (
                  <div>
                    <strong>☀️ {language === 'Tamil' ? 'மதியம்:' : 'Lunch:'}</strong>{' '}
                    {calendarTargetDay.lunch.mainDishTitle} + {calendarTargetDay.lunch.pairedWithTitle}
                  </div>
                )}
                {calendarTargetDay.eveningSnack && (
                  <div>
                    <strong>☕ {language === 'Tamil' ? 'மாலை சிற்றுண்டி:' : 'Evening Snacks:'}</strong>{' '}
                    {calendarTargetDay.eveningSnack.mainDishTitle} + {calendarTargetDay.eveningSnack.pairedWithTitle}
                  </div>
                )}
                {calendarTargetDay.dinner && (
                  <div>
                    <strong>🌙 {language === 'Tamil' ? 'இரவு:' : 'Dinner:'}</strong>{' '}
                    {calendarTargetDay.dinner.mainDishTitle} + {calendarTargetDay.dinner.pairedWithTitle}
                  </div>
                )}
              </div>
            </div>

            {calendarSyncStatus === 'idle' ? (
              <div className="cal-options-list">
                <button
                  type="button"
                  className="cal-option-btn cal-btn-google"
                  onClick={() => handleLaunchCalendarSync(calendarTargetDay, 'google')}
                >
                  <span className="cal-btn-primary-text">
                    🗓️ {t.calendarGoogleBtn || 'Google Calendar (App / Web)'}
                  </span>
                  <span className="cal-btn-sub-text">
                    {t.calendarGoogleSub || 'Instant 1-click sync to your Google Calendar app'}
                  </span>
                </button>

                <button
                  type="button"
                  className="cal-option-btn cal-btn-device"
                  onClick={() => handleLaunchCalendarSync(calendarTargetDay, 'device')}
                >
                  <span className="cal-btn-primary-text">
                    📱 {t.calendarDeviceBtn || 'Default Device Calendar (Android / iOS / Standard .ics)'}
                  </span>
                  <span className="cal-btn-sub-text">
                    {t.calendarDeviceSub || 'Universal standard event for any phone calendar app (Android, iPhone, iPad & Desktop)'}
                  </span>
                </button>
              </div>
            ) : (
              <div className="cal-sync-success-card">
                <div className="cal-success-icon">✅</div>
                <h4 className="cal-success-title">
                  {t.calendarEventSent || 'Event Ready for Your Calendar!'}
                </h4>
                <p className="cal-success-sub">
                  {calendarSyncStatus === 'sent'
                    ? (t.calendarEventSentSub || 'We prepared the event for your device calendar. If it did not open automatically, tap below to download the .ics file or open with Google Calendar.')
                    : (t.calendarGoogleSub || 'Opened in Google Calendar. You can add it directly to your schedule.')}
                </p>

                <div className="cal-success-actions">
                  {lastIcsDownloadUrl && (
                    <button
                      type="button"
                      className="cal-success-btn cal-download-btn"
                      onClick={() => {
                        handleOpenOrShareIcs(
                          lastIcsDownloadUrl,
                          `Sourashtra_Menu_${calendarTargetDay.isoDate || calendarTargetDay.dayName}.ics`,
                          `Sourashtra Menu (${calendarTargetDay.dayName})`,
                          `Breakfast: ${calendarTargetDay.breakfast?.mainDishTitle || ''}\nLunch: ${calendarTargetDay.lunch?.mainDishTitle || ''}\nEvening Snacks: ${calendarTargetDay.eveningSnack?.mainDishTitle || ''}\nDinner: ${calendarTargetDay.dinner?.mainDishTitle || ''}`
                        );
                      }}
                    >
                      {t.calendarDownloadIcs || '⬇️ Download / Open .ics File'}
                    </button>
                  )}
                  <button
                    type="button"
                    className="cal-success-btn cal-gcal-fallback-btn"
                    onClick={() => {
                      const gcalUrl = buildGoogleCalendarDayUrl(calendarTargetDay);
                      window.open(gcalUrl, '_blank', 'noopener,noreferrer');
                    }}
                  >
                    {t.calendarOpenGoogle || '🗓️ Open in Google Calendar'}
                  </button>
                  <button
                    type="button"
                    className="cal-success-btn cal-done-btn"
                    onClick={() => {
                      setCalendarTargetDay(null);
                      setCalendarSyncStatus('idle');
                    }}
                  >
                    {t.calendarDoneBtn || 'Done / Close'}
                  </button>
                </div>
              </div>
            )}

            <p className="cal-modal-footer-note">
              {t.calendarModalFooterNote || '✓ Universally supported on all Android phones, iPhones, tablets and desktop calendars'}
            </p>
          </div>
        </div>
      )}

      {/* Mobile Print & Export Sheet Modal */}
      {showMobilePrintModal && (
        <div
          className="print-modal-overlay"
          onClick={() => setShowMobilePrintModal(false)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="print-modal-container"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="print-modal-header">
              <div className="print-modal-header-titles">
                <h3 className="print-modal-title">
                  {t.printModalTitle || '🖨️ 7-Day Sourashtra Menu & Grocery Checklist'}
                </h3>
                <p className="print-modal-sub">
                  {t.printPlanHeader || 'Full 7-Day Breakfast, Lunch & Dinner with Paired Sides'}
                </p>
              </div>
              <button
                type="button"
                className="print-modal-close"
                onClick={() => setShowMobilePrintModal(false)}
                aria-label="Close print sheet"
              >
                ✕
              </button>
            </div>

            <div className="print-modal-body">
              {/* 7-Day Meal Plan Table */}
              <div className="print-modal-table-wrap">
                <table className="print-modal-table">
                  <thead>
                    <tr>
                      <th style={{ width: '12%' }}>{t.printDayCol || 'Day'}</th>
                      <th style={{ width: '22%' }}>🌅 {t.breakfast}</th>
                      <th style={{ width: '22%' }}>☀️ {t.lunch}</th>
                      <th style={{ width: '22%' }}>☕ {t.eveningSnack || 'Evening Snacks'}</th>
                      <th style={{ width: '22%' }}>🌙 {t.dinner}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {weeklyPlan.map((day) => (
                      <tr key={day.isoDate}>
                        <td className="print-modal-day-cell">
                          <strong>{language === 'Tamil' ? toTamilDayName(day.dayName.split(' ')[0]) : day.dayName.split(' ')[0]}</strong>
                          <span>{day.dateLabel.split(',')[0]}</span>
                        </td>
                        <td>
                          <div className="print-modal-dish-main">🍽️ {formatDishTitle(safeString(day.breakfast?.mainDishTitle), language)}</div>
                          {day.breakfast?.pairedWithTitle && (
                            <div className="print-modal-dish-side">+ {formatDishTitle(safeString(day.breakfast.pairedWithTitle), language)}</div>
                          )}
                        </td>
                        <td>
                          <div className="print-modal-dish-main">🍽️ {formatDishTitle(safeString(day.lunch?.mainDishTitle), language)}</div>
                          {day.lunch?.pairedWithTitle && (
                            <div className="print-modal-dish-side">+ {formatDishTitle(safeString(day.lunch.pairedWithTitle), language)}</div>
                          )}
                        </td>
                        <td>
                          <div className="print-modal-dish-main">🍽️ {formatDishTitle(safeString(day.eveningSnack?.mainDishTitle), language)}</div>
                          {day.eveningSnack?.pairedWithTitle && (
                            <div className="print-modal-dish-side">+ {formatDishTitle(safeString(day.eveningSnack.pairedWithTitle), language)}</div>
                          )}
                        </td>
                        <td>
                          <div className="print-modal-dish-main">🍽️ {formatDishTitle(safeString(day.dinner?.mainDishTitle), language)}</div>
                          {day.dinner?.pairedWithTitle && (
                            <div className="print-modal-dish-side">+ {formatDishTitle(safeString(day.dinner.pairedWithTitle), language)}</div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Weekly Grocery Checklist */}
              {weeklyShoppingAnalysis && weeklyShoppingAnalysis.toPurchase.length > 0 && (
                <div className="print-modal-grocery-wrap">
                  <h4 className="print-modal-grocery-title">
                    🛒 {t.printGroceryChecklist || t.weeklyShoppingList} ({weeklyShoppingAnalysis.toPurchase.length} {t.items || 'items'})
                  </h4>
                  <div className="print-modal-grocery-grid">
                    {weeklyShoppingAnalysis.toPurchase.map((item, idx) => (
                      <div key={idx} className="print-modal-grocery-item">
                        <span className="print-modal-checkbox">☐</span>
                        <span className="print-modal-item-name">{formatItemName(item.item, language)}</span>
                        {item.quantity && <span className="print-modal-item-qty">({item.quantity})</span>}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="print-modal-footer">
              <button
                type="button"
                className="print-modal-btn print-modal-btn-print"
                onClick={() => {
                  const bridge = typeof window !== 'undefined'
                    ? (window as unknown as { AndroidPrintBridge?: { print?: (n: string) => boolean } })?.AndroidPrintBridge
                    : undefined;

                  if (bridge?.print) {
                    try {
                      bridge.print('Sourashtra Chef 7-Day Plan');
                      return;
                    } catch (_) {}
                  }

                  const isMobile = typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
                  if (isMobile) {
                    window.location.href = '/recipes/print';
                  } else {
                    window.open('/recipes/print', '_blank');
                  }
                }}
              >
                {t.printModalPrintBtn || '🖨️ Print / Save as PDF'}
              </button>
              <button
                type="button"
                className="print-modal-btn print-modal-btn-download"
                onClick={handleDownloadOfflinePlan}
              >
                📥 Save Offline Plan (.html)
              </button>
              <button
                type="button"
                className="print-modal-btn print-modal-btn-copy"
                onClick={handleCopyFullPlan}
              >
                📋 Copy Text Plan
              </button>
              <button
                type="button"
                className="print-modal-btn print-modal-btn-close"
                onClick={() => setShowMobilePrintModal(false)}
              >
                ✕ {t.close || 'Close'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating Mobile Toast Notification */}
      {toastMessage && (
        <div className="mobile-toast-notification" role="status" aria-live="polite">
          <span>{toastMessage}</span>
          <button
            type="button"
            className="toast-close-btn"
            onClick={() => setToastMessage(null)}
            aria-label="Dismiss toast"
          >
            ✕
          </button>
        </div>
      )}
    </div>
  );
}
