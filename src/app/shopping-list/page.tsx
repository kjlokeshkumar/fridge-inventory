"use client";

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Capacitor } from '@capacitor/core';
import { Share } from '@capacitor/share';
import './shopping.css';
import { toTamilCategory, toTamilItemName, UI_TRANSLATIONS } from '@/lib/translations';
import {
  calculateWeeklyShopping,
  formatWeeklyShoppingShareText,
  getDefaultPantryBulkQuantity,
  groupPantryItems,
  type WeeklyShoppingDay
} from '@/lib/weekly-shopping';
import { readCurrentWeeklyPlan, saveCurrentWeeklyPlan } from '@/lib/weekly-plan-storage';
import { triggerSparklesAtElement } from '@/lib/sparkles';
import { getIngredientImage } from '@/lib/produce-styles';
import IngredientInspectionModal from '@/components/IngredientInspectionModal';

interface InventoryItem {
  id: number;
  name: string;
  category: string;
  quantity: number;
  expirationDate: string | null;
}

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
      console.warn('Modern clipboard API unavailable; trying the compatibility copy method:', error);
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
  const signature = plan.map((day) => [
    day.isoDate || day.dayName,
    day.breakfast?.comboId || day.breakfast?.primaryRecipe?.title || '',
    day.lunch?.comboId || day.lunch?.primaryRecipe?.title || '',
    day.eveningSnack?.comboId || day.eveningSnack?.primaryRecipe?.title || '',
    day.dinner?.comboId || day.dinner?.primaryRecipe?.title || ''
  ].join(':')).join('|');
  return `checkedWeeklyShoppingItemsV1:${signature || 'no-plan'}`;
}

function readCheckedItems(key: string): string[] {
  const stored = localStorage.getItem(key);
  if (!stored) return [];
  try {
    const parsed: unknown = JSON.parse(stored);
    return Array.isArray(parsed) && parsed.every((item) => typeof item === 'string') ? parsed : [];
  } catch (error) {
    console.error('Unable to read checked shopping items:', error);
    return [];
  }
}

export default function ShoppingListPage() {
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [alerts, setAlerts] = useState<ShoppingAlert[]>([]);
  const [plan, setPlan] = useState<WeeklyShoppingDay[]>(() => {
    if (typeof window !== 'undefined') {
      return readCurrentWeeklyPlan();
    }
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
          if (Array.isArray(parsed) && parsed.every((x) => typeof x === 'string')) {
            return parsed;
          }
        } catch {
          // ignore parsing error
        }
      }
    }
    return [];
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [language, setLanguage] = useState('English');
  const [inspectingIngredient, setInspectingIngredient] = useState<string | null>(null);
  const [showClearShoppingModal, setShowClearShoppingModal] = useState(false);
  const [showClearPantryModal, setShowClearPantryModal] = useState(false);
  const [activeShoppingTab, setActiveShoppingTab] = useState<'cart' | 'pantry' | 'alerts'>('cart');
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

  const fetchShoppingData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [inventoryResponse, alertsResponse] = await Promise.all([
        fetch('/api/inventory?lang=English'),
        fetch('/api/shopping-list?lang=English')
      ]);
      const [inventoryData, alertsData] = await Promise.all([
        inventoryResponse.json(),
        alertsResponse.json()
      ]);

      if (!inventoryResponse.ok) {
        throw new Error(inventoryData.error || 'Failed to load inventory');
      }
      if (!alertsResponse.ok) {
        throw new Error(alertsData.error || 'Failed to load inventory alerts');
      }
      setInventory(Array.isArray(inventoryData.items) ? inventoryData.items : []);
      setAlerts(Array.isArray(alertsData.items) ? alertsData.items : []);
    } catch (fetchError) {
      console.error('Failed to load shopping data:', fetchError);
      setError(UI_TRANSLATIONS[language]?.loadShoppingError || UI_TRANSLATIONS.English.loadShoppingError);
    } finally {
      setLoading(false);
    }
  }, [language]);

  useEffect(() => {
    setLanguage(localStorage.getItem('appLanguage') || 'English');
    const currentPlan = readCurrentWeeklyPlan();
    setPlan(currentPlan);
    setCheckedItems(readCheckedItems(getCheckedItemsKey(currentPlan)));

    const handleLanguageChange = (event: Event) => {
      setLanguage((event as CustomEvent<string>).detail);
    };
    const handlePlanChange = () => {
      const currentPlan = readCurrentWeeklyPlan();
      setPlan(currentPlan);
      setCheckedItems(readCheckedItems(getCheckedItemsKey(currentPlan)));
    };
    window.addEventListener('languageChange', handleLanguageChange);
    window.addEventListener('userAuthChange', fetchShoppingData);
    window.addEventListener('weeklyPlanChange', handlePlanChange);
    window.addEventListener('storage', handlePlanChange);
    return () => {
      window.removeEventListener('languageChange', handleLanguageChange);
      window.removeEventListener('userAuthChange', fetchShoppingData);
      window.removeEventListener('weeklyPlanChange', handlePlanChange);
      window.removeEventListener('storage', handlePlanChange);
    };
  }, [fetchShoppingData]);

  useEffect(() => {
    void fetchShoppingData();
  }, [fetchShoppingData]);

  const t = UI_TRANSLATIONS[language] || UI_TRANSLATIONS.English;
  const analysis = useMemo(
    () => calculateWeeklyShopping(plan, inventory.filter((item) => item.quantity > 0).map((item) => item.name)),
    [plan, inventory]
  );
  const checkedSet = useMemo(() => new Set(checkedItems), [checkedItems]);
  const formatItem = (name: string) => language === 'Tamil' ? toTamilItemName(name) : name;

  const saveUserShoppingItems = (items: UserShoppingItem[]) => {
    setUserShoppingItems(items);
    localStorage.setItem('userShoppingItemsV1', JSON.stringify(items));
  };

  const saveQuantityOverrides = (overrides: Record<string, string>) => {
    setQuantityOverrides(overrides);
    localStorage.setItem('shoppingQuantityOverridesV1', JSON.stringify(overrides));
  };

  const displayShoppingItems = useMemo(() => {
    const baseItems = analysis.toPurchase.map((item) => {
      const key = item.item.toLowerCase();
      return {
        id: `plan:${key}`,
        item: item.item,
        quantity: quantityOverrides[key] !== undefined ? quantityOverrides[key] : item.quantity,
        isPantry: false,
        isCustom: false,
      };
    });

    const userItemsMapped = userShoppingItems.map((item) => {
      const key = item.item.toLowerCase();
      return {
        ...item,
        quantity: quantityOverrides[key] !== undefined ? quantityOverrides[key] : item.quantity,
      };
    });

    return [...baseItems, ...userItemsMapped];
  }, [analysis.toPurchase, userShoppingItems, quantityOverrides]);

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
      setNotice(language === 'Tamil' ? `${formatItem(stapleName)} பட்டியலிலிருந்து நீக்கப்பட்டது` : `Removed ${stapleName} from shopping list`);
    } else {
      if (e?.currentTarget) {
        triggerSparklesAtElement(e.currentTarget as HTMLElement, 'celebrate');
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
      setNotice(language === 'Tamil' ? `${formatItem(stapleName)} (${bulkQty}) பட்டியலில் சேர்க்கப்பட்டது` : `Added ${stapleName} (${bulkQty}) to shopping list`);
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
        ? (language === 'Tamil' ? `${addedCount} மளிகைப் பொருட்கள் பட்டியலில் சேர்க்கப்பட்டன` : `Added ${addedCount} pantry staples to shopping list`)
        : t.allPantryAddedNotice
    );
  };

  const handleRemoveUserItem = (id: string) => {
    const updated = userShoppingItems.filter((u) => u.id !== id && u.item.toLowerCase() !== id.toLowerCase());
    saveUserShoppingItems(updated);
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
      } catch (_) {}
    }
    if (Capacitor.isNativePlatform()) {
      try {
        await Share.share({
          title: t.shareTitle,
          text,
          dialogTitle: t.shareShoppingList
        });
        setNotice(t.shoppingListShared);
      } catch (shareError) {
        if (isAbortError(shareError)) return;
        console.error('Failed to open native shopping-list share sheet:', shareError);
        try {
          await copyTextToClipboard(text);
          setNotice(t.shoppingListCopied);
          setError('');
        } catch (copyError) {
          console.error('Failed to copy shopping list after native share failed:', copyError);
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
        console.error('Failed to share shopping list:', shareError);
        try {
          await copyTextToClipboard(text);
          setNotice(t.shoppingListCopied);
          setError('');
        } catch (copyError) {
          console.error('Failed to copy shopping list after browser share failed:', copyError);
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
    } catch (copyError) {
      console.error('Failed to copy shopping list:', copyError);
      setError(t.copyShoppingError);
    }
  };

  const toggleItemChecked = (itemName: string, e?: React.ChangeEvent) => {
    const key = itemName.toLowerCase();
    const willCheck = !checkedSet.has(key);
    if (willCheck && e) {
      triggerSparklesAtElement(e.currentTarget as HTMLElement, 'celebrate');
    }
    const updated = willCheck
      ? [...checkedItems, key]
      : checkedItems.filter((item) => item !== key);
    setCheckedItems(updated);
    localStorage.setItem(getCheckedItemsKey(plan), JSON.stringify(updated));
  };

  const checkedPantrySet = useMemo(() => new Set(checkedPantryItems), [checkedPantryItems]);
  const pantryCategories = useMemo(
    () => groupPantryItems(analysis.pantryChecklist),
    [analysis.pantryChecklist]
  );
  const totalPantryCount = analysis.pantryChecklist.length;
  const inStockPantryCount = analysis.pantryChecklist.filter((item) =>
    checkedPantrySet.has(item.toLowerCase())
  ).length;

  const togglePantryChecked = (itemName: string, e?: React.SyntheticEvent) => {
    const key = itemName.toLowerCase();
    const willCheck = !checkedPantrySet.has(key);
    if (willCheck && e?.currentTarget) {
      triggerSparklesAtElement(e.currentTarget as HTMLElement, 'celebrate');
    }
    const updated = willCheck
      ? [...checkedPantryItems, key]
      : checkedPantryItems.filter((item) => item !== key);
    setCheckedPantryItems(updated);
    localStorage.setItem('checkedPantryItemsV1', JSON.stringify(updated));
  };

  const handleConfirmClearShoppingList = () => {
    saveCurrentWeeklyPlan([]);
    setPlan([]);
    setCheckedItems([]);
    saveUserShoppingItems([]);
    saveQuantityOverrides({});
    localStorage.removeItem('userShoppingItemsV1');
    localStorage.removeItem('shoppingQuantityOverridesV1');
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

  if (loading && plan.length === 0 && inventory.length === 0) {
    return (
      <div className="center-container">
        <div className="spinner"></div>
        <p>{t.loadingShopping}</p>
      </div>
    );
  }

  return (
    <div className="shopping-container">
      <header className="dashboard-header shopping-compact-header">
        <div className="shopping-top-row">
          <div className="shopping-title-wrap">
            <h1 className="page-title">{t.shoppingTitle}</h1>
            {loading && (
              <span className="spinner" style={{ width: '16px', height: '16px', borderWidth: '2px' }} aria-label={t.loadingShopping} />
            )}
          </div>

          <div className="shopping-icon-toolbar">
            {plan.length > 0 && analysis.pantryChecklist.length > 0 && (
              <button
                type="button"
                className={`shopping-icon-btn ${showPantrySuggestionsDrawer ? 'active' : ''}`}
                onClick={() => setShowPantrySuggestionsDrawer((v) => !v)}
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
                  className="shopping-icon-btn primary"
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
          </div>
        </div>

        {/* Top Navigation Tabs: To Buy | Pantry | Alerts */}
        <div className="shopping-tabs-bar" role="tablist" aria-label="Shopping sections">
          <button
            type="button"
            role="tab"
            aria-selected={activeShoppingTab === 'cart'}
            className={`shopping-tab-btn ${activeShoppingTab === 'cart' ? 'active' : ''}`}
            onClick={() => setActiveShoppingTab('cart')}
          >
            🛒 {language === 'Tamil' ? 'வாங்க' : 'To Buy'} ({displayShoppingItems.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeShoppingTab === 'pantry'}
            className={`shopping-tab-btn ${activeShoppingTab === 'pantry' ? 'active' : ''}`}
            onClick={() => setActiveShoppingTab('pantry')}
          >
            🧂 {language === 'Tamil' ? 'மளிகை' : 'Pantry'} ({inStockPantryCount}/{totalPantryCount})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeShoppingTab === 'alerts'}
            className={`shopping-tab-btn ${activeShoppingTab === 'alerts' ? 'active' : ''}`}
            onClick={() => setActiveShoppingTab('alerts')}
          >
            ⚠️ {language === 'Tamil' ? 'எச்சரிக்கை' : 'Alerts'} ({alerts.length})
          </button>
        </div>
      </header>

      {error && (
        <div className="shopping-error" role="alert">
          <span>{error}</span>
          <button type="button" className="btn-secondary btn-sm" onClick={() => void fetchShoppingData()}>
            {t.retry}
          </button>
        </div>
      )}
      {notice && <p className="shopping-notice" role="status">{notice}</p>}

      {activeShoppingTab === 'cart' && (
      <section className="shopping-section">
        {/* Always-available Quick Add Custom Item Form at top */}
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
          >
            ➕
          </button>
        </div>

        {/* Collapsible Pantry Staples Suggestions Pullout */}
        {showPantrySuggestionsDrawer && plan.length > 0 && analysis.pantryChecklist.length > 0 && (
          <div className="pantry-suggestions-box glass-pane">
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
        ) : (
          <>
            <ul className="plan-shopping-list">
              {displayShoppingItems.map((item) => {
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
                        {item.isPantry && (
                          <span className="pantry-staple-tag">
                            {t.pantryStapleBadge}
                          </span>
                        )}
                        {item.isCustom && (
                          <span className="custom-item-tag">
                            {t.customItemBadge}
                          </span>
                        )}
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
                              <button
                                key={preset}
                                type="button"
                                className="preset-btn"
                                onClick={() => setEditingQuantityValue(preset)}
                              >
                                {preset}
                              </button>
                            ))}
                          </div>
                          <div className="inline-edit-actions">
                            <button
                              type="button"
                              className="btn-save-edit"
                              onClick={() => handleSaveEdit(item.item)}
                              title={t.saveQuantity}
                            >
                              ✓
                            </button>
                            <button
                              type="button"
                              className="btn-cancel-edit"
                              onClick={() => setEditingItemKey(null)}
                              title={t.cancelEdit}
                            >
                              ✕
                            </button>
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
                            {t.quantityNeeded}: {currentQty || t.quantityNotSpecified}
                            <span className="qty-edit-icon" aria-hidden="true">✏️</span>
                          </span>

                          {(item.isPantry || item.isCustom) && (
                            <button
                              type="button"
                              className="btn-remove-shopping-item"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleRemoveUserItem(item.id || item.item);
                              }}
                              title={t.removeItem}
                              aria-label={`Remove ${formatItem(item.item)}`}
                            >
                              ✕
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </section>
      )}

      {activeShoppingTab === 'pantry' && (
      <section className="shopping-section">
        {plan.length === 0 || analysis.pantryChecklist.length === 0 ? (
          <div className="shopping-empty glass-pane">
            <p>{t.noPlannedItems}</p>
          </div>
        ) : (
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
                const groupTitle = language === 'Tamil' ? group.titleTa : group.titleEn;
                const groupStocked = group.items.filter((item) =>
                  checkedPantrySet.has(item.toLowerCase())
                ).length;

                return (
                  <div key={group.id} className="pantry-category-card">
                    <div className="pantry-category-header">
                      <div className="pantry-category-title-wrap">
                        <span className="pantry-category-icon" aria-hidden="true">{group.icon}</span>
                        <h4 className="pantry-category-name">{groupTitle}</h4>
                      </div>
                      <span className="pantry-category-badge">
                        {groupStocked}/{group.items.length}
                      </span>
                    </div>

                    <ul className="pantry-category-items">
                      {group.items.map((item) => {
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
                                title="Click to view large photo & visual guide"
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
                              <span
                                className={`pantry-stock-pill ${isChecked ? 'pill-in-pantry' : 'pill-check'}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  togglePantryChecked(item, e);
                                }}
                                title={isChecked ? t.inPantry : t.checkStock}
                              >
                                {isChecked ? '✓' : '○'}
                              </span>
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

      {activeShoppingTab === 'alerts' && (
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
                  <div className="item-reason">
                    {item.quantity <= 0 ? (
                      <span className="reason-depleted">{t.depleted}</span>
                    ) : (
                      <span className="reason-expired">{t.expired} ({item.expirationDate})</span>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>
      )}

      {/* Clear Shopping List Confirmation Modal */}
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
              border: '1.5px solid rgba(185, 28, 28, 0.3)'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '12px' }}>
              <span style={{ fontSize: '1.6rem' }}>⚠️</span>
              <h3 style={{ margin: 0, color: '#b91c1c', fontSize: '1.2rem' }}>
                {t.clearShoppingListConfirmTitle || (language === 'Tamil' ? 'ஷாப்பிங் பட்டியலை அழிக்கவா?' : 'Clear Shopping List?')}
              </h3>
            </div>
            <p style={{ fontSize: '0.95rem', color: '#4b5563', lineHeight: '1.5', margin: '0 0 20px 0' }}>
              {t.clearShoppingListConfirmDesc || (language === 'Tamil' ? 'இது தற்போதைய 7-நாள் உணவு திட்டமிடலையும் ஷாப்பிங் பட்டியலையும் முழுமையாக மீட்டமைக்கும்.' : 'This will reset your 7-day meal plan and clear your current weekly shopping list so you can plan anew.')}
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
                  boxShadow: '0 2px 8px rgba(220, 38, 38, 0.35)'
                }}
              >
                {t.clearShoppingListConfirmBtn || (language === 'Tamil' ? 'ஆம், பட்டியலை அழி' : 'Yes, Clear List')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Clear Pantry Confirmation Modal */}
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
              border: '1.5px solid rgba(185, 28, 28, 0.3)'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '12px' }}>
              <span style={{ fontSize: '1.6rem' }}>⚠️</span>
              <h3 style={{ margin: 0, color: '#b91c1c', fontSize: '1.2rem' }}>
                {t.clearPantryConfirmTitle || (language === 'Tamil' ? 'மளிகை இருப்பை மீட்டமைக்கவா?' : 'Reset Pantry Checklist?')}
              </h3>
            </div>
            <p style={{ fontSize: '0.95rem', color: '#4b5563', lineHeight: '1.5', margin: '0 0 20px 0' }}>
              {t.clearPantryConfirmDesc || (language === 'Tamil' ? 'மளிகைப் பொருட்களில் குறிக்கப்பட்ட அனைத்து சரிபார்ப்புகளையும் நீக்கி புதிதாக சரிபார்க்க இது உதவும்.' : 'This will uncheck all marked pantry staples so you can audit your kitchen spices and staples fresh.')}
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
                  boxShadow: '0 2px 8px rgba(220, 38, 38, 0.35)'
                }}
              >
                {t.clearPantryConfirmBtn || (language === 'Tamil' ? 'ஆம், மீட்டமைக்க' : 'Yes, Reset Checks')}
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
