import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router, useFocusEffect } from 'expo-router';
import { type AppTheme, Fonts, HoverShadow, SoftShadow } from '@/constants/Theme';
import { AppIcon, ProfileBadge } from '@/components/AppIcon';
import { useMobileCopy } from '@/lib/i18n';
import {
  addInventoryItem,
  ApiError,
  deleteInventoryItem,
  fetchInventory,
  fetchRecipes,
  fetchShoppingAlerts,
  getLanguage,
  subscribeAuthChanged,
  type InventoryItem,
  updateInventoryItem,
  type WeeklyPlanDay,
} from '@/lib/api';
import {
  type ApiRecipe,
  buildWeeklyPlan,
  calculateWeeklyShopping,
  readWeeklyPlan,
  readWeeklyPlanPrefs,
  saveWeeklyPlan,
} from '@/lib/weeklyShopping';

type TopTab = 'available' | 'toBuy' | 'alerts';
type StorageSubTab = 'fridge' | 'pantry';

interface ToBuyItem {
  id: string;
  name: string;
  quantity?: string;
  isPantry: boolean;
  isCustom: boolean;
}

const STORAGE_KEYS = {
  toBuyItems: 'kitchen_to_buy_items_v1',
  checkedNames: 'kitchen_to_buy_checked_v1',
  dismissedNames: 'kitchen_to_buy_dismissed_v1',
  guideSeen: 'kitchen_guide_seen_v1',
} as const;

function normalizeKey(name: string): string {
  return name.trim().toLowerCase();
}

function isPantryCategory(category: string | null | undefined): boolean {
  return (category ?? '').trim().toLowerCase() === 'pantry';
}

function parseToBuyItems(raw: string | null): ToBuyItem[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (entry): entry is ToBuyItem =>
        Boolean(entry) &&
        typeof entry === 'object' &&
        typeof (entry as ToBuyItem).id === 'string' &&
        typeof (entry as ToBuyItem).name === 'string' &&
        typeof (entry as ToBuyItem).isPantry === 'boolean' &&
        typeof (entry as ToBuyItem).isCustom === 'boolean'
    );
  } catch {
    return [];
  }
}

function parseStringArray(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((entry): entry is string => typeof entry === 'string');
  } catch {
    return [];
  }
}

function parseExpirationDate(dateString: string): Date | null {
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateString.trim());
  if (!dateOnly) {
    const parsed = new Date(dateString);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  const year = Number(dateOnly[1]);
  const month = Number(dateOnly[2]);
  const day = Number(dateOnly[3]);
  const parsed = new Date(year, month - 1, day);
  if (
    parsed.getFullYear() !== year ||
    parsed.getMonth() !== month - 1 ||
    parsed.getDate() !== day
  ) {
    return null;
  }
  return parsed;
}

function getExpiryMeta(
  dateString: string | null
): { label: string; tone: 'danger' | 'warning' | 'neutral' } | null {
  if (!dateString) return null;
  const parsed = parseExpirationDate(dateString);
  if (!parsed) {
    return { label: `Exp · ${dateString}`, tone: 'neutral' };
  }

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  if (parsed < today) {
    return { label: `Expired · ${dateString}`, tone: 'danger' };
  }

  const diffDays = Math.ceil((parsed.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays === 0) {
    return { label: `Expires today · ${dateString}`, tone: 'warning' };
  }
  if (diffDays <= 3) {
    return { label: `Expires in ${diffDays}d · ${dateString}`, tone: 'warning' };
  }
  return { label: `Exp · ${dateString}`, tone: 'neutral' };
}

export default function KitchenScreen() {
  const { lang, vibe, copy, theme } = useMobileCopy();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [activeTab, setActiveTab] = useState<TopTab>('available');
  const [availableSubTab, setAvailableSubTab] = useState<StorageSubTab>('fridge');
  const [toBuySubTab, setToBuySubTab] = useState<StorageSubTab>('fridge');

  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [alerts, setAlerts] = useState<InventoryItem[]>([]);
  const [weeklyPlan, setWeeklyPlan] = useState<WeeklyPlanDay[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [authRequired, setAuthRequired] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [notice, setNotice] = useState('');

  const [searchQuery, setSearchQuery] = useState('');

  const [toBuyItems, setToBuyItems] = useState<ToBuyItem[]>([]);
  const [checkedNames, setCheckedNames] = useState<string[]>([]);
  const [dismissedNames, setDismissedNames] = useState<string[]>([]);
  const [storageHydrated, setStorageHydrated] = useState(false);

  const [customInput, setCustomInput] = useState('');

  const [addModalVisible, setAddModalVisible] = useState(false);
  const [guideVisible, setGuideVisible] = useState(false);
  const [modalName, setModalName] = useState('');
  const [modalStorage, setModalStorage] = useState<StorageSubTab>('fridge');
  const [modalQty, setModalQty] = useState('1');
  const [isAddingItem, setIsAddingItem] = useState(false);
  const [busyIds, setBusyIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    let mounted = true;
    const hydrateToBuy = async () => {
      try {
        const [rawItems, rawChecked, rawDismissed, rawGuideSeen] = await Promise.all([
          AsyncStorage.getItem(STORAGE_KEYS.toBuyItems),
          AsyncStorage.getItem(STORAGE_KEYS.checkedNames),
          AsyncStorage.getItem(STORAGE_KEYS.dismissedNames),
          AsyncStorage.getItem(STORAGE_KEYS.guideSeen),
        ]);
        if (!mounted) return;
        setToBuyItems(parseToBuyItems(rawItems));
        setCheckedNames(parseStringArray(rawChecked));
        setDismissedNames(parseStringArray(rawDismissed));
        if (rawGuideSeen !== 'true') {
          setGuideVisible(true);
        }
      } catch (err) {
        console.warn('Failed to load To Buy storage:', err);
      } finally {
        if (mounted) setStorageHydrated(true);
      }
    };
    void hydrateToBuy();
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!storageHydrated) return;
    void AsyncStorage.setItem(STORAGE_KEYS.toBuyItems, JSON.stringify(toBuyItems));
  }, [toBuyItems, storageHydrated]);

  useEffect(() => {
    if (!storageHydrated) return;
    void AsyncStorage.setItem(STORAGE_KEYS.checkedNames, JSON.stringify(checkedNames));
  }, [checkedNames, storageHydrated]);

  useEffect(() => {
    if (!storageHydrated) return;
    void AsyncStorage.setItem(STORAGE_KEYS.dismissedNames, JSON.stringify(dismissedNames));
  }, [dismissedNames, storageHydrated]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(''), 3000);
    return () => clearTimeout(timer);
  }, [notice]);

  const loadData = useCallback(async (isPullRefresh = false) => {
    if (isPullRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setErrorMsg('');
    setAuthRequired(false);

    try {
      const lang = await getLanguage();
      const [invRes, alertsRes, savedPlan] = await Promise.all([
        fetchInventory(lang),
        fetchShoppingAlerts(lang),
        readWeeklyPlan(),
      ]);
      setInventory(Array.isArray(invRes.items) ? invRes.items : []);
      setAlerts(Array.isArray(alertsRes.items) ? alertsRes.items : []);

      if (savedPlan.length > 0) {
        setWeeklyPlan(savedPlan);
      } else {
        try {
          const prefs = await readWeeklyPlanPrefs();
          const diet = prefs?.dietMode ?? 'both';
          const seed = prefs?.seed ?? 0;
          const recipesRes = await fetchRecipes(lang, seed);
          const generatedPlan =
            recipesRes.weeklyPlan && recipesRes.weeklyPlan.length === 7 && diet === 'both'
              ? recipesRes.weeklyPlan
              : buildWeeklyPlan((recipesRes.recipes ?? []) as ApiRecipe[], diet, seed);
          if (generatedPlan.length > 0) {
            setWeeklyPlan(generatedPlan);
            await saveWeeklyPlan(generatedPlan);
          }
        } catch (planErr) {
          console.warn('Unable to auto-load 7-day meal plan for To Buy:', planErr);
        }
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to load kitchen inventory.';
      if ((err instanceof ApiError && err.status === 401) || /authentication required/i.test(message)) {
        setAuthRequired(true);
        setInventory([]);
        setAlerts([]);
        setWeeklyPlan([]);
        setToBuyItems([]);
        setErrorMsg('');
      } else {
        setErrorMsg(message);
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadData(false);
    }, [loadData, lang])
  );

  useEffect(() => {
    return subscribeAuthChanged(() => {
      void loadData(false);
    });
  }, [loadData]);

  const inStockCount = useMemo(
    () => inventory.filter((item) => item.quantity > 0).length,
    [inventory]
  );

  const fridgeItems = useMemo(
    () => inventory.filter((item) => !isPantryCategory(item.category)),
    [inventory]
  );

  const pantryItems = useMemo(
    () => inventory.filter((item) => isPantryCategory(item.category)),
    [inventory]
  );

  const filteredAvailableItems = useMemo(() => {
    const source = availableSubTab === 'pantry' ? pantryItems : fridgeItems;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return source;
    return source.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        (item.category ?? '').toLowerCase().includes(q)
    );
  }, [availableSubTab, fridgeItems, pantryItems, searchQuery]);

  const checkedSet = useMemo(() => new Set(checkedNames), [checkedNames]);
  const dismissedSet = useMemo(() => new Set(dismissedNames), [dismissedNames]);

  const planShoppingDiff = useMemo(() => {
    const availableNames = inventory
      .filter((item) => item.quantity > 0)
      .map((item) => item.name);
    return calculateWeeklyShopping(weeklyPlan, availableNames);
  }, [weeklyPlan, inventory]);

  const activeToBuyItems = useMemo(() => {
    const manualItems = toBuyItems.filter(
      (item) => !dismissedSet.has(normalizeKey(item.name))
    );
    const seenKeys = new Set(manualItems.map((item) => normalizeKey(item.name)));

    const planItems: ToBuyItem[] = [
      ...planShoppingDiff.fridgeToBuy,
      ...planShoppingDiff.pantryToBuy,
    ]
      .filter((entry) => {
        const key = normalizeKey(entry.item);
        if (!key || dismissedSet.has(key) || seenKeys.has(key)) return false;
        seenKeys.add(key);
        return true;
      })
      .map((entry) => ({
        id: `plan:${entry.isPantry ? 'pantry' : 'fridge'}:${normalizeKey(entry.item)}`,
        name: entry.item,
        quantity: entry.quantity,
        isPantry: entry.isPantry,
        isCustom: false,
      }));

    return [...manualItems, ...planItems];
  }, [toBuyItems, planShoppingDiff, dismissedSet]);

  const checkedToBuyCount = useMemo(
    () => activeToBuyItems.filter((item) => checkedSet.has(normalizeKey(item.name))).length,
    [activeToBuyItems, checkedSet]
  );

  const uncheckedToBuyItems = useMemo(
    () => activeToBuyItems.filter((item) => !checkedSet.has(normalizeKey(item.name))),
    [activeToBuyItems, checkedSet]
  );

  const visibleToBuyItems = useMemo(
    () =>
      uncheckedToBuyItems.filter((item) =>
        toBuySubTab === 'pantry' ? item.isPantry : !item.isPantry
      ),
    [uncheckedToBuyItems, toBuySubTab]
  );

  const toBuyFridgeCount = useMemo(
    () => uncheckedToBuyItems.filter((item) => !item.isPantry).length,
    [uncheckedToBuyItems]
  );

  const toBuyPantryCount = useMemo(
    () => uncheckedToBuyItems.filter((item) => item.isPantry).length,
    [uncheckedToBuyItems]
  );

  const alertItems = alerts;

  const setItemBusy = (key: string, busy: boolean) => {
    setBusyIds((prev) => ({ ...prev, [key]: busy }));
  };

  const addItemToBuyList = useCallback(
    (name: string, isPantry: boolean, isCustom: boolean) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      const key = normalizeKey(trimmed);

      setDismissedNames((prev) => prev.filter((d) => d !== key));
      setCheckedNames((prev) => prev.filter((c) => c !== key));

      setToBuyItems((prev) => {
        const existing = prev.find((entry) => normalizeKey(entry.name) === key);
        if (existing) {
          return prev.map((entry) =>
            normalizeKey(entry.name) === key ? { ...entry, isPantry } : entry
          );
        }
        return [
          {
            id: `${isCustom ? 'custom' : 'item'}:${Date.now()}:${Math.random().toString(36).slice(2, 6)}`,
            name: trimmed,
            isPantry,
            isCustom,
          },
          ...prev,
        ];
      });

      setNotice(`Added "${trimmed}" to To Buy (${isPantry ? 'Pantry' : 'Fridge'})`);
    },
    []
  );

  const handleAdjustQuantity = async (item: InventoryItem, delta: number) => {
    const busyKey = `inv:${item.id}`;
    if (busyIds[busyKey]) return;

    const nextQty = item.quantity + delta;
    const prevInventory = inventory;
    setItemBusy(busyKey, true);

    if (nextQty <= 0) {
      setInventory((prev) => prev.filter((entry) => entry.id !== item.id));
    } else {
      setInventory((prev) =>
        prev.map((entry) => (entry.id === item.id ? { ...entry, quantity: nextQty } : entry))
      );
    }

    try {
      await updateInventoryItem({ id: item.id, quantity: Math.max(0, nextQty) });
      if (nextQty <= 0) {
        setAlerts((prev) => prev.filter((entry) => entry.id !== item.id));
      }
    } catch (err) {
      setInventory(prevInventory);
      Alert.alert(
        'Update Failed',
        err instanceof Error ? err.message : 'Could not update quantity.'
      );
    } finally {
      setItemBusy(busyKey, false);
    }
  };

  const handleDeleteInventory = (item: InventoryItem) => {
    Alert.alert('Delete Item', `Remove "${item.name}" from your kitchen?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          const busyKey = `inv:${item.id}`;
          const prevInventory = inventory;
          setItemBusy(busyKey, true);
          setInventory((prev) => prev.filter((entry) => entry.id !== item.id));
          try {
            await deleteInventoryItem(item.id);
            setAlerts((prev) => prev.filter((entry) => entry.id !== item.id));
          } catch (err) {
            setInventory(prevInventory);
            Alert.alert(
              'Delete Failed',
              err instanceof Error ? err.message : 'Could not delete item.'
            );
          } finally {
            setItemBusy(busyKey, false);
          }
        },
      },
    ]);
  };

  const openAddModal = () => {
    setModalName('');
    setModalStorage(availableSubTab);
    setModalQty('1');
    setAddModalVisible(true);
  };

  const handleSaveNewItem = async () => {
    const trimmed = modalName.trim();
    if (!trimmed) {
      Alert.alert('Name Required', 'Please enter an item name.');
      return;
    }
    const parsedQty = Math.max(1, parseInt(modalQty, 10) || 1);
    setIsAddingItem(true);
    try {
      const res = await addInventoryItem({
        name: trimmed,
        category: modalStorage === 'pantry' ? 'Pantry' : 'Produce',
        quantity: parsedQty,
      });
      if (res.item) {
        setInventory((prev) => [res.item, ...prev.filter((entry) => entry.id !== res.item.id)]);
      } else {
        await loadData(false);
      }
      setAvailableSubTab(modalStorage);
      setAddModalVisible(false);
      setNotice(`Added "${trimmed}" to ${modalStorage === 'pantry' ? 'Pantry' : 'Fridge'}`);
    } catch (err) {
      Alert.alert(
        'Add Failed',
        err instanceof Error ? err.message : 'Could not add item to inventory.'
      );
    } finally {
      setIsAddingItem(false);
    }
  };

  const handleAddCustomToBuy = () => {
    const trimmed = customInput.trim();
    if (!trimmed) return;
    addItemToBuyList(trimmed, toBuySubTab === 'pantry', true);
    setCustomInput('');
  };

  const handleCheckToBuyItem = (item: ToBuyItem) => {
    const key = normalizeKey(item.name);
    setCheckedNames((prev) => (prev.includes(key) ? prev : [...prev, key]));
    setNotice(`Marked "${item.name}" as bought`);
  };

  const handleDeleteToBuyItem = (item: ToBuyItem) => {
    const key = normalizeKey(item.name);
    setToBuyItems((prev) =>
      prev.filter((entry) => entry.id !== item.id && normalizeKey(entry.name) !== key)
    );
    if (!item.isCustom) {
      setDismissedNames((prev) => (prev.includes(key) ? prev : [...prev, key]));
    }
    setCheckedNames((prev) => prev.filter((c) => c !== key));
  };

  const handleMoveToStorage = async (item: ToBuyItem, target: StorageSubTab) => {
    const busyKey = `buy:${item.id}`;
    if (busyIds[busyKey]) return;
    setItemBusy(busyKey, true);

    try {
      const res = await addInventoryItem({
        name: item.name,
        category: target === 'pantry' ? 'Pantry' : 'Produce',
        quantity: 1,
      });
      if (res.item) {
        setInventory((prev) => [res.item, ...prev.filter((entry) => entry.id !== res.item.id)]);
      }
      const key = normalizeKey(item.name);
      setToBuyItems((prev) =>
        prev.filter((entry) => entry.id !== item.id && normalizeKey(entry.name) !== key)
      );
      setCheckedNames((prev) => prev.filter((c) => c !== key));
      if (!item.isCustom) {
        setDismissedNames((prev) => (prev.includes(key) ? prev : [...prev, key]));
      }
      setNotice(`Moved "${item.name}" to ${target === 'pantry' ? 'Pantry' : 'Fridge'}`);
    } catch (err) {
      Alert.alert(
        'Move Failed',
        err instanceof Error ? err.message : 'Could not add item to kitchen inventory.'
      );
    } finally {
      setItemBusy(busyKey, false);
    }
  };

  const handleResetCheckedToBuy = () => {
    setCheckedNames([]);
    setNotice('Restored bought items to To Buy');
  };

  const handleShareToBuy = async () => {
    if (uncheckedToBuyItems.length === 0) {
      Alert.alert('Shopping List Empty', 'Add items to your To Buy list before sharing.');
      return;
    }

    const fridgeList = uncheckedToBuyItems.filter((item) => !item.isPantry);
    const pantryList = uncheckedToBuyItems.filter((item) => item.isPantry);
    const sections: string[] = [];

    if (fridgeList.length > 0) {
      sections.push(
        `Fridge:\n${fridgeList
          .map((i) => `• ${i.name}${i.quantity ? ` — ${i.quantity}` : ''}`)
          .join('\n')}`
      );
    }
    if (pantryList.length > 0) {
      sections.push(
        `Pantry:\n${pantryList
          .map((i) => `• ${i.name}${i.quantity ? ` — ${i.quantity}` : ''}`)
          .join('\n')}`
      );
    }

    const message = `Shopping List\n\n${sections.join('\n\n')}`;
    try {
      await Share.share({ title: 'Shopping List', message });
    } catch (err) {
      Alert.alert(
        'Share Failed',
        err instanceof Error ? err.message : 'Unable to share shopping list.'
      );
    }
  };

  const renderInventoryRow = ({ item }: { item: InventoryItem }) => {
    const expiry = getExpiryMeta(item.expirationDate);
    const busy = Boolean(busyIds[`inv:${item.id}`]);

    return (
      <View style={styles.card}>
        <View style={styles.cardHeaderCol}>
          <Text style={styles.itemTitle} numberOfLines={2}>
            {item.name}
          </Text>
          {expiry && (
            <View
              style={[
                styles.expiryPill,
                expiry.tone === 'danger' && styles.expiryPillDanger,
                expiry.tone === 'warning' && styles.expiryPillWarning,
              ]}
            >
              <Text
                style={[
                  styles.expiryText,
                  expiry.tone === 'danger' && styles.expiryTextDanger,
                  expiry.tone === 'warning' && styles.expiryTextWarning,
                ]}
              >
                {expiry.label}
              </Text>
            </View>
          )}
        </View>

        <View style={styles.actionsRow}>
          <View style={styles.stepperGroup}>
            <Pressable
              onPress={() => void handleAdjustQuantity(item, -1)}
              disabled={busy}
              style={({ pressed }) => [styles.touch44, styles.stepperBtn, pressed && styles.pressed]}
              accessibilityLabel={`Decrease ${item.name} quantity`}
            >
              <Text style={styles.stepperSymbol}>−</Text>
            </Pressable>

            <View style={[styles.touch44, styles.qtyBox]}>
              <Text style={styles.qtyText}>{item.quantity}</Text>
            </View>

            <Pressable
              onPress={() => void handleAdjustQuantity(item, 1)}
              disabled={busy}
              style={({ pressed }) => [styles.touch44, styles.stepperBtn, pressed && styles.pressed]}
              accessibilityLabel={`Increase ${item.name} quantity`}
            >
              <Text style={styles.stepperSymbol}>+</Text>
            </Pressable>
          </View>

          <View style={styles.rightActionsGroup}>
            <Pressable
              onPress={() => addItemToBuyList(item.name, isPantryCategory(item.category), false)}
              style={({ pressed }) => [styles.touch44, styles.cartBtn, pressed && styles.pressed]}
              accessibilityLabel={`Add ${item.name} to To Buy`}
            >
              <AppIcon name="toBuy" size={20} />
            </Pressable>

            <Pressable
              onPress={() => handleDeleteInventory(item)}
              disabled={busy}
              style={({ pressed }) => [styles.touch44, styles.deleteBtn, pressed && styles.pressed]}
              accessibilityLabel={`Delete ${item.name}`}
            >
              <Text style={styles.deleteSymbol}>✕</Text>
            </Pressable>
          </View>
        </View>
      </View>
    );
  };

  const renderToBuyRow = ({ item }: { item: ToBuyItem }) => {
    const busy = Boolean(busyIds[`buy:${item.id}`]);
    const target: StorageSubTab = toBuySubTab;

    return (
      <View style={styles.toBuyRow}>
        <Pressable
          onPress={() => handleCheckToBuyItem(item)}
          style={({ pressed }) => [styles.touch44, styles.checkboxBtn, pressed && styles.pressed]}
          accessibilityLabel={`Mark ${item.name} as bought`}
        >
          <View style={styles.checkboxBox} />
        </Pressable>

        <View style={styles.toBuyInfo}>
          <Text style={styles.itemTitle} numberOfLines={2}>
            {item.name}
          </Text>
          {item.quantity ? (
            <Text style={styles.toBuyQtyText} numberOfLines={1}>
              {copy.needPrefix} {item.quantity}
            </Text>
          ) : null}
        </View>

        <Pressable
          onPress={() => void handleMoveToStorage(item, target)}
          disabled={busy}
          style={({ pressed }) => [styles.touch44, styles.moveBtn, pressed && styles.pressed]}
          accessibilityLabel={`Move ${item.name} to ${target === 'pantry' ? 'Pantry' : 'Fridge'}`}
        >
          <AppIcon name={target === 'pantry' ? 'pantry' : 'fridge'} size={20} />
        </Pressable>

        <Pressable
          onPress={() => handleDeleteToBuyItem(item)}
          style={({ pressed }) => [styles.touch44, styles.deleteBtn, pressed && styles.pressed]}
          accessibilityLabel={`Remove ${item.name} from To Buy`}
        >
          <Text style={styles.deleteSymbol}>✕</Text>
        </Pressable>
      </View>
    );
  };

  const renderAlertRow = ({ item }: { item: InventoryItem }) => {
    const isDepleted = item.quantity <= 0;
    const isPantry = isPantryCategory(item.category);

    return (
      <View style={styles.alertCard}>
        <View style={styles.cardHeaderCol}>
          <Text style={styles.itemTitle} numberOfLines={2}>
            {item.name}
          </Text>
          <View style={[styles.expiryPill, isDepleted ? styles.expiryPillWarning : styles.expiryPillDanger]}>
            <Text style={[styles.expiryText, isDepleted ? styles.expiryTextWarning : styles.expiryTextDanger]}>
              {isDepleted
                ? 'Out of stock'
                : `Expired${item.expirationDate ? ` · ${item.expirationDate}` : ''}`}
            </Text>
          </View>
        </View>

        <Pressable
          onPress={() => addItemToBuyList(item.name, isPantry, false)}
          style={({ pressed }) => [styles.buyAlertBtn, pressed && styles.pressed]}
          accessibilityLabel={`Add ${item.name} to To Buy`}
        >
          <Text style={styles.buyAlertBtnText}>+ Buy</Text>
        </Pressable>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['left', 'right']}>
      <KeyboardAvoidingView
        style={styles.flexOne}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {vibe === 'madurai' && (
          <View style={{ flexDirection: 'row', height: 4, width: '100%' }}>
            <View style={{ flex: 1, backgroundColor: theme.sareeMaroon }} />
            <View style={{ flex: 1, backgroundColor: theme.rickshawYellow }} />
            <View style={{ flex: 1, backgroundColor: theme.gopuramTeal }} />
            <View style={{ flex: 1, backgroundColor: '#DC2626' }} />
          </View>
        )}
        <View style={styles.header}>
          <View style={styles.titleRow}>
            <Pressable
              onPress={() => setGuideVisible(true)}
              style={({ pressed }) => [styles.guideBtn, pressed && styles.pressed]}
              accessibilityLabel="How Kitchen works"
            >
              <Text style={styles.guideBtnText}>{copy.howItWorks}</Text>
            </Pressable>
            <View style={styles.flexOne} />
            {activeTab === 'available' && !authRequired && (
              <Pressable
                onPress={openAddModal}
                style={({ pressed }) => [styles.addTopBtn, pressed && styles.pressed]}
                accessibilityLabel="Add inventory item"
              >
                <Text style={styles.addTopBtnText}>{copy.addBtn}</Text>
              </Pressable>
            )}
          </View>

          <View style={styles.topTabsBar} accessibilityRole="tablist">
            {(
              [
                { id: 'available', icon: 'available', label: copy.available, count: `${inStockCount}/${inventory.length}`, isAlert: false },
                { id: 'toBuy', icon: 'toBuy', label: copy.toBuy, count: `${checkedToBuyCount}/${activeToBuyItems.length}`, isAlert: false },
                { id: 'alerts', icon: 'alerts', label: copy.alerts, count: `${alertItems.length}`, isAlert: alertItems.length > 0 },
              ] as const
            ).map((tab) => {
              const selected = activeTab === tab.id;
              return (
                <Pressable
                  key={tab.id}
                  onPress={() => setActiveTab(tab.id)}
                  style={({ pressed }) => [
                    styles.topTabBtn,
                    selected && styles.topTabBtnActive,
                    pressed && styles.pressed,
                  ]}
                  accessibilityRole="tab"
                  accessibilityState={{ selected }}
                >
                  <View
                    style={[
                      styles.mailBadge,
                      tab.isAlert
                        ? styles.mailBadgeAlert
                        : selected
                          ? styles.mailBadgeActive
                          : styles.mailBadgeIdle,
                    ]}
                  >
                    <Text
                      style={[
                        styles.mailBadgeText,
                        tab.isAlert
                          ? styles.mailBadgeTextAlert
                          : selected
                            ? styles.mailBadgeTextActive
                            : styles.mailBadgeTextIdle,
                      ]}
                    >
                      {tab.count}
                    </Text>
                  </View>
                  <AppIcon name={tab.icon} size={20} />
                  <Text style={[styles.topTabLabel, selected && styles.topTabTextActive]}>
                    {tab.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {activeTab === 'available' && (
            <View style={styles.subSectionWrap}>
              <View style={styles.subTabsBar} accessibilityRole="tablist">
                {(
                  [
                    { id: 'fridge', icon: 'fridge', label: copy.fridge, count: fridgeItems.length },
                    { id: 'pantry', icon: 'pantry', label: copy.pantry, count: pantryItems.length },
                  ] as const
                ).map((sub) => {
                  const selected = availableSubTab === sub.id;
                  return (
                    <Pressable
                      key={sub.id}
                      onPress={() => setAvailableSubTab(sub.id)}
                      style={({ pressed }) => [
                        styles.subTabBtn,
                        selected && styles.subTabBtnActive,
                        pressed && styles.pressed,
                      ]}
                      accessibilityRole="tab"
                      accessibilityState={{ selected }}
                    >
                      <AppIcon name={sub.icon} size={18} />
                      <Text style={[styles.subTabText, selected && styles.subTabTextActive]}>
                        {sub.label}
                      </Text>
                      <View
                        style={[
                          styles.subMailBadge,
                          selected ? styles.mailBadgeActive : styles.mailBadgeIdle,
                        ]}
                      >
                        <Text
                          style={[
                            styles.subMailBadgeText,
                            selected ? styles.mailBadgeTextActive : styles.mailBadgeTextIdle,
                          ]}
                        >
                          {sub.count}
                        </Text>
                      </View>
                    </Pressable>
                  );
                })}
              </View>

              <View style={styles.searchWrap}>
                <TextInput
                  value={searchQuery}
                  onChangeText={setSearchQuery}
                  placeholder={availableSubTab === 'pantry' ? copy.searchPantry : copy.searchFridge}
                  placeholderTextColor={theme.textMuted}
                  style={styles.searchInput}
                  returnKeyType="search"
                  clearButtonMode="while-editing"
                />
                {searchQuery.length > 0 && Platform.OS !== 'ios' && (
                  <Pressable
                    onPress={() => setSearchQuery('')}
                    style={styles.clearSearchBtn}
                    accessibilityLabel="Clear search"
                  >
                    <Text style={styles.clearSearchText}>✕</Text>
                  </Pressable>
                )}
              </View>
            </View>
          )}

          {activeTab === 'toBuy' && (
            <View style={styles.subSectionWrap}>
              <View style={styles.subTabsBar} accessibilityRole="tablist">
                {(
                  [
                    { id: 'fridge', icon: 'fridge', label: copy.fridge, count: toBuyFridgeCount },
                    { id: 'pantry', icon: 'pantry', label: copy.pantry, count: toBuyPantryCount },
                  ] as const
                ).map((sub) => {
                  const selected = toBuySubTab === sub.id;
                  return (
                    <Pressable
                      key={sub.id}
                      onPress={() => setToBuySubTab(sub.id)}
                      style={({ pressed }) => [
                        styles.subTabBtn,
                        selected && styles.subTabBtnActive,
                        pressed && styles.pressed,
                      ]}
                      accessibilityRole="tab"
                      accessibilityState={{ selected }}
                    >
                      <AppIcon name={sub.icon} size={18} />
                      <Text style={[styles.subTabText, selected && styles.subTabTextActive]}>
                        {sub.label}
                      </Text>
                      <View
                        style={[
                          styles.subMailBadge,
                          selected ? styles.mailBadgeActive : styles.mailBadgeIdle,
                        ]}
                      >
                        <Text
                          style={[
                            styles.subMailBadgeText,
                            selected ? styles.mailBadgeTextActive : styles.mailBadgeTextIdle,
                          ]}
                        >
                          {sub.count}
                        </Text>
                      </View>
                    </Pressable>
                  );
                })}
              </View>

              <View style={styles.customAddRow}>
                <TextInput
                  value={customInput}
                  onChangeText={setCustomInput}
                  placeholder={toBuySubTab === 'pantry' ? copy.addPantryPlaceholder : copy.addFridgePlaceholder}
                  placeholderTextColor={theme.textMuted}
                  style={styles.customInput}
                  returnKeyType="done"
                  onSubmitEditing={handleAddCustomToBuy}
                />
                <Pressable
                  onPress={handleAddCustomToBuy}
                  disabled={!customInput.trim()}
                  style={({ pressed }) => [
                    styles.touch44,
                    styles.customAddBtn,
                    !customInput.trim() && styles.disabledBtn,
                    pressed && Boolean(customInput.trim()) && styles.pressed,
                  ]}
                  accessibilityLabel="Add item to To Buy"
                >
                  <Text style={styles.customAddBtnText}>+</Text>
                </Pressable>
                <Pressable
                  onPress={() => void handleShareToBuy()}
                  style={({ pressed }) => [styles.shareBtn, pressed && styles.pressed]}
                  accessibilityLabel="Share shopping list"
                >
                  <Text style={styles.shareBtnText}>{copy.share}</Text>
                </Pressable>
              </View>
              <Text style={styles.toBuyFormulaHint}>
                {copy.toBuyFormula}
              </Text>
            </View>
          )}
        </View>

        {errorMsg ? (
          <View style={styles.errorBanner}>
            <Text style={styles.errorText}>{errorMsg}</Text>
            <Pressable onPress={() => void loadData(false)} style={styles.retryBtn}>
              <Text style={styles.retryBtnText}>Retry</Text>
            </Pressable>
          </View>
        ) : null}

        {notice ? (
          <View style={styles.noticeBanner}>
            <Text style={styles.noticeText}>{notice}</Text>
          </View>
        ) : null}

        {loading && !refreshing && inventory.length === 0 ? (
          <View style={styles.centeredState}>
            <ActivityIndicator size="large" color={theme.teal} />
            <Text style={styles.emptySubtitle}>Loading kitchen...</Text>
          </View>
        ) : authRequired ? (
          <View style={styles.authPromptWrap}>
            <View style={styles.authPromptCard}>
              <ProfileBadge size={52} />
              <Text style={styles.emptyTitle}>Sign in to your private kitchen</Text>
              <Text style={styles.emptySubtitle}>
                Sign in to view and sync your Fridge, Pantry, photo scans, and 7-day To Buy list.
              </Text>
              <Pressable
                onPress={() => router.push('/modal')}
                style={({ pressed }) => [styles.authPrimaryBtn, pressed && styles.pressed]}
              >
                <Text style={styles.authPrimaryBtnText}>Sign in or Create Account</Text>
              </Pressable>
              <Pressable
                onPress={() => router.push('/(tabs)/recipes')}
                style={({ pressed }) => [styles.authSecondaryBtn, pressed && styles.pressed]}
              >
                <Text style={styles.authSecondaryBtnText}>Browse Sourashtra Recipes</Text>
              </Pressable>
            </View>
          </View>
        ) : activeTab === 'available' ? (
          <FlatList
            data={filteredAvailableItems}
            keyExtractor={(item) => String(item.id)}
            renderItem={renderInventoryRow}
            contentContainerStyle={styles.listContent}
            keyboardShouldPersistTaps="handled"
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => void loadData(true)}
                tintColor={theme.teal}
              />
            }
            ListEmptyComponent={
              <View style={styles.emptyCard}>
                <Text style={styles.emptyTitle}>
                  {searchQuery.trim()
                    ? 'No matching items'
                    : availableSubTab === 'pantry'
                      ? copy.emptyPantryTitle
                      : copy.emptyFridgeTitle}
                </Text>
                <Text style={styles.emptySubtitle}>
                  {searchQuery.trim()
                    ? 'Try another search term.'
                    : copy.emptyStockHint}
                </Text>
              </View>
            }
          />
        ) : activeTab === 'toBuy' ? (
          <FlatList
            data={visibleToBuyItems}
            keyExtractor={(item) => item.id}
            renderItem={renderToBuyRow}
            contentContainerStyle={styles.listContent}
            keyboardShouldPersistTaps="handled"
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => void loadData(true)}
                tintColor={theme.teal}
              />
            }
            ListFooterComponent={
              checkedToBuyCount > 0 ? (
                <Pressable
                  onPress={handleResetCheckedToBuy}
                  style={({ pressed }) => [styles.resetCheckedBtn, pressed && styles.pressed]}
                >
                  <Text style={styles.resetCheckedText}>
                    Reset {checkedToBuyCount} bought item{checkedToBuyCount === 1 ? '' : 's'}
                  </Text>
                </Pressable>
              ) : undefined
            }
            ListEmptyComponent={
              <View style={styles.emptyCard}>
                <Text style={styles.emptyTitle}>
                  {checkedToBuyCount > 0 && uncheckedToBuyItems.length === 0
                    ? copy.allBoughtTitle
                    : copy.noToBuyTitle}
                </Text>
                <Text style={styles.emptySubtitle}>
                  {copy.noToBuyHint}
                </Text>
              </View>
            }
          />
        ) : (
          <FlatList
            data={alertItems}
            keyExtractor={(item) => String(item.id)}
            renderItem={renderAlertRow}
            contentContainerStyle={styles.listContent}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => void loadData(true)}
                tintColor={theme.teal}
              />
            }
            ListEmptyComponent={
              <View style={styles.emptyCard}>
                <Text style={styles.emptyTitle}>{copy.noAlertsTitle}</Text>
                <Text style={styles.emptySubtitle}>
                  {copy.noAlertsHint}
                </Text>
              </View>
            }
          />
        )}

        <Modal
          visible={addModalVisible}
          transparent
          animationType="slide"
          onRequestClose={() => setAddModalVisible(false)}
        >
          <KeyboardAvoidingView
            style={styles.modalBackdrop}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          >
            <View style={styles.modalCard}>
              <Text style={styles.modalTitle}>Add Kitchen Item</Text>

              <Text style={styles.modalLabel}>Item Name</Text>
              <TextInput
                value={modalName}
                onChangeText={setModalName}
                placeholder="e.g., Tomatoes, Toor Dal"
                placeholderTextColor={theme.textMuted}
                style={styles.modalInput}
                autoFocus
                returnKeyType="done"
              />

              <Text style={styles.modalLabel}>Storage</Text>
              <View style={styles.subTabsBar}>
                {(
                  [
                    { id: 'fridge', icon: 'fridge', label: 'Fridge' },
                    { id: 'pantry', icon: 'pantry', label: 'Pantry' },
                  ] as const
                ).map((opt) => {
                  const selected = modalStorage === opt.id;
                  return (
                    <Pressable
                      key={opt.id}
                      onPress={() => setModalStorage(opt.id)}
                      style={[styles.subTabBtn, selected && styles.subTabBtnActive]}
                    >
                      <AppIcon name={opt.icon} size={18} />
                      <Text style={[styles.subTabText, selected && styles.subTabTextActive]}>
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Text style={styles.modalLabel}>Quantity</Text>
              <View style={styles.modalQtyRow}>
                <Pressable
                  onPress={() => {
                    const current = Math.max(1, parseInt(modalQty, 10) || 1);
                    setModalQty(String(Math.max(1, current - 1)));
                  }}
                  style={[styles.touch44, styles.stepperBtn]}
                >
                  <Text style={styles.stepperSymbol}>−</Text>
                </Pressable>
                <TextInput
                  value={modalQty}
                  onChangeText={(text) => setModalQty(text.replace(/[^0-9]/g, ''))}
                  keyboardType="number-pad"
                  style={styles.modalQtyInput}
                />
                <Pressable
                  onPress={() => {
                    const current = Math.max(1, parseInt(modalQty, 10) || 1);
                    setModalQty(String(current + 1));
                  }}
                  style={[styles.touch44, styles.stepperBtn]}
                >
                  <Text style={styles.stepperSymbol}>+</Text>
                </Pressable>
              </View>

              <View style={styles.modalActions}>
                <Pressable
                  onPress={() => setAddModalVisible(false)}
                  disabled={isAddingItem}
                  style={({ pressed }) => [styles.modalCancelBtn, pressed && styles.pressed]}
                >
                  <Text style={styles.modalCancelText}>Cancel</Text>
                </Pressable>
                <Pressable
                  onPress={() => void handleSaveNewItem()}
                  disabled={isAddingItem}
                  style={({ pressed }) => [
                    styles.modalSaveBtn,
                    isAddingItem && styles.disabledBtn,
                    pressed && !isAddingItem && styles.pressed,
                  ]}
                >
                  {isAddingItem ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text style={styles.modalSaveText}>Save Item</Text>
                  )}
                </Pressable>
              </View>
            </View>
          </KeyboardAvoidingView>
        </Modal>

        <Modal
          visible={guideVisible}
          transparent
          animationType="fade"
          onRequestClose={() => {
            setGuideVisible(false);
            void AsyncStorage.setItem(STORAGE_KEYS.guideSeen, 'true');
          }}
        >
          <View style={styles.modalBackdrop}>
            <View style={styles.guideCard}>
              <Text style={styles.modalTitle}>{copy.guideTitle}</Text>
              <Text style={styles.guideSubtitle}>
                {copy.guideSub}
              </Text>

              <View style={styles.guideStepRow}>
                <View style={styles.guideIconWrap}>
                  <AppIcon name="available" size={26} />
                </View>
                <View style={styles.guideStepBody}>
                  <Text style={styles.guideStepTitle}>{copy.guideStep1Title}</Text>
                  <Text style={styles.guideStepDesc}>
                    {copy.guideStep1Desc}
                  </Text>
                </View>
              </View>

              <View style={styles.guideStepRow}>
                <View style={styles.guideIconWrap}>
                  <AppIcon name="toBuy" size={26} />
                </View>
                <View style={styles.guideStepBody}>
                  <Text style={styles.guideStepTitle}>{copy.guideStep2Title}</Text>
                  <Text style={styles.guideStepDesc}>
                    {copy.guideStep2Desc}
                  </Text>
                </View>
              </View>

              <View style={styles.guideStepRow}>
                <View style={styles.guideIconWrap}>
                  <AppIcon name="alerts" size={26} />
                </View>
                <View style={styles.guideStepBody}>
                  <Text style={styles.guideStepTitle}>{copy.guideStep3Title}</Text>
                  <Text style={styles.guideStepDesc}>
                    {copy.guideStep3Desc}
                  </Text>
                </View>
              </View>

              <Pressable
                onPress={() => {
                  setGuideVisible(false);
                  void AsyncStorage.setItem(STORAGE_KEYS.guideSeen, 'true');
                }}
                style={({ pressed }) => [styles.authPrimaryBtn, pressed && styles.pressed]}
              >
                <Text style={styles.authPrimaryBtnText}>{copy.gotIt}</Text>
              </Pressable>
            </View>
          </View>
        </Modal>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const createStyles = (Theme: AppTheme) =>
  StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Theme.bgMain,
  },
  flexOne: {
    flex: 1,
  },
  header: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 10,
    backgroundColor: Theme.bgMain,
    borderBottomWidth: 1,
    borderBottomColor: Theme.border,
    gap: 10,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  screenTitle: {
    fontSize: 24,
    fontFamily: Fonts.headingBold,
    letterSpacing: 0.3,
    color: Theme.textMain,
  },
  addTopBtn: {
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: 10,
    backgroundColor: Theme.teal,
    alignItems: 'center',
    justifyContent: 'center',
    ...HoverShadow,
  },
  addTopBtnText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontFamily: Fonts.bold,
  },
  guideBtn: {
    minHeight: 38,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: Theme.bgInput,
    borderWidth: 1,
    borderColor: Theme.border,
    alignItems: 'center',
    justifyContent: 'center',
    ...SoftShadow,
  },
  guideBtnText: {
    color: Theme.teal,
    fontSize: 13,
    fontWeight: '700',
  },
  toBuyFormulaHint: {
    fontSize: 12,
    fontWeight: '600',
    color: Theme.textMuted,
    textAlign: 'center',
    paddingTop: 2,
  },
  guideCard: {
    backgroundColor: Theme.bgCard,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Theme.border,
    padding: 20,
    gap: 14,
  },
  guideSubtitle: {
    fontSize: 13,
    color: Theme.textMuted,
    marginTop: -6,
  },
  guideStepRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    backgroundColor: Theme.bgMain,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Theme.border,
    padding: 12,
  },
  guideIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: Theme.tealLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  guideStepBody: {
    flex: 1,
    gap: 3,
  },
  guideStepTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: Theme.textMain,
  },
  guideStepDesc: {
    fontSize: 13,
    color: Theme.textMuted,
    lineHeight: 18,
  },
  topTabsBar: {
    flexDirection: 'row',
    gap: 8,
    paddingTop: 4,
  },
  topTabBtn: {
    flex: 1,
    position: 'relative',
    minHeight: 56,
    borderRadius: 12,
    backgroundColor: Theme.bgCard,
    borderWidth: 1,
    borderColor: Theme.border,
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 10,
    paddingBottom: 6,
    paddingHorizontal: 4,
    gap: 2,
    ...SoftShadow,
  },
  topTabBtnActive: {
    backgroundColor: Theme.teal,
    borderColor: Theme.teal,
    ...HoverShadow,
  },
  mailBadge: {
    position: 'absolute',
    top: -6,
    right: 6,
    minWidth: 22,
    height: 19,
    borderRadius: 999,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    ...SoftShadow,
  },
  mailBadgeIdle: {
    backgroundColor: Theme.tealLight,
  },
  mailBadgeActive: {
    backgroundColor: Theme.accentGold,
  },
  mailBadgeAlert: {
    backgroundColor: Theme.danger,
  },
  mailBadgeText: {
    fontSize: 10,
    fontWeight: '800',
  },
  mailBadgeTextIdle: {
    color: Theme.teal,
  },
  mailBadgeTextActive: {
    color: '#FFFFFF',
  },
  mailBadgeTextAlert: {
    color: '#FFFFFF',
  },
  subMailBadge: {
    marginTop: -12,
    marginLeft: -2,
    minWidth: 20,
    height: 18,
    borderRadius: 999,
    paddingHorizontal: 5,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    ...SoftShadow,
  },
  subMailBadgeText: {
    fontSize: 10,
    fontWeight: '800',
  },
  topTabLabel: {
    fontSize: 16,
    fontFamily: Fonts.heading,
    color: Theme.textMain,
    textAlign: 'center',
  },
  topTabTextActive: {
    color: '#FFFFFF',
  },
  subSectionWrap: {
    gap: 10,
  },
  subTabsBar: {
    flexDirection: 'row',
    backgroundColor: Theme.bgInput,
    borderRadius: 12,
    padding: 4,
    gap: 6,
    borderWidth: 1,
    borderColor: Theme.border,
    ...SoftShadow,
  },
  subTabBtn: {
    flex: 1,
    flexDirection: 'row',
    minHeight: 42,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 8,
  },
  subTabBtnActive: {
    backgroundColor: Theme.teal,
    ...HoverShadow,
  },
  subTabText: {
    fontSize: 14,
    fontWeight: '700',
    color: Theme.textMuted,
    textAlign: 'center',
  },
  subTabTextActive: {
    color: '#FFFFFF',
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Theme.bgCard,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Theme.border,
    paddingHorizontal: 12,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    fontFamily: Fonts.regular,
    color: Theme.textMain,
    minHeight: 42,
    paddingVertical: 6,
  },
  clearSearchBtn: {
    minWidth: 36,
    minHeight: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  clearSearchText: {
    fontSize: 15,
    fontWeight: '700',
    color: Theme.textMuted,
  },
  customAddRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  customInput: {
    flex: 1,
    fontSize: 14,
    fontFamily: Fonts.regular,
    color: Theme.textMain,
    backgroundColor: Theme.bgCard,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Theme.border,
    minHeight: 44,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  customAddBtn: {
    borderRadius: 10,
    backgroundColor: Theme.teal,
    ...HoverShadow,
  },
  customAddBtnText: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '700',
    lineHeight: 24,
  },
  shareBtn: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: Theme.tealLight,
    borderWidth: 1,
    borderColor: Theme.border,
    alignItems: 'center',
    justifyContent: 'center',
    ...HoverShadow,
  },
  shareBtnText: {
    color: Theme.teal,
    fontSize: 14,
    fontWeight: '700',
  },
  errorBanner: {
    marginHorizontal: 16,
    marginTop: 10,
    padding: 12,
    borderRadius: 10,
    backgroundColor: Theme.dangerBg,
    borderWidth: 1,
    borderColor: Theme.danger,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  errorText: {
    flex: 1,
    color: Theme.danger,
    fontSize: 13,
    fontWeight: '600',
  },
  retryBtn: {
    minHeight: 36,
    paddingHorizontal: 12,
    borderRadius: 8,
    backgroundColor: Theme.danger,
    alignItems: 'center',
    justifyContent: 'center',
  },
  authPromptWrap: {
    flex: 1,
    justifyContent: 'center',
    padding: 20,
  },
  authPromptCard: {
    backgroundColor: Theme.bgCard,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Theme.border,
    padding: 24,
    alignItems: 'center',
    gap: 12,
  },
  authPrimaryBtn: {
    width: '100%',
    minHeight: 48,
    borderRadius: 12,
    backgroundColor: Theme.teal,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
    marginTop: 4,
    ...HoverShadow,
  },
  authPrimaryBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  authSecondaryBtn: {
    width: '100%',
    minHeight: 44,
    borderRadius: 12,
    backgroundColor: Theme.bgInput,
    borderWidth: 1,
    borderColor: Theme.border,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
    ...SoftShadow,
  },
  authSecondaryBtnText: {
    color: Theme.teal,
    fontSize: 14,
    fontWeight: '700',
  },
  retryBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  noticeBanner: {
    marginHorizontal: 16,
    marginTop: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: Theme.tealLight,
    borderWidth: 1,
    borderColor: Theme.border,
  },
  noticeText: {
    color: Theme.teal,
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
  },
  listContent: {
    padding: 16,
    gap: 10,
    paddingBottom: 28,
  },
  card: {
    backgroundColor: Theme.bgCard,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Theme.border,
    padding: 12,
    gap: 10,
    ...SoftShadow,
  },
  cardHeaderCol: {
    flex: 1,
    gap: 6,
  },
  itemTitle: {
    fontSize: 14,
    fontFamily: Fonts.semibold,
    color: Theme.textMain,
  },
  expiryPill: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: Theme.bgStrip,
  },
  expiryPillWarning: {
    backgroundColor: Theme.warningBg,
  },
  expiryPillDanger: {
    backgroundColor: Theme.dangerBg,
  },
  expiryText: {
    fontSize: 12,
    fontWeight: '700',
    color: Theme.textMuted,
  },
  expiryTextWarning: {
    color: Theme.warning,
  },
  expiryTextDanger: {
    color: Theme.danger,
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  stepperGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  rightActionsGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  touch44: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperBtn: {
    borderRadius: 10,
    backgroundColor: Theme.bgInput,
    borderWidth: 1,
    borderColor: Theme.border,
    ...SoftShadow,
  },
  stepperSymbol: {
    fontSize: 20,
    fontWeight: '700',
    color: Theme.textMain,
  },
  qtyBox: {
    borderRadius: 10,
    backgroundColor: Theme.bgMain,
    borderWidth: 1,
    borderColor: Theme.border,
  },
  qtyText: {
    fontSize: 16,
    fontWeight: '700',
    color: Theme.textMain,
  },
  cartBtn: {
    borderRadius: 10,
    backgroundColor: Theme.tealLight,
    borderWidth: 1,
    borderColor: Theme.border,
    ...SoftShadow,
  },
  cartEmoji: {
    fontSize: 18,
  },
  deleteBtn: {
    borderRadius: 10,
    backgroundColor: Theme.dangerBg,
    borderWidth: 1,
    borderColor: 'rgba(185, 28, 28, 0.28)',
    ...SoftShadow,
  },
  deleteSymbol: {
    fontSize: 16,
    fontWeight: '700',
    color: Theme.danger,
  },
  toBuyRow: {
    backgroundColor: Theme.bgCard,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Theme.border,
    padding: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  checkboxBtn: {
    borderRadius: 10,
  },
  checkboxBox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: Theme.teal,
    backgroundColor: Theme.bgMain,
  },
  toBuyInfo: {
    flex: 1,
    paddingRight: 4,
    gap: 2,
  },
  toBuyQtyText: {
    fontSize: 13,
    fontWeight: '600',
    color: Theme.textMuted,
  },
  moveBtn: {
    borderRadius: 10,
    backgroundColor: Theme.tealLight,
    borderWidth: 1,
    borderColor: Theme.border,
    ...SoftShadow,
  },
  moveBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: Theme.teal,
  },
  resetCheckedBtn: {
    marginTop: 6,
    minHeight: 44,
    borderRadius: 10,
    backgroundColor: Theme.bgStrip,
    borderWidth: 1,
    borderColor: Theme.border,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
    ...SoftShadow,
  },
  resetCheckedText: {
    fontSize: 14,
    fontWeight: '700',
    color: Theme.textMain,
  },
  alertCard: {
    backgroundColor: Theme.bgCard,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Theme.border,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    ...SoftShadow,
  },
  buyAlertBtn: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: Theme.teal,
    alignItems: 'center',
    justifyContent: 'center',
    ...HoverShadow,
  },
  buyAlertBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  centeredState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  emptyCard: {
    backgroundColor: Theme.bgCard,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Theme.border,
    padding: 24,
    alignItems: 'center',
    gap: 6,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: Theme.textMain,
    textAlign: 'center',
  },
  emptySubtitle: {
    fontSize: 14,
    color: Theme.textMuted,
    textAlign: 'center',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(31, 26, 23, 0.45)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: Theme.bgCard,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Theme.border,
    padding: 20,
    gap: 12,
  },
  modalTitle: {
    fontSize: 23,
    fontFamily: Fonts.heading,
    letterSpacing: 0.2,
    color: Theme.textMain,
  },
  modalLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: Theme.textMuted,
  },
  modalInput: {
    fontSize: 16,
    color: Theme.textMain,
    backgroundColor: Theme.bgMain,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Theme.border,
    minHeight: 46,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  modalQtyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  modalQtyInput: {
    minWidth: 64,
    minHeight: 44,
    fontSize: 16,
    fontWeight: '700',
    color: Theme.textMain,
    textAlign: 'center',
    backgroundColor: Theme.bgMain,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Theme.border,
    paddingHorizontal: 10,
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 6,
  },
  modalCancelBtn: {
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: 10,
    backgroundColor: Theme.bgInput,
    alignItems: 'center',
    justifyContent: 'center',
    ...SoftShadow,
  },
  modalCancelText: {
    fontSize: 15,
    fontWeight: '700',
    color: Theme.textMuted,
  },
  modalSaveBtn: {
    minHeight: 44,
    minWidth: 110,
    paddingHorizontal: 18,
    borderRadius: 10,
    backgroundColor: Theme.teal,
    alignItems: 'center',
    justifyContent: 'center',
    ...HoverShadow,
  },
  modalSaveText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  disabledBtn: {
    opacity: 0.55,
  },
  pressed: {
    opacity: 0.8,
  },
});
