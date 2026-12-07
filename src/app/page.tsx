"use client";

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import styles from './page.module.css';
import { formatCategory, formatItemName, UI_TRANSLATIONS } from '@/lib/translations';
import { getProduceStyle } from '@/lib/produce-styles';
import { isInventoryItemExpired, isInventoryItemExpiringSoon } from '@/lib/inventory-dates';
import { triggerSparkles, triggerSparklesAtElement } from '@/lib/sparkles';
import IngredientInspectionModal from '@/components/IngredientInspectionModal';

interface InventoryItem {
  id: number;
  name: string;
  quantity: number;
  category: string | null;
  expirationDate: string | null;
}

interface SmartSuggestion {
  name: string;
  category?: string;
  hint?: string;
  sourashtraName?: string;
}

export default function Home() {
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [checkedItems, setCheckedItems] = useState<Set<number>>(new Set());
  const [language, setLanguage] = useState('English');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  const [inspectingIngredient, setInspectingIngredient] = useState<string | null>(null);
  const [pendingDeletedItem, setPendingDeletedItem] = useState<InventoryItem | null>(null);
  const [pendingClearedItems, setPendingClearedItems] = useState<InventoryItem[] | null>(null);
  const [undoCountdown, setUndoCountdown] = useState(5);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showClearModal, setShowClearModal] = useState(false);
  const [isClearingAll, setIsClearingAll] = useState(false);
  const [newItemName, setNewItemName] = useState('');
  const [newItemCategory, setNewItemCategory] = useState('Produce');
  const [newItemQty, setNewItemQty] = useState<string>('1');
  const [isSubmittingNew, setIsSubmittingNew] = useState(false);
  const [suggestions, setSuggestions] = useState<SmartSuggestion[]>([]);

  const deleteTimerRef = useRef<NodeJS.Timeout | null>(null);
  const countdownIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const pendingItemRef = useRef<InventoryItem | null>(null);

  useEffect(() => {
    const storedLanguage = localStorage.getItem('appLanguage') || 'English';
    setLanguage(storedLanguage);

    try {
      const storedSug = localStorage.getItem('pendingFridgeSuggestions');
      if (storedSug) {
        const parsed = JSON.parse(storedSug);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setSuggestions(parsed);
        }
      }
    } catch {}

    const handleLanguageChange = (event: Event) => {
      setLanguage((event as CustomEvent<string>).detail);
    };
    window.addEventListener('languageChange', handleLanguageChange);
    return () => window.removeEventListener('languageChange', handleLanguageChange);
  }, []);

  useEffect(() => {
    return () => {
      if (deleteTimerRef.current) clearTimeout(deleteTimerRef.current);
      if (countdownIntervalRef.current) clearInterval(countdownIntervalRef.current);
    };
  }, []);

  const fetchInventory = async (lang = language) => {
    setLoading(true);
    setLoadError(false);
    try {
      const response = await fetch(`/api/inventory?lang=${encodeURIComponent(lang)}`);
      if (!response.ok) throw new Error(`Inventory request failed (${response.status}).`);
      const data = await response.json();
      setItems(Array.isArray(data.items) ? data.items : []);
    } catch {
      setItems([]);
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchInventory(language);
    const handleAuthChange = () => void fetchInventory(language);
    window.addEventListener('userAuthChange', handleAuthChange);
    return () => window.removeEventListener('userAuthChange', handleAuthChange);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [language]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement)?.tagName)) {
        e.preventDefault();
        const searchInput = document.querySelector<HTMLInputElement>('input[type="search"]');
        if (searchInput) {
          searchInput.focus();
          searchInput.select();
        }
      }
      if (e.key === 'Escape') {
        if (showAddModal) setShowAddModal(false);
        else if (showClearModal) setShowClearModal(false);
        else setSearch('');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showAddModal, showClearModal]);

  const toggleCheck = (id: number, e: React.MouseEvent) => {
    e.stopPropagation();
    const willCheck = !checkedItems.has(id);
    if (willCheck) {
      triggerSparklesAtElement(e.currentTarget as HTMLElement, 'celebrate');
    }
    setCheckedItems(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const finalizeDelete = async (id: number) => {
    try {
      await fetch('/api/inventory', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id }),
      });
    } catch (err) {
      console.error('Failed to permanently delete item', err);
    }
  };

  const handleDelete = (item: InventoryItem, e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (e?.currentTarget) {
      triggerSparklesAtElement(e.currentTarget as HTMLElement, 'remove');
    }

    if (pendingItemRef.current) {
      void finalizeDelete(pendingItemRef.current.id);
    }

    pendingItemRef.current = item;
    setPendingDeletedItem(item);
    setUndoCountdown(5);
    setItems((prev) => prev.filter((i) => i.id !== item.id));

    if (deleteTimerRef.current) clearTimeout(deleteTimerRef.current);
    if (countdownIntervalRef.current) clearInterval(countdownIntervalRef.current);

    countdownIntervalRef.current = setInterval(() => {
      setUndoCountdown((c) => {
        if (c <= 1) {
          if (countdownIntervalRef.current) clearInterval(countdownIntervalRef.current);
          return 0;
        }
        return c - 1;
      });
    }, 1000);

    deleteTimerRef.current = setTimeout(() => {
      void finalizeDelete(item.id);
      pendingItemRef.current = null;
      setPendingDeletedItem(null);
    }, 5000);
  };

  const handleUndoDelete = () => {
    if (deleteTimerRef.current) clearTimeout(deleteTimerRef.current);
    if (countdownIntervalRef.current) clearInterval(countdownIntervalRef.current);

    if (pendingDeletedItem) {
      setItems((prev) => [pendingDeletedItem, ...prev]);
      triggerSparkles(window.innerWidth / 2, window.innerHeight - 80, 'celebrate');
    }

    pendingItemRef.current = null;
    setPendingDeletedItem(null);
  };

  const handleConfirmClearInventory = async () => {
    if (items.length === 0 || isClearingAll) return;
    setIsClearingAll(true);
    try {
      const backupItems = [...items];
      setPendingClearedItems(backupItems);
      setPendingDeletedItem(null);
      setUndoCountdown(5);
      setItems([]);
      setShowClearModal(false);

      await fetch('/api/inventory', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clearAll: true }),
      });

      if (deleteTimerRef.current) clearTimeout(deleteTimerRef.current);
      if (countdownIntervalRef.current) clearInterval(countdownIntervalRef.current);

      countdownIntervalRef.current = setInterval(() => {
        setUndoCountdown((c) => {
          if (c <= 1) {
            if (countdownIntervalRef.current) clearInterval(countdownIntervalRef.current);
            return 0;
          }
          return c - 1;
        });
      }, 1000);

      deleteTimerRef.current = setTimeout(() => {
        setPendingClearedItems(null);
      }, 5000);
    } catch (err) {
      console.error('Failed to clear inventory', err);
    } finally {
      setIsClearingAll(false);
    }
  };

  const handleUndoClearAll = async () => {
    if (deleteTimerRef.current) clearTimeout(deleteTimerRef.current);
    if (countdownIntervalRef.current) clearInterval(countdownIntervalRef.current);

    if (pendingClearedItems && pendingClearedItems.length > 0) {
      const restored = [...pendingClearedItems];
      setItems(restored);
      triggerSparkles(window.innerWidth / 2, window.innerHeight - 80, 'celebrate');

      try {
        await Promise.all(
          restored.map((item) =>
            fetch('/api/inventory', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                name: item.name,
                category: item.category,
                quantity: item.quantity,
                expirationDate: item.expirationDate,
              }),
            })
          )
        );
        void fetchInventory(language);
      } catch (err) {
        console.error('Failed to restore cleared items', err);
      }
    }
    setPendingClearedItems(null);
  };

  const handleQuickAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = newItemName.trim();
    if (!name || isSubmittingNew) return;

    const parsedQty = Math.max(1, parseInt(newItemQty, 10) || 1);
    setIsSubmittingNew(true);
    try {
      const res = await fetch('/api/inventory', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          category: newItemCategory,
          quantity: parsedQty,
        }),
      });
      const data = await res.json();
      if (res.ok && data.item) {
        setItems((prev) => [data.item, ...prev]);
        setNewItemName('');
        setNewItemQty('1');
        setShowAddModal(false);
        triggerSparkles(window.innerWidth / 2, window.innerHeight / 3, 'add');
      }
    } catch (err) {
      console.error('Failed to add inventory item', err);
    } finally {
      setIsSubmittingNew(false);
    }
  };

  const handleAddSuggestedItem = async (suggestion: SmartSuggestion) => {
    try {
      const res = await fetch('/api/inventory', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: suggestion.name,
          category: suggestion.category || 'Pantry',
          quantity: 1,
        }),
      });
      const data = await res.json();
      if (res.ok && data.item) {
        setItems((prev) => [data.item, ...prev]);
        triggerSparkles(window.innerWidth / 2, window.innerHeight / 3, 'add');

        const updatedSug = suggestions.filter((s) => s.name !== suggestion.name);
        setSuggestions(updatedSug);
        localStorage.setItem('pendingFridgeSuggestions', JSON.stringify(updatedSug));
      }
    } catch (err) {
      console.error('Failed to add suggested item', err);
    }
  };

  const handleDismissSuggestions = () => {
    setSuggestions([]);
    localStorage.removeItem('pendingFridgeSuggestions');
  };

  const updateQuantity = async (id: number, delta: number, e: React.MouseEvent) => {
    e.stopPropagation();
    const item = items.find(i => i.id === id);
    if (!item) return;
    const newQty = item.quantity + delta;
    if (newQty <= 0) {
      handleDelete(item, e);
      return;
    }

    triggerSparklesAtElement(e.currentTarget as HTMLElement, delta > 0 ? 'add' : 'remove');
    setItems(prev => prev.map(i => i.id === id ? { ...i, quantity: newQty } : i));

    try {
      await fetch('/api/inventory', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, quantity: newQty })
      });
    } catch (err) {
      console.error('Failed to update quantity', err);
    }
  };

  const t = UI_TRANSLATIONS[language] || UI_TRANSLATIONS.English;

  const visibleGroups = useMemo(() => {
    const query = search.trim().toLowerCase();
    const filtered = items.filter((item) => {
      if (!query) return true;
      const name = item.name.toLowerCase();
      const category = (item.category || '').toLowerCase();
      return name.includes(query) || category.includes(query);
    });

    const groups = new Map<string, InventoryItem[]>();
    for (const item of filtered) {
      const category = (item.category && item.category.trim()) || t.categoryOther;
      const existing = groups.get(category);
      if (existing) {
        existing.push(item);
      } else {
        groups.set(category, [item]);
      }
    }

    return [...groups.entries()];
  }, [items, search, t.categoryOther]);

  return (
    <div className={styles.pageShell}>
      <main className={styles.content}>
        <div className={styles.titleRow}>
          <h1 className={styles.title}>{t.inventoryTitle}</h1>
          <div className={styles.headerActions}>
            <button
              type="button"
              className={styles.iconActionBtn}
              onClick={(e) => {
                triggerSparklesAtElement(e.currentTarget, 'open');
                setNewItemQty('1');
                setShowAddModal(true);
              }}
              title={t.quickAddItem || 'Add Item'}
              aria-label={t.quickAddItem || 'Add Item'}
            >
              <span className={styles.iconGlyph} aria-hidden="true">➕</span>
              <span className={styles.iconLabel}>{language === 'Tamil' ? 'சேர்' : 'Add'}</span>
            </button>
            <Link
              className={`${styles.iconActionBtn} ${styles.iconActionPrimary}`}
              href="/upload"
              title={t.homeScanTitle || 'Scan Receipt or Photo'}
              aria-label={t.homeScanTitle || 'Scan Receipt or Photo'}
            >
              <span className={styles.iconGlyph} aria-hidden="true">📷</span>
              <span className={styles.iconLabel}>{language === 'Tamil' ? 'ஸ்கேன்' : 'Scan'}</span>
            </Link>
            {items.length > 0 && (
              <button
                type="button"
                className={`${styles.iconActionBtn} ${styles.iconActionDanger}`}
                onClick={() => setShowClearModal(true)}
                title={t.clearInventory || 'Clear Inventory'}
                aria-label={t.clearInventory || 'Clear Inventory'}
              >
                <span className={styles.iconGlyph} aria-hidden="true">🗑️</span>
                <span className={styles.iconLabel}>{language === 'Tamil' ? 'அழி' : 'Clear'}</span>
              </button>
            )}
          </div>
        </div>

        {/* AI Smart Suggestions for Unlabeled Homemade Preps */}
        {suggestions.length > 0 && (
          <div className={styles.suggestionsBanner}>
            <div className={styles.suggestionsHeader}>
              <div>
                <h4>{t.unlabeledSuggestionsTitle || '✨ AI Suggestions for Unlabeled Items'}</h4>
                <p>{t.unlabeledSuggestionsDesc || 'Tap to add detected homemade preps to your inventory:'}</p>
              </div>
              <button type="button" onClick={handleDismissSuggestions} className={styles.dismissBtn}>
                ✕
              </button>
            </div>
            <div className={styles.suggestionsList}>
              {suggestions.map((sug, idx) => (
                <button
                  key={`${sug.name}-${idx}`}
                  type="button"
                  onClick={() => handleAddSuggestedItem(sug)}
                  className={styles.suggestionPill}
                >
                  <span>➕ {formatItemName(sug.name, language)}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        <label className={styles.searchBox}>
          <span className={styles.searchIcon} aria-hidden="true">🔍</span>
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            aria-label="Search inventory"
            placeholder={t.searchPlaceholder || "Search inventory..."}
          />
        </label>

        {loading ? (
          <p className={styles.statusMessage}>{t.loadingInventory}</p>
        ) : loadError ? (
          <p className={styles.statusMessage} role="alert">Unable to load your inventory. Please try again.</p>
        ) : visibleGroups.length === 0 ? (
          <div className={styles.emptyState}>
            <p>{items.length === 0 ? t.emptyInventorySub : 'No items match your search.'}</p>
            {items.length === 0 && <Link href="/upload">{t.scanItems}</Link>}
          </div>
        ) : (
          <div className={styles.inventoryGroups}>
            {visibleGroups.map(([category, groupItems]) => (
              <section key={category} className={styles.groupSection}>
                <div className={styles.inventoryTableCard}>
                  <div className={styles.groupBanner}>
                    <h2>{formatCategory(category, language)}</h2>
                    <span className={styles.groupCountTag}>{groupItems.length} {t.itemsCountLabel || 'items'}</span>
                  </div>

                  <div className={styles.tableHeaderRow} aria-hidden="true">
                    <span className={styles.thCheck}>{t.thCheck || '✓'}</span>
                    <span className={styles.thItem}>{t.thItem || 'Item'}</span>
                    <span className={styles.thCategory}>{t.thCategory || 'Category'}</span>
                    <span className={styles.thStatus}>{t.thStatus || 'Qty / Status'}</span>
                  </div>

                  <div className={styles.groupTable} role="table" aria-label={`${formatCategory(category, language)} Inventory Table`}>
                    {groupItems.map((item) => {
                      const style = getProduceStyle(item.name);
                      const isChecked = checkedItems.has(item.id);
                      const isExpired = isInventoryItemExpired(item.expirationDate);
                      const isSoon = !isExpired && isInventoryItemExpiringSoon(item.expirationDate);
                      return (
                        <div key={item.id} className={`${styles.inventoryRow} ${isChecked ? styles.rowChecked : ''}`} role="row">
                          <div
                            className={styles.checkColumn}
                            onClick={(e) => toggleCheck(item.id, e)}
                            role="cell"
                          >
                            <span
                              className={`${styles.checkBox} ${isChecked ? styles.checked : ''}`}
                              aria-label={`Select ${item.name}`}
                            />
                          </div>

                          <button
                            type="button"
                            className={styles.itemInfoColBtn}
                            onClick={() => setInspectingIngredient(item.name)}
                            role="cell"
                            title={language === 'Tamil' ? 'விவரங்களைப் பார்க்க தட்டவும்' : 'Tap to inspect ingredient & matching recipes'}
                          >
                            <div
                              className={styles.itemBadge}
                              style={{ backgroundColor: style.bg }}
                              aria-hidden="true"
                            >
                              {style.icon}
                            </div>
                            <span className={styles.itemName}>{formatItemName(item.name, language)}</span>
                          </button>

                          <div className={styles.categoryCol} role="cell">
                            <span className={styles.categoryPill}>{formatCategory(category, language)}</span>
                          </div>

                          <div className={styles.itemActionArea} role="cell">
                            {item.expirationDate && (
                              <span
                                className={`${styles.expiryPill} ${isExpired ? styles.expiryExpired : isSoon ? styles.expirySoon : ''}`}
                                title={item.expirationDate}
                              >
                                {isExpired ? '⚠️ Exp' : item.expirationDate}
                              </span>
                            )}
                            <div className={styles.quantityBlock}>
                              <button
                                type="button"
                                className={styles.qtyButton}
                                onClick={(e) => updateQuantity(item.id, -1, e)}
                                aria-label="Decrease quantity"
                              >
                                −
                              </button>
                              <span className={styles.qtyValue}>{item.quantity}</span>
                              <button
                                type="button"
                                className={styles.qtyButton}
                                onClick={(e) => updateQuantity(item.id, 1, e)}
                                aria-label="Increase quantity"
                              >
                                +
                              </button>
                            </div>
                            <button
                              type="button"
                              className={styles.rowDeleteBtn}
                              onClick={(e) => handleDelete(item, e)}
                              title={t.delete || 'Remove item'}
                              aria-label={`Remove ${item.name}`}
                            >
                              ✕
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </section>
            ))}
          </div>
        )}

        <div className={styles.floatingCtaContainer}>
          <Link
            href="/recipes"
            className={styles.floatingRecipeButton}
            title={t.viewMealPlanner || "7-Day Meal Plan & Recipes"}
          >
            📅 {t.viewMealPlanner || "7-Day Meal Plan & Recipes"}
          </Link>
        </div>
      </main>

      {/* 5-Second Undo Toast Banners */}
      {pendingDeletedItem && (
        <div className={styles.undoToastBanner} role="status" aria-live="polite">
          <span>🗑️ {formatItemName(pendingDeletedItem.name, language)}</span>
          <button type="button" className={styles.undoToastBtn} onClick={handleUndoDelete}>
            ↩️ {t.undo || 'Undo'} ({undoCountdown}s)
          </button>
        </div>
      )}

      {pendingClearedItems && (
        <div className={styles.undoToastBanner} role="status" aria-live="polite">
          <span>🗑️ {t.clearInventorySuccess || 'All items cleared'} ({pendingClearedItems.length})</span>
          <button type="button" className={styles.undoToastBtn} onClick={handleUndoClearAll}>
            ↩️ {t.undo || 'Undo'} ({undoCountdown}s)
          </button>
        </div>
      )}

      {/* Quick Add Modal */}
      {showAddModal && (
        <div className="planner-recipe-modal-backdrop" onClick={() => setShowAddModal(false)}>
          <div className={styles.modalCard} onClick={(e) => e.stopPropagation()}>
            <div className={styles.modalHeader}>
              <h3>✨ {t.addItemTitle || (language === 'Tamil' ? 'புதிய பொருள் சேர்க்க' : 'Add Fridge Item')}</h3>
              <button type="button" onClick={() => setShowAddModal(false)} className={styles.modalCloseBtn}>✕</button>
            </div>
            <form onSubmit={handleQuickAdd} className={styles.modalForm}>
              <label>
                <span>{language === 'Tamil' ? 'பொருளின் பெயர்' : 'Item Name'}</span>
                <input
                  id="new-inventory-item-input"
                  type="text"
                  required
                  value={newItemName}
                  onChange={(e) => setNewItemName(e.target.value)}
                  placeholder={t.itemNamePlaceholder || (language === 'Tamil' ? 'எ.கா. தக்காளி, கத்தரிக்காய்' : 'e.g. Tomato, Brinjal, Dosa Batter')}
                />
              </label>
              <div className={styles.modalRow}>
                <label style={{ flex: 1 }}>
                  <span>{language === 'Tamil' ? 'பிரிவு' : 'Category'}</span>
                  <select value={newItemCategory} onChange={(e) => setNewItemCategory(e.target.value)}>
                    <option value="Produce">{language === 'Tamil' ? 'காய்கறி/பழங்கள்' : 'Produce'}</option>
                    <option value="Dairy">{language === 'Tamil' ? 'பால் பொருட்கள்' : 'Dairy'}</option>
                    <option value="Meat">{language === 'Tamil' ? 'இறைச்சி' : 'Meat'}</option>
                    <option value="Pantry">{language === 'Tamil' ? 'மளிகைப் பொருட்கள்' : 'Pantry'}</option>
                    <option value="Other">{language === 'Tamil' ? 'மற்றவை' : 'Other'}</option>
                  </select>
                </label>
                <label style={{ width: '92px' }}>
                  <span>{t.qty || 'Qty'}</span>
                  <input
                    type="number"
                    min={1}
                    value={newItemQty}
                    onChange={(e) => setNewItemQty(e.target.value)}
                  />
                </label>
              </div>
              <div className={styles.modalActions}>
                <button type="button" onClick={() => setShowAddModal(false)} className={styles.btnCancel}>
                  {t.cancel || 'Cancel'}
                </button>
                <button type="submit" disabled={isSubmittingNew} className={styles.btnConfirm}>
                  {isSubmittingNew ? '...' : (t.add || 'Add')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Clear Inventory Confirmation Modal */}
      {showClearModal && (
        <div className="planner-recipe-modal-backdrop" onClick={() => !isClearingAll && setShowClearModal(false)}>
          <div className={styles.modalCard} onClick={(e) => e.stopPropagation()}>
            <div className={styles.modalHeader}>
              <h3 style={{ color: '#b91c1c' }}>⚠️ {t.clearInventoryConfirmTitle || 'Clear All Inventory Items?'}</h3>
              <button type="button" onClick={() => setShowClearModal(false)} className={styles.modalCloseBtn}>✕</button>
            </div>
            <p className={styles.modalDesc}>
              {t.clearInventoryConfirmDesc || 'This will remove all items currently tracked in your fridge inventory. You can undo within 5 seconds.'}
            </p>
            <div className={styles.modalActions}>
              <button type="button" disabled={isClearingAll} onClick={() => setShowClearModal(false)} className={styles.btnCancel}>
                {t.cancel || 'Cancel'}
              </button>
              <button type="button" disabled={isClearingAll} onClick={handleConfirmClearInventory} className={styles.btnDanger}>
                {isClearingAll ? '...' : (t.clearInventoryConfirmBtn || 'Yes, Clear All')}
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
