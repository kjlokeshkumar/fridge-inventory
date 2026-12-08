"use client";

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Capacitor } from '@capacitor/core';
import { Share } from '@capacitor/share';
import '@/app/shopping-list/shopping.css';
import { toTamilCategory, toTamilItemName, UI_TRANSLATIONS } from '@/lib/translations';
import {
  calculateWeeklyShopping,
  formatWeeklyShoppingShareText,
  getDefaultPantryBulkQuantity,
  groupPantryItems,
  type WeeklyShoppingDay,
} from '@/lib/weekly-shopping';
import { readCurrentWeeklyPlan, saveCurrentWeeklyPlan } from '@/lib/weekly-plan-storage';
import { triggerSparklesAtElement } from '@/lib/sparkles';
import { getIngredientImage } from '@/lib/produce-styles';
import IngredientInspectionModal from '@/components/IngredientInspectionModal';
import FridgeInventoryPanel, { type KitchenInventoryItem } from '@/components/FridgeInventoryPanel';

export type KitchenTab = 'fridge' | 'cart' | 'pantry' | 'alerts';

interface ShoppingAlert {
  id: number;
  name: string;
  category: string;
  quantity: number;
  expirationDate: string | null;
}

interface UserShoppingItem {
  id: string;
  item: string;
  quantity?: string;
  isPantry?: boolean;
  isCustom?: boolean;
}

function isAbortError(error: unknown): boolean {
  return (
    (error instanceof DOMException && error.name === 'AbortError') ||
    (error instanceof Error && /share canceled|share cancelled/i.test(error.message))
  );
}

async function copyTextToClipboard(text: string): Promise<void> {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return;
    } catch (error) {
      console.warn('Modern clipboard API unavailable; trying compatibility copy:', error);
    }
  }

  const textArea = document.createElement('textarea');
  textArea.value = text;
  textArea.setAttribute('readonly', '');
  textArea.style.position = 'fixed';
  textArea.style.opacity = '0';
  document.body.appendChild(textArea);
  textArea.select();

  try {
    if (!document.execCommand('copy')) {
      throw new Error('The browser did not allow copying to the clipboard.');
    }
  } finally {
    document.body.removeChild(textArea);
  }
}

function getCheckedItemsKey(plan: WeeklyShoppingDay[]): string {
  const signature = plan
    .map((day) =>
      [
        day.isoDate || day.dayName,
        day.breakfast?.comboId || day.breakfast?.primaryRecipe?.title || '',
        day.lunch?.comboId || day.lunch?.primaryRecipe?.title || '',
        day.eveningSnack?.comboId || day.eveningSnack?.primaryRecipe?.title || '',
        day.dinner?.comboId || day.dinner?.primaryRecipe?.title || '',
      ].join(':')
    )
    .join('|');
  return `checkedWeeklyShoppingItemsV1:${signature || 'no-plan'}`;
}

function readCheckedItems(key: string): string[] {
  const stored = localStorage.getItem(key);
  if (!stored) return [];
  try {
    const parsed: unknown = JSON.parse(stored);
    return Array.isArray(parsed) && parsed.every((item) => typeof item === 'string') ? parsed : [];
  } catch {
    return [];
  }
}

export default function KitchenHub({ initialTab = 'fridge' }: { initialTab?: KitchenTab }) {
  const [activeTab, setActiveTab] = useState<KitchenTab>(initialTab);
  const [inventory, setInventory] = useState<KitchenInventoryItem[]>([]);
  const [alerts, setAlerts] = useState<ShoppingAlert[]>([]);
  const [plan, setPlan] = useState<WeeklyShoppingDay[]>(() => {
    if (typeof window !== 'undefined') return readCurrentWeeklyPlan();
    return [];
  });
  const [checkedItems, setCheckedItems] = useState<string[]>(() => {
    if (typeof window !== 'undefined') {
      const currentPlan = readCurrentWeeklyPlan();
      return readCheckedItems(getCheckedItemsKey(currentPlan));
    }
    return [];
  });
  const [checkedPantryItems, setCheckedPantryItems] = useState<string[]>(() => {
    if (typeof window !== 'undefined') {
      const stored = localStorage.getItem('checkedPantryItemsV1');
      if (stored) {
        try {
          const parsed = JSON.parse(stored);
          if (Array.isArray(parsed) && parsed.every((x) => typeof x === 'string')) return parsed;
        } catch {}
      }
    }
    return [];
  });

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [language, setLanguage] = useState('English');
  const [inspectingIngredient, setInspectingIngredient] = useState<string | null>(null);

  const [showAddFridgeModal, setShowAddFridgeModal] = useState(false);
  const [showClearFridgeModal, setShowClearFridgeModal] = useState(false);
  const [showClearShoppingModal, setShowClearShoppingModal] = useState(false);
  const [showClearPantryModal, setShowClearPantryModal] = useState(false);
  const [showPantrySuggestionsDrawer, setShowPantrySuggestionsDrawer] = useState(false);

  const [userShoppingItems, setUserShoppingItems] = useState<UserShoppingItem[]>(() => {
    if (typeof window !== 'undefined') {
      const stored = localStorage.getItem('userShoppingItemsV1');
      if (stored) {
        try {
          const parsed = JSON.parse(stored);
          if (Array.isArray(parsed)) return parsed;
        } catch {}
      }
    }
    return [];
  });

  const [dismissedShoppingItems, setDismissedShoppingItems] = useState<string[]>(() => {
    if (typeof window !== 'undefined') {
      const stored = localStorage.getItem('dismissedShoppingItemsV1');
      if (stored) {
        try {
          const parsed = JSON.parse(stored);
          if (Array.isArray(parsed)) return parsed;
        } catch {}
      }
    }
    return [];
  });

  const [quantityOverrides, setQuantityOverrides] = useState<Record<string, string>>(() => {
    if (typeof window !== 'undefined') {
      const stored = localStorage.getItem('shoppingQuantityOverridesV1');
      if (stored) {
        try {
          const parsed = JSON.parse(stored);
          if (parsed && typeof parsed === 'object') return parsed;
        } catch {}
      }
    }
    return {};
  });

  const [editingItemKey, setEditingItemKey] = useState<string | null>(null);
  const [editingQuantityValue, setEditingQuantityValue] = useState<string>('');
  const [newCustomItemName, setNewCustomItemName] = useState('');
  const [newCustomItemQty, setNewCustomItemQty] = useState('');
  const [cartSubTab, setCartSubTab] = useState<'fridge' | 'pantry'>('fridge');

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    setNotice('');
  }, [activeTab]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(''), 4000);
    return () => clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showClearShoppingModal) setShowClearShoppingModal(false);
        if (showClearPantryModal) setShowClearPantryModal(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showClearShoppingModal, showClearPantryModal]);

  const fetchKitchenData = useCallback(async (lang = language) => {
    setLoading(true);
    setError('');
    setLoadError(false);
    try {
      const [inventoryResponse, alertsResponse] = await Promise.all([
        fetch(`/api/inventory?lang=${encodeURIComponent(lang)}`),
        fetch('/api/shopping-list?lang=English'),
      ]);
      const [inventoryData, alertsData] = await Promise.all([
        inventoryResponse.json(),
        alertsResponse.json(),
      ]);

      if (!inventoryResponse.ok) {
        throw new Error(inventoryData.error || 'Failed to load inventory');
      }
      setInventory(Array.isArray(inventoryData.items) ? inventoryData.items : []);
      if (alertsResponse.ok) {
        setAlerts(Array.isArray(alertsData.items) ? alertsData.items : []);
      }
    } catch (fetchError) {
      console.error('Failed to load kitchen data:', fetchError);
      setLoadError(true);
      setError(UI_TRANSLATIONS[lang]?.loadShoppingError || UI_TRANSLATIONS.English.loadShoppingError);
    } finally {
      setLoading(false);
    }
  }, [language]);

  useEffect(() => {
    const storedLang = localStorage.getItem('appLanguage') || 'English';
    setLanguage(storedLang);
    const currentPlan = readCurrentWeeklyPlan();
    setPlan(currentPlan);
    setCheckedItems(readCheckedItems(getCheckedItemsKey(currentPlan)));

    const handleLanguageChange = (event: Event) => {
      setLanguage((event as CustomEvent<string>).detail);
    };
    const handlePlanChange = () => {
      const latestPlan = readCurrentWeeklyPlan();
      setPlan(latestPlan);
      setCheckedItems(readCheckedItems(getCheckedItemsKey(latestPlan)));
    };
    const handleAuthChange = () => void fetchKitchenData(localStorage.getItem('appLanguage') || 'English');
    window.addEventListener('languageChange', handleLanguageChange);
    window.addEventListener('userAuthChange', handleAuthChange);
    window.addEventListener('weeklyPlanChange', handlePlanChange);
    window.addEventListener('storage', handlePlanChange);
    return () => {
      window.removeEventListener('languageChange', handleLanguageChange);
      window.removeEventListener('userAuthChange', handleAuthChange);
      window.removeEventListener('weeklyPlanChange', handlePlanChange);
      window.removeEventListener('storage', handlePlanChange);
    };
  }, [fetchKitchenData]);

  useEffect(() => {
    void fetchKitchenData(language);
  }, [fetchKitchenData, language]);

  const t = UI_TRANSLATIONS[language] || UI_TRANSLATIONS.English;
  const fridgeInventory = useMemo(
    () => inventory.filter((item) => (item.category || '').toLowerCase() !== 'pantry'),
    [inventory]
  );
  const pantryInventory = useMemo(
    () => inventory.filter((item) => (item.category || '').toLowerCase() === 'pantry'),
    [inventory]
  );
  const analysis = useMemo(
    () => calculateWeeklyShopping(plan, inventory.filter((item) => item.quantity > 0).map((item) => item.name)),
    [plan, inventory]
  );
  const checkedSet = useMemo(() => new Set(checkedItems), [checkedItems]);
  const dismissedSet = useMemo(() => new Set(dismissedShoppingItems), [dismissedShoppingItems]);
  const formatItem = (name: string) => (language === 'Tamil' ? toTamilItemName(name) : name);

  const saveUserShoppingItems = (items: UserShoppingItem[]) => {
    setUserShoppingItems(items);
    localStorage.setItem('userShoppingItemsV1', JSON.stringify(items));
  };

  const saveQuantityOverrides = (overrides: Record<string, string>) => {
    setQuantityOverrides(overrides);
    localStorage.setItem('shoppingQuantityOverridesV1', JSON.stringify(overrides));
  };

  const displayShoppingItems = useMemo(() => {
    const baseItems = analysis.toPurchase
      .filter((item) => !dismissedSet.has(item.item.toLowerCase()))
      .map((item) => {
        const key = item.item.toLowerCase();
        return {
          id: `plan:${key}`,
          item: item.item,
          quantity: quantityOverrides[key] !== undefined ? quantityOverrides[key] : item.quantity,
          isPantry: false,
          isCustom: false,
        };
      });

    const userItemsMapped = userShoppingItems
      .filter((item) => !dismissedSet.has(item.item.toLowerCase()))
      .map((item) => {
        const key = item.item.toLowerCase();
        return {
          ...item,
          quantity: quantityOverrides[key] !== undefined ? quantityOverrides[key] : item.quantity,
        };
      });

    return [...userItemsMapped.slice().reverse(), ...baseItems];
  }, [analysis.toPurchase, userShoppingItems, quantityOverrides, dismissedSet]);

  const uncheckedItems = displayShoppingItems.filter((item) => !checkedSet.has(item.item.toLowerCase()));

  const buildShareText = () => {
    return formatWeeklyShoppingShareText(
      t.shareTitle,
      uncheckedItems.map((item) => {
        let suffix = '';
        if (item.isPantry) suffix = ` (${t.pantryStapleBadge || 'Pantry Staple'})`;
        return {
          ...item,
          item: `${formatItem(item.item)}${suffix}`,
          quantity: item.quantity,
        };
      }),
      t.quantityNotSpecified
    );
  };

  const isPantryAddedToShopping = useCallback(
    (stapleName: string) => {
      const norm = stapleName.toLowerCase();
      return (
        userShoppingItems.some((u) => u.item.toLowerCase() === norm) ||
        analysis.toPurchase.some((p) => p.item.toLowerCase() === norm)
      );
    },
    [userShoppingItems, analysis.toPurchase]
  );

  const togglePantryInShoppingList = (stapleName: string, e?: React.SyntheticEvent) => {
    const norm = stapleName.toLowerCase();
    const existingIndex = userShoppingItems.findIndex((u) => u.item.toLowerCase() === norm);
    if (existingIndex >= 0) {
      const updated = userShoppingItems.filter((_, idx) => idx !== existingIndex);
      saveUserShoppingItems(updated);
      setNotice(language === 'Tamil' ? `${formatItem(stapleName)} பட்டியலிலிருந்து நீக்கப்பட்டது` : `Removed ${stapleName} from To Buy`);
    } else if (analysis.toPurchase.some((p) => p.item.toLowerCase() === norm)) {
      setNotice(language === 'Tamil' ? `${formatItem(stapleName)} ஏற்கனவே பட்டியலில் உள்ளது` : `${stapleName} is already in To Buy`);
    } else {
      if (e?.currentTarget) {
        triggerSparklesAtElement(e.currentTarget as HTMLElement, 'celebrate');
      }
      // Uncheck "in pantry" since user marked it as needing to be bought
      if (checkedPantrySet.has(norm)) {
        const updatedPantry = checkedPantryItems.filter((p) => p !== norm);
        setCheckedPantryItems(updatedPantry);
        localStorage.setItem('checkedPantryItemsV1', JSON.stringify(updatedPantry));
      }
      const bulkQty = getDefaultPantryBulkQuantity(stapleName);
      const updated: UserShoppingItem[] = [
        ...userShoppingItems,
        {
          id: `pantry:${norm}`,
          item: stapleName,
          quantity: bulkQty,
          isPantry: true,
          isCustom: false,
        },
      ];
      saveUserShoppingItems(updated);
      setNotice(language === 'Tamil' ? `${formatItem(stapleName)} (${bulkQty}) வாங்க வேண்டிய பட்டியலில் சேர்க்கப்பட்டது` : `Added ${stapleName} (${bulkQty}) to To Buy`);
    }
  };

  const handleAddAllPantrySuggestions = (e?: React.SyntheticEvent) => {
    if (e?.currentTarget) {
      triggerSparklesAtElement(e.currentTarget as HTMLElement, 'celebrate');
    }
    const newItems: UserShoppingItem[] = [...userShoppingItems];
    let addedCount = 0;
    for (const staple of analysis.pantryChecklist) {
      const norm = staple.toLowerCase();
      if (!newItems.some((u) => u.item.toLowerCase() === norm) && !analysis.toPurchase.some((p) => p.item.toLowerCase() === norm)) {
        newItems.push({
          id: `pantry:${norm}`,
          item: staple,
          quantity: getDefaultPantryBulkQuantity(staple),
          isPantry: true,
          isCustom: false,
        });
        addedCount++;
      }
    }
    saveUserShoppingItems(newItems);
    setNotice(
      addedCount > 0
        ? language === 'Tamil'
          ? `${addedCount} மளிகைப் பொருட்கள் பட்டியலில் சேர்க்கப்பட்டன`
          : `Added ${addedCount} pantry staples to shopping list`
        : t.allPantryAddedNotice
    );
  };

  const handleRemoveShoppingItem = (item: UserShoppingItem) => {
    const norm = item.item.toLowerCase();
    if (item.isPantry || item.isCustom) {
      const updated = userShoppingItems.filter((u) => u.id !== item.id && u.item.toLowerCase() !== norm);
      saveUserShoppingItems(updated);
    } else {
      const nextDismissed = Array.from(new Set([...dismissedShoppingItems, norm]));
      setDismissedShoppingItems(nextDismissed);
      localStorage.setItem('dismissedShoppingItemsV1', JSON.stringify(nextDismissed));
    }
    setNotice(language === 'Tamil' ? `${formatItem(item.item)} பட்டியலிலிருந்து நீக்கப்பட்டது` : `Removed ${item.item} from To Buy`);
  };

  const handleAddToShoppingByName = (itemName: string) => {
    const trimmed = itemName.trim();
    if (!trimmed) return;
    const norm = trimmed.toLowerCase();
    if (dismissedSet.has(norm)) {
      const nextDismissed = dismissedShoppingItems.filter((d) => d !== norm);
      setDismissedShoppingItems(nextDismissed);
      localStorage.setItem('dismissedShoppingItemsV1', JSON.stringify(nextDismissed));
    }
    if (userShoppingItems.some((u) => u.item.toLowerCase() === norm) || analysis.toPurchase.some((p) => p.item.toLowerCase() === norm)) {
      setNotice(language === 'Tamil' ? `${formatItem(trimmed)} ஏற்கனவே பட்டியலில் உள்ளது` : `${trimmed} is already in To Buy`);
      return;
    }
    saveUserShoppingItems([
      ...userShoppingItems,
      {
        id: `custom:${Date.now()}`,
        item: trimmed,
        isPantry: false,
        isCustom: true,
      },
    ]);
    setNotice(language === 'Tamil' ? `${formatItem(trimmed)} வாங்க வேண்டிய பட்டியலில் சேர்க்கப்பட்டது` : `Added ${trimmed} to To Buy`);
  };

  const handleMoveToStorage = async (item: UserShoppingItem, target: 'fridge' | 'pantry', e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (e?.currentTarget) {
      triggerSparklesAtElement(e.currentTarget as HTMLElement, 'celebrate');
    }
    const targetCategory = target === 'pantry' ? 'Pantry' : 'Produce';
    try {
      const res = await fetch('/api/inventory', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: item.item,
          category: targetCategory,
          quantity: 1,
        }),
      });
      const data = await res.json();
      if (res.ok && data.item) {
        setInventory((prev) => [data.item, ...prev.filter((i) => i.id !== data.item.id)]);
        if (item.isCustom || item.isPantry) {
          saveUserShoppingItems(userShoppingItems.filter((u) => u.id !== item.id && u.item.toLowerCase() !== item.item.toLowerCase()));
        } else {
          const norm = item.item.toLowerCase();
          const nextDismissed = Array.from(new Set([...dismissedShoppingItems, norm]));
          setDismissedShoppingItems(nextDismissed);
          localStorage.setItem('dismissedShoppingItemsV1', JSON.stringify(nextDismissed));
        }
        setNotice(
          target === 'pantry'
            ? (language === 'Tamil' ? `${formatItem(item.item)} மளிகையில் சேர்க்கப்பட்டது` : `Moved ${item.item} to Pantry`)
            : (language === 'Tamil' ? `${formatItem(item.item)} ஃபிரிட்ஜில் சேர்க்கப்பட்டது` : `Moved ${item.item} to Fridge`)
        );
      }
    } catch (err) {
      console.error('Failed to move shopping item to inventory:', err);
    }
  };

  const handleStartEdit = (itemName: string, currentQty: string) => {
    setEditingItemKey(itemName.toLowerCase());
    setEditingQuantityValue(currentQty || '');
  };

  const handleSaveEdit = (itemName: string) => {
    const key = itemName.toLowerCase();
    const newOverrides = { ...quantityOverrides, [key]: editingQuantityValue.trim() };
    saveQuantityOverrides(newOverrides);
    setEditingItemKey(null);
  };

  const handleAddCustomItem = (e?: React.SyntheticEvent) => {
    const trimmedName = newCustomItemName.trim();
    if (!trimmedName) return;
    if (e?.currentTarget) {
      triggerSparklesAtElement(e.currentTarget as HTMLElement, 'celebrate');
    }
    const updated: UserShoppingItem[] = [
      ...userShoppingItems,
      {
        id: `custom:${Date.now()}`,
        item: trimmedName,
        quantity: newCustomItemQty.trim() || undefined,
        isPantry: false,
        isCustom: true,
      },
    ];
    saveUserShoppingItems(updated);
    setNewCustomItemName('');
    setNewCustomItemQty('');
    setNotice(language === 'Tamil' ? `${trimmedName} பட்டியலில் சேர்க்கப்பட்டது` : `Added ${trimmedName} to shopping list`);
  };

  const handleShare = async () => {
    const text = buildShareText();
    if (!text) {
      setNotice(t.shoppingListEmpty);
      return;
    }
    setNotice('');
    if (
      typeof window !== 'undefined' &&
      (window as unknown as { AndroidShareBridge?: { shareText?: (title: string, text: string) => boolean } })
        .AndroidShareBridge?.shareText
    ) {
      try {
        const ok = (window as unknown as { AndroidShareBridge: { shareText: (title: string, text: string) => boolean } }).AndroidShareBridge.shareText(t.shareTitle, text);
        if (ok) {
          setNotice(t.shoppingListShared);
          return;
        }
      } catch {}
    }
    if (Capacitor.isNativePlatform()) {
      try {
        await Share.share({
          title: t.shareTitle,
          text,
          dialogTitle: t.shareShoppingList,
        });
        setNotice(t.shoppingListShared);
      } catch (shareError) {
        if (isAbortError(shareError)) return;
        try {
          await copyTextToClipboard(text);
          setNotice(t.shoppingListCopied);
          setError('');
        } catch {
          setError(t.shareShoppingError);
        }
      }
      return;
    }
    if (!navigator.share) {
      await handleCopy();
      return;
    }
    try {
      await navigator.share({ title: t.shareTitle, text });
      setNotice(t.shoppingListShared);
    } catch (shareError) {
      if (!isAbortError(shareError)) {
        try {
          await copyTextToClipboard(text);
          setNotice(t.shoppingListCopied);
          setError('');
        } catch {
          setError(t.shareShoppingError);
        }
      }
    }
  };

  const handleCopy = async () => {
    const text = buildShareText();
    if (!text) {
      setNotice(t.shoppingListEmpty);
      return;
    }
    try {
      await copyTextToClipboard(text);
      setNotice(t.shoppingListCopied);
      setError('');
    } catch {
      setError(t.copyShoppingError);
    }
  };

  const toggleItemChecked = (itemName: string, e?: React.ChangeEvent) => {
    const key = itemName.toLowerCase();
    const willCheck = !checkedSet.has(key);
    if (willCheck && e) {
      triggerSparklesAtElement(e.currentTarget as HTMLElement, 'celebrate');
    }
    const updated = willCheck ? [...checkedItems, key] : checkedItems.filter((item) => item !== key);
    setCheckedItems(updated);
    localStorage.setItem(getCheckedItemsKey(plan), JSON.stringify(updated));
  };

  const checkedPantrySet = useMemo(() => new Set(checkedPantryItems), [checkedPantryItems]);
  const pantryCategories = useMemo(() => groupPantryItems(analysis.pantryChecklist), [analysis.pantryChecklist]);
  const totalPantryCount = analysis.pantryChecklist.length;
  const inStockPantryCount = analysis.pantryChecklist.filter((item) => checkedPantrySet.has(item.toLowerCase())).length;

  const togglePantryChecked = (itemName: string, e?: React.SyntheticEvent) => {
    const key = itemName.toLowerCase();
    const willCheck = !checkedPantrySet.has(key);
    if (willCheck && e?.currentTarget) {
      triggerSparklesAtElement(e.currentTarget as HTMLElement, 'celebrate');
    }
    const updated = willCheck ? [...checkedPantryItems, key] : checkedPantryItems.filter((item) => item !== key);
    setCheckedPantryItems(updated);
    localStorage.setItem('checkedPantryItemsV1', JSON.stringify(updated));
    if (willCheck && userShoppingItems.some((u) => u.item.toLowerCase() === key && u.isPantry)) {
      saveUserShoppingItems(userShoppingItems.filter((u) => !(u.item.toLowerCase() === key && u.isPantry)));
    }
  };

  const handleConfirmClearShoppingList = () => {
    saveCurrentWeeklyPlan([]);
    setPlan([]);
    setCheckedItems([]);
    saveUserShoppingItems([]);
    saveQuantityOverrides({});
    setDismissedShoppingItems([]);
    localStorage.removeItem('userShoppingItemsV1');
    localStorage.removeItem('shoppingQuantityOverridesV1');
    localStorage.removeItem('dismissedShoppingItemsV1');
    setShowClearShoppingModal(false);
    setNotice(t.clearShoppingListSuccess || (language === 'Tamil' ? 'ஷாப்பிங் பட்டியல் மற்றும் உணவு திட்டம் அழிக்கப்பட்டது' : 'Shopping list and weekly meal plan cleared'));
  };

  const handleResetCheckedShopping = () => {
    setCheckedItems([]);
    localStorage.setItem(getCheckedItemsKey(plan), JSON.stringify([]));
    setNotice(language === 'Tamil' ? 'தேர்வு செய்த பொருட்கள் மீட்டமைக்கப்பட்டன' : 'Checked items reset');
  };

  const handleConfirmClearPantry = () => {
    setCheckedPantryItems([]);
    localStorage.removeItem('checkedPantryItemsV1');
    setShowClearPantryModal(false);
    setNotice(t.clearPantrySuccess || (language === 'Tamil' ? 'மளிகைப் பொருள் பட்டியல் மீட்டமைக்கப்பட்டது' : 'Pantry checklist reset'));
  };

  return (
    <div className="shopping-container">
      <header className="dashboard-header shopping-compact-header">
        <div className="shopping-top-row">
          <div className="shopping-title-wrap">
            <h1 className="page-title">
              {activeTab === 'fridge'
                ? t.inventoryTitle
                : t.shoppingTitle}
            </h1>
            {loading && (
              <span className="spinner" style={{ width: '16px', height: '16px', borderWidth: '2px' }} aria-label={t.loadingShopping} />
            )}
          </div>

          <div className="shopping-icon-toolbar">
            {(activeTab === 'fridge' || activeTab === 'pantry') ? (
              <>
                <button
                  type="button"
                  className="shopping-icon-btn primary"
                  onClick={(e) => {
                    triggerSparklesAtElement(e.currentTarget, 'open');
                    setShowAddFridgeModal(true);
                  }}
                  title={t.quickAddItem || 'Add Item'}
                  aria-label={t.quickAddItem || 'Add Item'}
                >
                  <span className="sib-icon" aria-hidden="true" style={{ fontWeight: 800, fontSize: '1.25rem', lineHeight: 0.9, color: '#ffffff' }}>+</span>
                  <span className="sib-label">{language === 'Tamil' ? 'சேர்' : 'Add'}</span>
                </button>
                {activeTab === 'fridge' && fridgeInventory.length > 0 && (
                  <button
                    type="button"
                    className="shopping-icon-btn danger"
                    onClick={() => setShowClearFridgeModal(true)}
                    title={t.clearInventory || 'Clear Inventory'}
                    aria-label={t.clearInventory || 'Clear Inventory'}
                  >
                    <span className="sib-icon" aria-hidden="true">🗑️</span>
                    <span className="sib-label">{language === 'Tamil' ? 'அழி' : 'Clear'}</span>
                  </button>
                )}
              </>
            ) : (
              <>
                {plan.length > 0 && analysis.pantryChecklist.length > 0 && (
                  <button
                    type="button"
                    className={`shopping-icon-btn ${showPantrySuggestionsDrawer ? 'active' : ''}`}
                    onClick={() => {
                      if (activeTab !== 'cart') {
                        setActiveTab('cart');
                        setShowPantrySuggestionsDrawer(true);
                      } else {
                        setShowPantrySuggestionsDrawer((v) => !v);
                      }
                    }}
                    title={t.pantrySuggestionsTitle}
                    aria-label={t.pantrySuggestionsTitle}
                  >
                    <span className="sib-icon" aria-hidden="true">💡</span>
                    <span className="sib-label">{language === 'Tamil' ? 'குறிப்பு' : 'Tips'}</span>
                  </button>
                )}
                {(displayShoppingItems.length > 0 || plan.length > 0) && (
                  <>
                    <button
                      type="button"
                      className="shopping-icon-btn"
                      style={{ background: '#e6f4f5', borderColor: '#245961', color: '#183e44' }}
                      onClick={() => void handleShare()}
                      title={t.shareShoppingList}
                      aria-label={t.shareShoppingList}
                    >
                      <span className="sib-icon" aria-hidden="true">📤</span>
                      <span className="sib-label">{language === 'Tamil' ? 'பகிர்' : 'Share'}</span>
                    </button>
                    <button
                      type="button"
                      className="shopping-icon-btn"
                      onClick={() => void handleCopy()}
                      title={t.copyShoppingList}
                      aria-label={t.copyShoppingList}
                    >
                      <span className="sib-icon" aria-hidden="true">📋</span>
                      <span className="sib-label">{language === 'Tamil' ? 'நகல்' : 'Copy'}</span>
                    </button>
                    {checkedItems.length > 0 && (
                      <button
                        type="button"
                        className="shopping-icon-btn"
                        onClick={handleResetCheckedShopping}
                        title={`${t.resetCheckedShopping || 'Reset Checked'} (${checkedItems.length})`}
                        aria-label={t.resetCheckedShopping || 'Reset Checked Items'}
                      >
                        <span className="sib-icon" aria-hidden="true">🧹</span>
                        <span className="sib-label">{language === 'Tamil' ? 'நீக்கு' : 'Reset'}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      className="shopping-icon-btn danger"
                      onClick={() => setShowClearShoppingModal(true)}
                      title={t.clearShoppingList || 'Clear Shopping List'}
                      aria-label={t.clearShoppingList || 'Clear Shopping List'}
                    >
                      <span className="sib-icon" aria-hidden="true">🗑️</span>
                      <span className="sib-label">{language === 'Tamil' ? 'அழி' : 'Clear'}</span>
                    </button>
                  </>
                )}
              </>
            )}
          </div>
        </div>

        {/* Top-Level Kitchen Sections: Available | To Buy | Alerts */}
        <div
          className="shopping-tabs-bar"
          role="tablist"
          aria-label="Kitchen sections"
          style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'fridge' || activeTab === 'pantry'}
            className={`shopping-tab-btn ${activeTab === 'fridge' || activeTab === 'pantry' ? 'active' : ''}`}
            onClick={() => {
              if (activeTab !== 'fridge' && activeTab !== 'pantry') setActiveTab('fridge');
            }}
          >
            <span className="ktab-top">📦 {inventory.filter((i) => i.quantity > 0).length}/{inventory.length}</span>
            <span className="ktab-label">{language === 'Tamil' ? 'கையிருப்பு' : 'Available'}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'cart'}
            className={`shopping-tab-btn ${activeTab === 'cart' ? 'active' : ''}`}
            onClick={() => setActiveTab('cart')}
          >
            <span className="ktab-top">🛒 {displayShoppingItems.length - uncheckedItems.length}/{displayShoppingItems.length}</span>
            <span className="ktab-label">{language === 'Tamil' ? 'வாங்க' : 'To Buy'}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'alerts'}
            className={`shopping-tab-btn ${activeTab === 'alerts' ? 'active' : ''}`}
            onClick={() => setActiveTab('alerts')}
          >
            <span className="ktab-top">⚠️ {alerts.length}</span>
            <span className="ktab-label">{language === 'Tamil' ? 'எச்சரிக்கை' : 'Alerts'}</span>
          </button>
        </div>

        {/* Sub-tabs underneath Available: Fridge | Pantry */}
        {(activeTab === 'fridge' || activeTab === 'pantry') && (
          <div
            role="tablist"
            aria-label="Available storage sections"
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
              gap: '6px',
              marginTop: '8px',
              background: '#f6eadb',
              padding: '4px',
              borderRadius: '9px',
              border: '1px solid rgba(45, 110, 119, 0.16)',
            }}
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'fridge'}
              onClick={() => setActiveTab('fridge')}
              style={{
                padding: '9px 8px',
                borderRadius: '7px',
                border: 'none',
                fontSize: '0.88rem',
                fontWeight: 700,
                cursor: 'pointer',
                background: activeTab === 'fridge' ? '#245961' : 'transparent',
                color: activeTab === 'fridge' ? '#ffffff' : '#5c4d42',
                whiteSpace: 'nowrap',
              }}
            >
              🧊 {language === 'Tamil' ? 'ஃபிரிட்ஜ்' : 'Fridge'} ({fridgeInventory.filter((i) => i.quantity > 0).length}/{fridgeInventory.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'pantry'}
              onClick={() => setActiveTab('pantry')}
              style={{
                padding: '9px 8px',
                borderRadius: '7px',
                border: 'none',
                fontSize: '0.88rem',
                fontWeight: 700,
                cursor: 'pointer',
                background: activeTab === 'pantry' ? '#245961' : 'transparent',
                color: activeTab === 'pantry' ? '#ffffff' : '#5c4d42',
                whiteSpace: 'nowrap',
              }}
            >
              🧂 {language === 'Tamil' ? 'மளிகை' : 'Pantry'} ({pantryInventory.length})
            </button>
          </div>
        )}
      </header>

      {error && activeTab !== 'fridge' && (
        <div className="shopping-error" role="alert">
          <span>{error}</span>
          <button type="button" className="btn-secondary btn-sm" onClick={() => void fetchKitchenData(language)}>
            {t.retry}
          </button>
        </div>
      )}
      {notice && <p className="shopping-notice" role="status">{notice}</p>}

      {activeTab === 'fridge' && (
        <FridgeInventoryPanel
          items={fridgeInventory}
          setItems={setInventory}
          loading={loading}
          loadError={loadError}
          language={language}
          showAddModal={showAddFridgeModal}
          setShowAddModal={setShowAddFridgeModal}
          showClearModal={showClearFridgeModal}
          setShowClearModal={setShowClearFridgeModal}
          onRefreshInventory={() => void fetchKitchenData(language)}
          onAddToShopping={handleAddToShoppingByName}
          defaultCategory="Produce"
          showMealPlannerCta={true}
        />
      )}

      {activeTab === 'cart' && (
        <section className="shopping-section">
          {showPantrySuggestionsDrawer && plan.length > 0 && analysis.pantryChecklist.length > 0 && (
            <div className="pantry-suggestions-box glass-pane" style={{ marginBottom: '12px' }}>
              <div className="pantry-suggestions-header">
                <div className="pantry-suggestions-title-wrap">
                  <span className="pantry-suggestions-icon" aria-hidden="true">💡</span>
                  <div>
                    <h3 className="pantry-suggestions-title">{t.pantrySuggestionsTitle}</h3>
                    <p className="pantry-suggestions-desc">{t.pantrySuggestionsSubtitle}</p>
                  </div>
                </div>
                {analysis.pantryChecklist.some((s) => !isPantryAddedToShopping(s)) && (
                  <button
                    type="button"
                    className="btn-secondary btn-sm"
                    onClick={handleAddAllPantrySuggestions}
                    title={t.addAllPantrySuggestions}
                    style={{ minHeight: '34px', fontSize: '0.80rem' }}
                  >
                    ➕ {t.addAllPantrySuggestions}
                  </button>
                )}
              </div>
              <div className="pantry-suggestions-chips">
                {analysis.pantryChecklist.map((staple) => {
                  const isAdded = isPantryAddedToShopping(staple);
                  const imageSrc = getIngredientImage(staple);
                  const defaultQty = getDefaultPantryBulkQuantity(staple);
                  return (
                    <div key={staple} className={`pantry-suggestion-chip ${isAdded ? 'chip-added' : ''}`}>
                      <img
                        src={imageSrc || '/images/ingredients/standard-ingredient.svg'}
                        alt={staple}
                        className="chip-thumb"
                        loading="lazy"
                        onError={(e) => {
                          const target = e.currentTarget as HTMLImageElement;
                          target.onerror = null;
                          target.src = '/images/ingredients/standard-ingredient.svg';
                        }}
                      />
                      <span className="chip-name" title={formatItem(staple)}>
                        {formatItem(staple)}
                      </span>
                      <span className="chip-bulk-qty">{defaultQty}</span>
                      <button
                        type="button"
                        className={`chip-add-btn ${isAdded ? 'btn-added' : ''}`}
                        onClick={(e) => togglePantryInShoppingList(staple, e)}
                        aria-label={`Add ${formatItem(staple)} to shopping list`}
                      >
                        {isAdded ? t.addedToShoppingList : t.addToShoppingList}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="add-custom-item-bar glass-pane" style={{ marginTop: 0, marginBottom: '12px' }}>
            <input
              type="text"
              placeholder={t.itemNamePlaceholder}
              value={newCustomItemName}
              onChange={(e) => setNewCustomItemName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleAddCustomItem(e);
              }}
              className="custom-item-name-input"
            />
            <input
              type="text"
              placeholder={t.itemQtyPlaceholder}
              value={newCustomItemQty}
              onChange={(e) => setNewCustomItemQty(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleAddCustomItem(e);
              }}
              className="custom-item-qty-input"
            />
            <button
              type="button"
              className="btn-primary custom-add-btn"
              onClick={handleAddCustomItem}
              disabled={!newCustomItemName.trim()}
              title={t.addCustomItem || 'Add item'}
              aria-label={t.addCustomItem || 'Add item'}
              style={{ fontWeight: 800, fontSize: '1.3rem', color: '#ffffff' }}
            >
              +
            </button>
          </div>

          {uncheckedItems.length > 0 && (
            <div
              role="tablist"
              aria-label="Filter To Buy by Fridge or Pantry"
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                gap: '6px',
                marginBottom: '12px',
                background: '#f6eadb',
                padding: '4px',
                borderRadius: '9px',
                border: '1px solid rgba(45, 110, 119, 0.16)',
              }}
            >
              {([
                { id: 'fridge', label: `🧊 ${language === 'Tamil' ? 'ஃபிரிட்ஜ்' : 'Fridge'} (${uncheckedItems.filter((i) => !i.isPantry).length})` },
                { id: 'pantry', label: `🧂 ${language === 'Tamil' ? 'மளிகை' : 'Pantry'} (${uncheckedItems.filter((i) => Boolean(i.isPantry)).length})` },
              ] as const).map((sub) => (
                <button
                  key={sub.id}
                  type="button"
                  role="tab"
                  aria-selected={cartSubTab === sub.id}
                  onClick={() => setCartSubTab(sub.id)}
                  style={{
                    padding: '7px 6px',
                    borderRadius: '7px',
                    border: 'none',
                    fontSize: '0.80rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    background: cartSubTab === sub.id ? '#245961' : 'transparent',
                    color: cartSubTab === sub.id ? '#ffffff' : '#5c4d42',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {sub.label}
                </button>
              ))}
            </div>
          )}

          {plan.length === 0 && userShoppingItems.length === 0 ? (
            <div className="shopping-empty glass-pane">
              <h3>{t.noWeeklyPlan}</h3>
              <p>{t.createWeeklyPlan}</p>
              <Link href="/recipes" className="btn-primary">{t.recipesTab}</Link>
            </div>
          ) : displayShoppingItems.length === 0 ? (
            <div className="shopping-empty glass-pane">
              <p>{t.noPlannedItems}</p>
            </div>
          ) : uncheckedItems.length === 0 ? (
            <div className="shopping-empty glass-pane">
              <h3>🎉 {language === 'Tamil' ? 'அனைத்து பொருட்களும் வாங்கப்பட்டன!' : 'All items bought!'}</h3>
              <p>{displayShoppingItems.length} / {displayShoppingItems.length}</p>
              <button type="button" className="btn-secondary btn-sm" onClick={handleResetCheckedShopping}>
                🧹 {t.resetCheckedShopping || 'Reset Checked'}
              </button>
            </div>
          ) : (
            <ul className="plan-shopping-list">
              {uncheckedItems
                .filter((item) => (cartSubTab === 'pantry' ? Boolean(item.isPantry) : !item.isPantry))
                .map((item) => {
                const itemKey = item.item.toLowerCase();
                const checked = checkedSet.has(itemKey);
                const imageSrc = getIngredientImage(item.item);
                const currentQty = item.quantity;
                const isEditing = editingItemKey === itemKey;

                return (
                  <li key={item.id || item.item} className={`plan-shopping-row ${checked ? 'checked' : ''}`}>
                    <label className="plan-shopping-label">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => toggleItemChecked(item.item, e)}
                      />
                      <div
                        className="pantry-item-thumb-bowl"
                        aria-hidden="true"
                        title="Click to view large photo & visual guide"
                        onClick={(e) => {
                          e.stopPropagation();
                          e.preventDefault();
                          setInspectingIngredient(item.item);
                        }}
                      >
                        <img
                          src={imageSrc || '/images/ingredients/standard-ingredient.svg'}
                          alt={item.item}
                          className="pantry-item-thumb-img"
                          loading="lazy"
                          onError={(e) => {
                            const target = e.currentTarget as HTMLImageElement;
                            target.onerror = null;
                            target.src = '/images/ingredients/standard-ingredient.svg';
                          }}
                        />
                      </div>
                      <div className="plan-shopping-name-col">
                        <span className="plan-shopping-name" title={formatItem(item.item)}>
                          {formatItem(item.item)}
                        </span>
                        {item.isPantry && <span className="pantry-staple-tag">{t.pantryStapleBadge}</span>}
                        {item.isCustom && <span className="custom-item-tag">{t.customItemBadge}</span>}
                      </div>
                    </label>

                    <div className="plan-shopping-right-col">
                      {isEditing ? (
                        <div className="inline-edit-wrap" onClick={(e) => e.stopPropagation()}>
                          <input
                            type="text"
                            value={editingQuantityValue}
                            onChange={(e) => setEditingQuantityValue(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') handleSaveEdit(item.item);
                              if (e.key === 'Escape') setEditingItemKey(null);
                            }}
                            placeholder="e.g. 500g, 1 kg"
                            className="inline-edit-input"
                            autoFocus
                          />
                          <div className="inline-edit-presets">
                            {['250g', '500g', '1 kg', '1 L', '1 pkt'].map((preset) => (
                              <button key={preset} type="button" className="preset-btn" onClick={() => setEditingQuantityValue(preset)}>
                                {preset}
                              </button>
                            ))}
                          </div>
                          <div className="inline-edit-actions">
                            <button type="button" className="btn-save-edit" onClick={() => handleSaveEdit(item.item)} title={t.saveQuantity}>✓</button>
                            <button type="button" className="btn-cancel-edit" onClick={() => setEditingItemKey(null)} title={t.cancelEdit}>✕</button>
                          </div>
                        </div>
                      ) : (
                        <div className="qty-display-wrap">
                          <span
                            className="plan-shopping-days editable-qty"
                            title={`${t.quantityNeeded} (Click to edit)`}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleStartEdit(item.item, currentQty || '');
                            }}
                          >
                            {currentQty || t.quantityNotSpecified}
                            <span className="qty-edit-icon" aria-hidden="true">✏️</span>
                          </span>
                          {cartSubTab === 'fridge' ? (
                            <button
                              type="button"
                              className="move-storage-btn"
                              onClick={(e) => void handleMoveToStorage(item, 'fridge', e)}
                              title={language === 'Tamil' ? 'வாங்கியதை ஃபிரிட்ஜில் சேர்' : 'Move bought item to Fridge'}
                            >
                              {language === 'Tamil' ? '→ ஃபிரிட்ஜ்' : '→ Fridge'}
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="move-storage-btn"
                              onClick={(e) => void handleMoveToStorage(item, 'pantry', e)}
                              title={language === 'Tamil' ? 'வாங்கியதை மளிகையில் சேர்' : 'Move bought item to Pantry'}
                            >
                              {language === 'Tamil' ? '→ மளிகை' : '→ Pantry'}
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn-remove-shopping-item"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleRemoveShoppingItem(item);
                            }}
                            title={t.removeItem || 'Not going to buy — remove'}
                            aria-label={`Remove ${formatItem(item.item)}`}
                          >
                            ✕
                          </button>
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      {activeTab === 'pantry' && (
        <section className="shopping-section">
          <div style={{ marginBottom: '16px' }}>
            <FridgeInventoryPanel
              items={pantryInventory}
              setItems={setInventory}
              loading={loading}
              loadError={loadError}
              language={language}
              showAddModal={showAddFridgeModal}
              setShowAddModal={setShowAddFridgeModal}
              showClearModal={showClearFridgeModal}
              setShowClearModal={setShowClearFridgeModal}
              onRefreshInventory={() => void fetchKitchenData(language)}
              onAddToShopping={handleAddToShoppingByName}
              defaultCategory="Pantry"
              showMealPlannerCta={false}
              emptyText={language === 'Tamil' ? 'உங்கள் மளிகைப் பொருட்கள் காலியாக உள்ளன. + சேர் அல்லது ஸ்கேன் பயன்படுத்தவும்.' : 'No Pantry items stocked yet. Tap + Add or Scan Pantry.'}
            />
          </div>
          {plan.length === 0 || analysis.pantryChecklist.length === 0 ? null : (
            <div className="pantry-check-panel glass-pane" style={{ marginTop: 0 }}>
              <div className="pantry-panel-header">
                <div>
                  <h3 className="pantry-panel-title">{t.checkPantryTitle}</h3>
                  <p className="selector-sub">{t.checkPantryDescription}</p>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                  {inStockPantryCount > 0 && (
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => setShowClearPantryModal(true)}
                      title={t.clearPantry || 'Reset Pantry Checks'}
                      style={{
                        minHeight: '34px',
                        fontSize: '0.82rem',
                        padding: '4px 10px',
                        color: '#b91c1c',
                        borderColor: 'rgba(185, 28, 28, 0.35)',
                        background: 'rgba(254, 242, 242, 0.85)',
                        fontWeight: 600,
                      }}
                    >
                      🧹 {t.clearPantry || (language === 'Tamil' ? 'அனைத்தையும் நீக்கு' : 'Reset Checks')}
                    </button>
                  )}
                  <div className="pantry-stats-pill" title={`${inStockPantryCount} of ${totalPantryCount} in stock`}>
                    <span className="pantry-stats-count">{inStockPantryCount} / {totalPantryCount}</span>
                    <span className="pantry-stats-label">{t.pantryStockedCount}</span>
                  </div>
                </div>
              </div>

              <div className="pantry-categories-grid">
                {pantryCategories.map((group) => {
                  const visibleItems = group.items.filter((item) => !isPantryAddedToShopping(item));
                  if (visibleItems.length === 0) return null;
                  const groupTitle = language === 'Tamil' ? group.titleTa : group.titleEn;
                  const groupStocked = visibleItems.filter((item) => checkedPantrySet.has(item.toLowerCase())).length;

                  return (
                    <div key={group.id} className="pantry-category-card">
                      <div className="pantry-category-header">
                        <div className="pantry-category-title-wrap">
                          <span className="pantry-category-icon" aria-hidden="true">{group.icon}</span>
                          <h4 className="pantry-category-name">{groupTitle}</h4>
                        </div>
                        <span className="pantry-category-badge">{groupStocked}/{visibleItems.length}</span>
                      </div>

                      <ul className="pantry-category-items">
                        {visibleItems.map((item) => {
                          const key = item.toLowerCase();
                          const isChecked = checkedPantrySet.has(key);
                          const imageSrc = getIngredientImage(item);

                          return (
                            <li
                              key={item}
                              className={`pantry-item-row ${isChecked ? 'is-stocked' : 'needs-check'}`}
                              onClick={(e) => togglePantryChecked(item, e)}
                            >
                              <div className="pantry-item-info">
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={(e) => togglePantryChecked(item, e)}
                                  onClick={(e) => e.stopPropagation()}
                                  className="pantry-item-checkbox"
                                  aria-label={`Mark ${formatItem(item)} as in pantry`}
                                />
                                <div
                                  className="pantry-item-thumb-bowl"
                                  aria-hidden="true"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    e.preventDefault();
                                    setInspectingIngredient(item);
                                  }}
                                >
                                  <img
                                    src={imageSrc || '/images/ingredients/standard-ingredient.svg'}
                                    alt={item}
                                    className="pantry-item-thumb-img"
                                    loading="lazy"
                                    onError={(e) => {
                                      const target = e.currentTarget as HTMLImageElement;
                                      target.onerror = null;
                                      target.src = '/images/ingredients/standard-ingredient.svg';
                                    }}
                                  />
                                </div>
                                <span className="pantry-item-title" title={formatItem(item)}>
                                  {formatItem(item)}
                                </span>
                              </div>

                              <div className="pantry-item-actions">
                                <button
                                  type="button"
                                  className={`pantry-add-shopping-btn ${isPantryAddedToShopping(item) ? 'is-added' : ''}`}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    togglePantryInShoppingList(item, e);
                                  }}
                                  title={isPantryAddedToShopping(item) ? t.addedToShoppingList : t.addToShoppingList}
                                  aria-label={isPantryAddedToShopping(item) ? t.addedToShoppingList : t.addToShoppingList}
                                >
                                  {isPantryAddedToShopping(item) ? '✓🛒' : '+🛒'}
                                </button>
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      )}

      {activeTab === 'alerts' && (
        <section className="shopping-section inventory-alerts-section">
          <div className="shopping-section-heading">
            <div>
              <h2>{t.inventoryAlerts}</h2>
              <p className="selector-sub">{t.inventoryAlertsDescription}</p>
            </div>
          </div>
          {alerts.length === 0 ? (
            <div className="shopping-empty glass-pane">
              <p>{t.noInventoryAlerts}</p>
            </div>
          ) : (
            <div className="shopping-list glass-pane">
              <div className="list-header">
                <span>{t.item}</span>
                <span>{t.reason}</span>
              </div>
              <ul className="list-items">
                {alerts.map((item) => (
                  <li key={item.id} className="list-row">
                    <div className="item-info">
                      <span className="item-styled-name">{formatItem(item.name)}</span>
                      <span className="item-category-tag">{language === 'Tamil' ? toTamilCategory(item.category) : item.category}</span>
                    </div>
                    <div className="item-reason" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      {item.quantity <= 0 ? (
                        <span className="reason-depleted">{t.depleted}</span>
                      ) : (
                        <span className="reason-expired">{t.expired} ({item.expirationDate})</span>
                      )}
                      <button
                        type="button"
                        className="pantry-add-shopping-btn"
                        onClick={() => handleAddToShoppingByName(item.name)}
                        title={language === 'Tamil' ? 'வாங்க வேண்டிய பட்டியலில் சேர்' : 'Add to To Buy'}
                        aria-label={`Add ${formatItem(item.name)} to To Buy`}
                      >
                        +🛒
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      {showClearShoppingModal && (
        <div className="planner-recipe-modal-backdrop" onClick={() => setShowClearShoppingModal(false)}>
          <div
            className="glass-pane"
            onClick={(e) => e.stopPropagation()}
            style={{
              background: '#ffffff',
              borderRadius: '14px',
              padding: '24px',
              maxWidth: '440px',
              width: '92%',
              boxShadow: '0 16px 40px rgba(0,0,0,0.25)',
              margin: 'auto',
              border: '1.5px solid rgba(185, 28, 28, 0.3)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '12px' }}>
              <span style={{ fontSize: '1.6rem' }}>⚠️</span>
              <h3 style={{ margin: 0, color: '#b91c1c', fontSize: '1.2rem' }}>
                {t.clearShoppingConfirmTitle || (language === 'Tamil' ? 'ஷாப்பிங் பட்டியலை அழிக்கவா?' : 'Clear Entire Shopping List?')}
              </h3>
            </div>
            <p style={{ fontSize: '0.95rem', color: '#4b5563', lineHeight: '1.5', margin: '0 0 20px 0' }}>
              {t.clearShoppingConfirmDesc || (language === 'Tamil' ? 'இது உங்கள் தனிப்பட்ட பொருட்கள் மற்றும் 7-நாள் உணவு திட்டத்தை நீக்கும்.' : 'This will clear your custom added items, checked statuses, and linked weekly meal plan.')}
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button
                type="button"
                onClick={() => setShowClearShoppingModal(false)}
                style={{ padding: '9px 16px', borderRadius: '8px', border: '1px solid #ccc', background: '#f5f5f5', cursor: 'pointer', fontWeight: 500 }}
              >
                {t.cancel || (language === 'Tamil' ? 'ரத்து' : 'Cancel')}
              </button>
              <button
                type="button"
                onClick={handleConfirmClearShoppingList}
                style={{
                  padding: '9px 18px',
                  borderRadius: '8px',
                  border: 'none',
                  background: '#dc2626',
                  color: '#ffffff',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                {t.clearShoppingConfirmBtn || (language === 'Tamil' ? 'ஆம், அனைத்தையும் அழி' : 'Yes, Clear List')}
              </button>
            </div>
          </div>
        </div>
      )}

      {showClearPantryModal && (
        <div className="planner-recipe-modal-backdrop" onClick={() => setShowClearPantryModal(false)}>
          <div
            className="glass-pane"
            onClick={(e) => e.stopPropagation()}
            style={{
              background: '#ffffff',
              borderRadius: '14px',
              padding: '24px',
              maxWidth: '440px',
              width: '92%',
              boxShadow: '0 16px 40px rgba(0,0,0,0.25)',
              margin: 'auto',
              border: '1.5px solid rgba(185, 28, 28, 0.3)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '12px' }}>
              <span style={{ fontSize: '1.6rem' }}>⚠️</span>
              <h3 style={{ margin: 0, color: '#b91c1c', fontSize: '1.2rem' }}>
                {t.clearPantryConfirmTitle || (language === 'Tamil' ? 'மளிகைப் பட்டியலை மீட்டமைக்கவா?' : 'Reset All Pantry Checks?')}
              </h3>
            </div>
            <p style={{ fontSize: '0.95rem', color: '#4b5563', lineHeight: '1.5', margin: '0 0 20px 0' }}>
              {t.clearPantryConfirmDesc || (language === 'Tamil' ? 'இது உங்கள் மளிகைப் பொருள் தேர்வுகள் அனைத்தையும் நீக்கும்.' : 'This will uncheck all in-stock kitchen pantry staples.')}
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button
                type="button"
                onClick={() => setShowClearPantryModal(false)}
                style={{ padding: '9px 16px', borderRadius: '8px', border: '1px solid #ccc', background: '#f5f5f5', cursor: 'pointer', fontWeight: 500 }}
              >
                {t.cancel || (language === 'Tamil' ? 'ரத்து' : 'Cancel')}
              </button>
              <button
                type="button"
                onClick={handleConfirmClearPantry}
                style={{
                  padding: '9px 18px',
                  borderRadius: '8px',
                  border: 'none',
                  background: '#dc2626',
                  color: '#ffffff',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                {t.clearPantryConfirmBtn || (language === 'Tamil' ? 'ஆம், மீட்டமை' : 'Yes, Reset')}
              </button>
            </div>
          </div>
        </div>
      )}

      <IngredientInspectionModal
        isOpen={Boolean(inspectingIngredient)}
        onClose={() => setInspectingIngredient(null)}
        ingredientName={inspectingIngredient || ''}
        language={language}
      />
    </div>
  );
}
