import { useCallback, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

export type AppLanguage = 'English' | 'Tamil';
export type AppVibe = 'classic' | 'madurai';

const VIBE_STORAGE_KEY = 'appVibeV1';

const listeners = new Set<() => void>();

export function subscribeAppPrefs(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function notifyAppPrefsChanged(): void {
  listeners.forEach((fn) => fn());
}

export async function getAppVibe(): Promise<AppVibe> {
  try {
    const val = await AsyncStorage.getItem(VIBE_STORAGE_KEY);
    return val === 'madurai' ? 'madurai' : 'classic';
  } catch {
    return 'classic';
  }
}

export async function setAppVibe(vibe: AppVibe): Promise<void> {
  await AsyncStorage.setItem(VIBE_STORAGE_KEY, vibe);
  notifyAppPrefsChanged();
}

export interface MobileCopy {
  tabKitchen: string;
  tabScan: string;
  tabRecipes: string;
  howItWorks: string;
  addBtn: string;
  available: string;
  toBuy: string;
  alerts: string;
  fridge: string;
  pantry: string;
  searchFridge: string;
  searchPantry: string;
  addFridgePlaceholder: string;
  addPantryPlaceholder: string;
  share: string;
  toBuyFormula: string;
  toFridge: string;
  toPantry: string;
  needPrefix: string;
  emptyFridgeTitle: string;
  emptyPantryTitle: string;
  emptyStockHint: string;
  allBoughtTitle: string;
  noToBuyTitle: string;
  noToBuyHint: string;
  noAlertsTitle: string;
  noAlertsHint: string;
  outOfStock: string;
  expired: string;
  buyPlus: string;
  guideTitle: string;
  guideSub: string;
  guideStep1Title: string;
  guideStep1Desc: string;
  guideStep2Title: string;
  guideStep2Desc: string;
  guideStep3Title: string;
  guideStep3Desc: string;
  gotIt: string;
  scanTitle: string;
  scanSubtitle: string;
  takePhoto: string;
  chooseLibrary: string;
  analyzePhoto: string;
  analyzingPhoto: string;
  clearPhoto: string;
  planTab: string;
  recipesTab: string;
  veg: string;
  nonVeg: string;
  both: string;
  shuffle: string;
  breakfast: string;
  lunch: string;
  eveningSnacks: string;
  dinner: string;
  toBuySyncPrefix: string;
  toBuySyncLink: string;
  toBuySyncSuffix: string;
  searchRecipes: string;
}

const ENGLISH_CLASSIC: MobileCopy = {
  tabKitchen: 'Kitchen',
  tabScan: 'Scan',
  tabRecipes: 'Recipes',
  howItWorks: '? How it works',
  addBtn: '+ Add',
  available: 'Available',
  toBuy: 'To Buy',
  alerts: 'Alerts',
  fridge: 'Fridge',
  pantry: 'Pantry',
  searchFridge: 'Search fridge items...',
  searchPantry: 'Search pantry items...',
  addFridgePlaceholder: 'Add fridge item...',
  addPantryPlaceholder: 'Add pantry item...',
  share: 'Share',
  toBuyFormula: "Missing from Available for your 7-Day Meal Plan",
  toFridge: '→ Fridge',
  toPantry: '→ Pantry',
  needPrefix: 'Need:',
  emptyFridgeTitle: 'Fridge is empty',
  emptyPantryTitle: 'Pantry is empty',
  emptyStockHint: 'Tap + Add above or use Scan to stock items.',
  allBoughtTitle: 'All items bought!',
  noToBuyTitle: 'Nothing to buy right now',
  noToBuyHint: 'Items missing from your 7-day meal plan appear here automatically, or add one above.',
  noAlertsTitle: 'No alerts right now',
  noAlertsHint: 'Out-of-stock or expired items will appear here.',
  outOfStock: 'Out of stock',
  expired: 'Expired',
  buyPlus: '+ Buy',
  guideTitle: 'How Sourashtra Kitchen Works',
  guideSub: 'Everything stays in sync automatically in 3 simple steps:',
  guideStep1Title: '1. Available (Fridge & Pantry)',
  guideStep1Desc: 'Use the Scan tab to snap your groceries or tap + Add to track what you already have.',
  guideStep2Title: '2. To Buy (Auto-Calculated)',
  guideStep2Desc: 'Shows ingredients needed for your 7-Day Meal Plan that are missing from Available. Tap → Fridge or → Pantry as you shop.',
  guideStep3Title: '3. Alerts (Expiring & Low)',
  guideStep3Desc: 'Expired or out-of-stock items show up here so you can add them to To Buy with one tap.',
  gotIt: 'Got it',
  scanTitle: 'Scan Fridge & Pantry',
  scanSubtitle: 'Snap a photo or choose one from your library to stock your kitchen.',
  takePhoto: 'Take Photo',
  chooseLibrary: 'Choose from Library',
  analyzePhoto: 'Analyze Photo',
  analyzingPhoto: 'Analyzing Photo...',
  clearPhoto: 'Clear Photo',
  planTab: '7-Day Plan',
  recipesTab: 'All Recipes',
  veg: 'Veg',
  nonVeg: 'Non-Veg',
  both: 'Both',
  shuffle: 'Shuffle',
  breakfast: 'Breakfast',
  lunch: 'Lunch',
  eveningSnacks: 'Evening Snacks',
  dinner: 'Dinner',
  toBuySyncPrefix: 'Missing ingredients from this 7-day plan auto-fill ',
  toBuySyncLink: 'Kitchen → To Buy',
  toBuySyncSuffix: ' based on your Available inventory.',
  searchRecipes: 'Search recipes by dish or category…',
};

const TAMIL_CLASSIC: MobileCopy = {
  tabKitchen: 'சமையலறை',
  tabScan: 'ஸ்கேன்',
  tabRecipes: 'சமையல்',
  howItWorks: '? எப்படி இயங்கும்',
  addBtn: '+ சேர்',
  available: 'கையிருப்பு',
  toBuy: 'வாங்க',
  alerts: 'எச்சரிக்கை',
  fridge: 'ஃபிரிட்ஜ்',
  pantry: 'மளிகை',
  searchFridge: 'ஃபிரிட்ஜ் பொருட்களைத் தேடு...',
  searchPantry: 'மளிகைப் பொருட்களைத் தேடு...',
  addFridgePlaceholder: 'ஃபிரிட்ஜ் பொருள் சேர்...',
  addPantryPlaceholder: 'மளிகைப் பொருள் சேர்...',
  share: 'பகிர்',
  toBuyFormula: '7-நாள் உணவு திட்டத்திற்கு கையிருப்பில் இல்லாத பொருட்கள்',
  toFridge: '→ ஃபிரிட்ஜ்',
  toPantry: '→ மளிகை',
  needPrefix: 'தேவை:',
  emptyFridgeTitle: 'ஃபிரிட்ஜ் காலியாக உள்ளது',
  emptyPantryTitle: 'மளிகை காலியாக உள்ளது',
  emptyStockHint: 'மேலே + சேர் அல்லது ஸ்கேன் பயன்படுத்தவும்.',
  allBoughtTitle: 'அனைத்து பொருட்களும் வாங்கப்பட்டன!',
  noToBuyTitle: 'வாங்க வேண்டிய பொருட்கள் இல்லை',
  noToBuyHint: '7-நாள் திட்டத்தில் இல்லாத பொருட்கள் இங்கே தானாக வரும்.',
  noAlertsTitle: 'எச்சரிக்கைகள் இல்லை',
  noAlertsHint: 'காலாவதியான அல்லது தீர்ந்த பொருட்கள் இங்கே வரும்.',
  outOfStock: 'கையிருப்பு இல்லை',
  expired: 'காலாவதியானது',
  buyPlus: '+ வாங்கு',
  guideTitle: 'சமையலறை எப்படி செயல்படுகிறது',
  guideSub: '3 எளிய படிகளில் அனைத்தும் தானாக இணையும்:',
  guideStep1Title: '1. கையிருப்பு (ஃபிரிட்ஜ் & மளிகை)',
  guideStep1Desc: 'ஸ்கேன் அல்லது + சேர் மூலம் வீட்டில் உள்ள பொருட்களைப் பதிவு செய்யுங்கள்.',
  guideStep2Title: '2. வாங்க வேண்டியவை (தானியங்கி)',
  guideStep2Desc: 'உங்கள் 7-நாள் உணவு திட்டத்திற்கு தேவையானவற்றில் கையிருப்பில் இல்லாதவை இங்கே தானாக வரும். வாங்கியதும் → ஃபிரிட்ஜ் அல்லது → மளிகை அழுத்துங்கள்.',
  guideStep3Title: '3. எச்சரிக்கைகள்',
  guideStep3Desc: 'தீர்ந்த அல்லது காலாவதியான பொருட்களை ஒரே தட்டில் பட்டியலில் சேர்க்கலாம்.',
  gotIt: 'புரிந்தது',
  scanTitle: 'ஃபிரிட்ஜ் & மளிகை ஸ்கேன்',
  scanSubtitle: 'படம் எடுத்து உங்கள் சமையலறை பொருட்களைச் சேர்க்கவும்.',
  takePhoto: 'படம் எடு',
  chooseLibrary: 'கேலரியில் தேர்வு செய்',
  analyzePhoto: 'படத்தை ஆய்வு செய்',
  analyzingPhoto: 'ஆய்வு செய்கிறது...',
  clearPhoto: 'படத்தை நீக்கு',
  planTab: '7-நாள் திட்டம்',
  recipesTab: 'அனைத்து சமையல்கள்',
  veg: 'சைவம்',
  nonVeg: 'அசைவம்',
  both: 'இரண்டும்',
  shuffle: 'மாற்று',
  breakfast: 'காலை',
  lunch: 'மதியம்',
  eveningSnacks: 'மாலை சிற்றுண்டி',
  dinner: 'இரவு',
  toBuySyncPrefix: 'இந்த 7-நாள் திட்டத்தில் இல்லாத பொருட்கள் தானாக ',
  toBuySyncLink: 'சமையலறை → வாங்க',
  toBuySyncSuffix: ' பட்டியலில் சேரும்.',
  searchRecipes: 'சமையல் பெயரைத் தேடு…',
};

export function getMobileCopy(lang: AppLanguage, vibe: AppVibe): MobileCopy {
  const base = lang === 'Tamil' ? { ...TAMIL_CLASSIC } : { ...ENGLISH_CLASSIC };
  if (vibe !== 'madurai') return base;

  if (lang === 'Tamil') {
    return {
      ...base,
      emptyFridgeTitle: 'ஃபிரிட்ஜ் காலி! (என்ன கொடுமை சார் இது)',
      emptyPantryTitle: 'மளிகை டப்பா காலி! ஸ்கேன் பண்ணுங்க',
      allBoughtTitle: 'சூப்பர்! எல்லாமே வாங்கியாச்சு!',
      noToBuyTitle: 'கடைக்கு போக வேண்டாம் — எல்லாம் வீட்ல இருக்கு!',
      scanSubtitle: 'படம் எடுங்க பாஸ் — AI எல்லாத்தையும் லிஸ்ட் போடும்!',
      toBuySyncPrefix: 'வாங்க சமையல் ரெடி! இல்லாத பொருட்கள் தானாக ',
    };
  }

  return {
    ...base,
    emptyFridgeTitle: 'Fridge kaaliya irukku! (Empty!)',
    emptyPantryTitle: 'Pantry empty! Time to scan!',
    allBoughtTitle: 'Super! Ellame vaangiyachu!',
    noToBuyTitle: 'Nothing to buy — kitchen is stocked!',
    scanSubtitle: 'Photo edunga boss — AI will stock your kitchen in seconds!',
    toBuySyncPrefix: 'Vanga, samayal ready! Missing items auto-fill ',
  };
}

export function useMobileCopy(): {
  lang: AppLanguage;
  vibe: AppVibe;
  copy: MobileCopy;
} {
  const [lang, setLang] = useState<AppLanguage>('English');
  const [vibe, setVibe] = useState<AppVibe>('classic');

  const refresh = useCallback(async () => {
    try {
      const [rawLang, rawVibe] = await Promise.all([
        AsyncStorage.getItem('appLanguage'),
        getAppVibe(),
      ]);
      setLang(rawLang === 'Tamil' ? 'Tamil' : 'English');
      setVibe(rawVibe);
    } catch {
      // keep existing defaults
    }
  }, []);

  useEffect(() => {
    void refresh();
    return subscribeAppPrefs(() => {
      void refresh();
    });
  }, [refresh]);

  return {
    lang,
    vibe,
    copy: getMobileCopy(lang, vibe),
  };
}
