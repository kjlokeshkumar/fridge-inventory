import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FlatList,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { type AppTheme, Fonts, HoverShadow, SoftShadow } from '@/constants/Theme';
import { AppIcon, type AppIconName } from '@/components/AppIcon';
import { useMobileCopy } from '@/lib/i18n';
import { StepOperationIcon } from '@/components/StepOperationIcon';
import { TeaMasterLoader } from '@/components/TeaMasterLoader';
import { getIngredientImageUri, getRecipeImageUri } from '@/lib/recipeImages';
import {
  type DishFeedback,
  fetchDishFeedback,
  fetchRecipes,
  getLanguage,
  MealSlot,
  Recipe,
  saveDishFeedback,
  trackUserEvent,
  WeeklyPlanDay,
} from '@/lib/api';
import {
  ApiRecipe,
  buildWeeklyPlan,
  DietMode,
  isNonVegRecipe,
  readWeeklyPlanPrefs,
  saveWeeklyPlan,
  saveWeeklyPlanPrefs,
  SlotKey,
} from '@/lib/weeklyShopping';

type TopTab = 'plan' | 'recipes';

interface ModalContext {
  slotLabel?: string;
  pairingNote?: string;
  primary: ApiRecipe;
  secondary?: ApiRecipe;
}

const DAY_PILLS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

const MEAL_SLOTS: { key: SlotKey; label: string; icon: AppIconName }[] = [
  { key: 'breakfast', label: 'Breakfast', icon: 'breakfast' },
  { key: 'lunch', label: 'Lunch', icon: 'lunch' },
  { key: 'eveningSnack', label: 'Evening Snacks', icon: 'snack' },
  { key: 'dinner', label: 'Dinner', icon: 'dinner' },
];

function formatRecipeTitle(raw?: string): string {
  if (!raw) return '';
  let clean = raw.replace(/\s*\/\s*[\u0B80-\u0BFF][\u0B80-\u0BFF\s]*/g, '').trim();
  clean = clean.replace(/Losto\(sourashtra\)/i, 'Losto');
  if (clean.includes(' — ')) {
    clean = clean.split(' — ')[0].trim();
  }
  return clean;
}

function getIngredientsList(recipe: ApiRecipe): string[] {
  if (Array.isArray(recipe.ingredients) && recipe.ingredients.length > 0) {
    return recipe.ingredients;
  }
  return [
    ...(recipe.fridgeIngredientsUsed ?? []),
    ...(recipe.pantryAdditives ?? []),
  ].filter(Boolean);
}

function getStepsList(recipe: ApiRecipe): string[] {
  if (Array.isArray(recipe.steps) && recipe.steps.length > 0) {
    return recipe.steps;
  }
  if (recipe.instructions) {
    return recipe.instructions
      .split(/\r?\n+/)
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
}

const STEP_OPERATIONS: { pattern: RegExp; icon: string; label: string }[] = [
  { pattern: /\b(pressure[\s-]?cook|whistle|cooker)\b/i, icon: '🫕', label: 'Pressure Cook' },
  { pattern: /\b(chop|dice|slice|mince|cut|peel|grate|julienne)\b/i, icon: '🔪', label: 'Chop' },
  { pattern: /\b(grind|blend|puree|crush|pound|paste)\b/i, icon: '🌀', label: 'Grind' },
  { pattern: /\b(extract|squeeze|juice|strain|filter)\b/i, icon: '🍋', label: 'Extract & Strain' },
  { pattern: /\b(cup|cups|scoop|measure|portion)\b/i, icon: '🥤', label: 'Measure' },
  { pattern: /\b(temper|tadka|splutter|saut[eé]|roast|fry|sear|brown)\b/i, icon: '🍳', label: 'Temper & Roast' },
  { pattern: /\b(heat|warm|preheat|melt)\b/i, icon: '♨️', label: 'Heat' },
  { pattern: /\b(pour|transfer|ladle|drizzle)\b/i, icon: '🫗', label: 'Pour' },
  { pattern: /\b(boil|simmer|steam|cook|bake|reduce)\b/i, icon: '🔥', label: 'Cook' },
  { pattern: /\b(fold|toss|coat|soak|wash|rinse|drain|mix|stir|whisk|combine|knead|ferment)\b/i, icon: '🥣', label: 'Prep & Mix' },
  { pattern: /\b(sprinkle|dust|garnish|serve|plate|top)\b/i, icon: '🌿', label: 'Garnish & Serve' },
];

function getStepOperation(step: string): { icon: string; label: string } {
  for (const op of STEP_OPERATIONS) {
    if (op.pattern.test(step)) {
      return { icon: op.icon, label: op.label };
    }
  }
  return { icon: '👩‍🍳', label: 'Prepare' };
}

function getUniqueStepOperations(steps: string[]): { icon: string; label: string }[] {
  const seen = new Set<string>();
  const ops: { icon: string; label: string }[] = [];
  for (const step of steps) {
    const op = getStepOperation(step);
    if (!seen.has(op.label)) {
      seen.add(op.label);
      ops.push(op);
    }
  }
  return ops;
}

export default function RecipesScreen() {
  const { lang, vibe, copy, theme } = useMobileCopy();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [activeTab, setActiveTab] = useState<TopTab>('plan');
  const [dietMode, setDietMode] = useState<DietMode>('both');
  const [seed, setSeed] = useState(0);
  const [selectedDayIndex, setSelectedDayIndex] = useState(() => new Date().getDay());

  const [recipes, setRecipes] = useState<ApiRecipe[]>([]);
  const [apiWeeklyPlan, setApiWeeklyPlan] = useState<WeeklyPlanDay[] | undefined>(undefined);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [feedbackMap, setFeedbackMap] = useState<Record<string, DishFeedback>>({});
  const [modalCtx, setModalCtx] = useState<ModalContext | null>(null);
  const [modalTab, setModalTab] = useState<'primary' | 'secondary'>('primary');

  const getDishSlug = (recipe?: { id?: string; title?: string } | null) =>
    (recipe?.id || recipe?.title || '').trim().toLowerCase();

  const loadData = useCallback(async (nextSeed: number, isRefresh = false) => {
    try {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);
      const lang = await getLanguage();
      const [data, fbRes] = await Promise.all([
        fetchRecipes(lang, nextSeed),
        fetchDishFeedback().catch(() => ({ success: false, feedback: [] as DishFeedback[] })),
      ]);
      setRecipes((data.recipes ?? []) as ApiRecipe[]);
      setApiWeeklyPlan(data.weeklyPlan);
      if (Array.isArray(fbRes.feedback)) {
        const nextMap: Record<string, DishFeedback> = {};
        for (const row of fbRes.feedback) {
          nextMap[row.dishSlug] = row;
        }
        setFeedbackMap(nextMap);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load recipes.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  const [prefsHydrated, setPrefsHydrated] = useState(false);

  useEffect(() => {
    let mounted = true;
    void readWeeklyPlanPrefs().then((prefs) => {
      if (!mounted) return;
      if (prefs) {
        setDietMode(prefs.dietMode);
        setSeed(prefs.seed);
      }
      setPrefsHydrated(true);
    });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!prefsHydrated) return;
    void saveWeeklyPlanPrefs({ dietMode, seed });
  }, [dietMode, seed, prefsHydrated]);

  useEffect(() => {
    if (!prefsHydrated) return;
    void loadData(seed);
  }, [loadData, seed, prefsHydrated, lang]);

  const weeklyPlan = useMemo(() => {
    if (apiWeeklyPlan && apiWeeklyPlan.length === 7 && dietMode === 'both') {
      return apiWeeklyPlan;
    }
    return buildWeeklyPlan(recipes, dietMode, seed);
  }, [apiWeeklyPlan, recipes, dietMode, seed]);

  useEffect(() => {
    if (weeklyPlan.length > 0) {
      void saveWeeklyPlan(weeklyPlan);
    }
  }, [weeklyPlan]);

  const activeDay: WeeklyPlanDay | undefined = useMemo(() => {
    const pill = DAY_PILLS[selectedDayIndex];
    return (
      weeklyPlan.find((d) =>
        d.dayName.toLowerCase().includes(pill.toLowerCase())
      ) ??
      weeklyPlan[selectedDayIndex] ??
      weeklyPlan[0]
    );
  }, [weeklyPlan, selectedDayIndex]);

  const filteredRecipes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return recipes.filter((r) => {
      if (favoritesOnly && !feedbackMap[getDishSlug(r)]?.isFavorite) {
        return false;
      }
      if (!q) return true;
      return (
        r.title.toLowerCase().includes(q) ||
        (r.category?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [recipes, searchQuery, favoritesOnly, feedbackMap]);

  const toggleFavorite = async (recipe?: { id?: string; title?: string } | null) => {
    const slug = getDishSlug(recipe);
    if (!slug) return;
    const prev = feedbackMap[slug];
    const nextFav = !prev?.isFavorite;
    setFeedbackMap((cur) => ({
      ...cur,
      [slug]: {
        dishSlug: slug,
        reaction: nextFav ? 'like' : null,
        isFavorite: nextFav,
        cookedCount: prev?.cookedCount ?? 0,
        lastCookedAt: prev?.lastCookedAt ?? null,
      },
    }));
    try {
      const res = await saveDishFeedback({
        dishSlug: slug,
        reaction: nextFav ? 'like' : null,
        isFavorite: nextFav,
      });
      if (res.item) {
        setFeedbackMap((cur) => ({ ...cur, [slug]: res.item }));
      }
    } catch {
      // Keep optimistic UI if offline/unauthenticated
    }
  };

  const markDishCooked = async (recipe?: { id?: string; title?: string } | null) => {
    const slug = getDishSlug(recipe);
    if (!slug) return;
    const prev = feedbackMap[slug];
    setFeedbackMap((cur) => ({
      ...cur,
      [slug]: {
        dishSlug: slug,
        reaction: prev?.reaction ?? null,
        isFavorite: prev?.isFavorite ?? false,
        cookedCount: (prev?.cookedCount ?? 0) + 1,
        lastCookedAt: new Date().toISOString(),
      },
    }));
    try {
      const res = await saveDishFeedback({ dishSlug: slug, markCooked: true });
      if (res.item) {
        setFeedbackMap((cur) => ({ ...cur, [slug]: res.item }));
      }
    } catch {
      // Keep optimistic UI
    }
  };

  const openSlotModal = (
    slotLabel: string,
    slot?: MealSlot,
    initialTab: 'primary' | 'secondary' = 'primary'
  ) => {
    if (!slot?.primaryRecipe) return;
    trackUserEvent('recipe_opened', { dishSlug: getDishSlug(slot.primaryRecipe), slot: slotLabel });
    setModalTab(initialTab === 'secondary' && slot.secondaryRecipe ? 'secondary' : 'primary');
    setModalCtx({
      slotLabel,
      pairingNote: slot.pairingTraditionNote,
      primary: slot.primaryRecipe as ApiRecipe,
      secondary: slot.secondaryRecipe as ApiRecipe | undefined,
    });
  };

  const openRecipeModal = (recipe: ApiRecipe) => {
    trackUserEvent('recipe_opened', { dishSlug: getDishSlug(recipe) });
    setModalTab('primary');
    setModalCtx({ primary: recipe });
  };

  const activeModalRecipe =
    modalTab === 'secondary' && modalCtx?.secondary
      ? modalCtx.secondary
      : modalCtx?.primary;

  return (
    <SafeAreaView style={styles.safeArea} edges={['left', 'right']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {/* Top 2-Tab Segmented Switch */}
        <View style={styles.header}>
          <View style={styles.segmentedBar}>
            <Pressable
              style={[styles.segmentBtn, activeTab === 'plan' && styles.segmentBtnActive]}
              onPress={() => setActiveTab('plan')}
            >
              <Text
                style={[
                  styles.segmentText,
                  activeTab === 'plan' && styles.segmentTextActive,
                ]}
              >
                📅 {copy.planTab}
              </Text>
            </Pressable>
            <Pressable
              style={[styles.segmentBtn, activeTab === 'recipes' && styles.segmentBtnActive]}
              onPress={() => setActiveTab('recipes')}
            >
              <Text
                style={[
                  styles.segmentText,
                  activeTab === 'recipes' && styles.segmentTextActive,
                ]}
              >
                🍳 {copy.recipesTab}
              </Text>
            </Pressable>
          </View>
        </View>

        {loading && recipes.length === 0 ? (
          <View style={styles.centered}>
            <TeaMasterLoader
              theme={theme}
              caption={
                vibe === 'madurai'
                  ? lang === 'Tamil'
                    ? 'மதுரை மீட்டர் டீ ஆத்திக்கிட்டு இருக்கோம்…'
                    : 'Meter tea aathikittu irukkom boss…'
                  : lang === 'Tamil'
                    ? 'சமையல் குறிப்புகள் தயாராகிறது…'
                    : 'Brewing meter tea & recipes…'
              }
            />
          </View>
        ) : error && recipes.length === 0 ? (
          <View style={styles.centered}>
            <Text style={styles.errorText}>{error}</Text>
            <Pressable style={styles.primaryBtn} onPress={() => void loadData(seed)}>
              <Text style={styles.primaryBtnText}>Retry</Text>
            </Pressable>
          </View>
        ) : activeTab === 'plan' ? (
          <ScrollView
            style={styles.flex}
            contentContainerStyle={styles.scrollContent}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => void loadData(seed, true)}
                tintColor={theme.teal}
              />
            }
          >
            {/* 3-Way Diet Filter + Shuffle */}
            <View style={styles.controlsRow}>
              <View style={styles.dietRow}>
                {(
                  [
                    { key: 'veg', icon: 'veg', label: copy.veg },
                    { key: 'nonveg', icon: 'nonveg', label: copy.nonVeg },
                    { key: 'both', icon: 'bothDiet', label: copy.both },
                  ] as const
                ).map((item) => {
                  const selected = dietMode === item.key;
                  return (
                    <Pressable
                      key={item.key}
                      style={[styles.dietPill, selected && styles.dietPillActive]}
                      onPress={() => setDietMode(item.key)}
                    >
                      <AppIcon name={item.icon} size={16} />
                      <Text
                        style={[
                          styles.dietPillText,
                          selected && styles.dietPillTextActive,
                        ]}
                      >
                        {item.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Pressable
                style={styles.shuffleBtn}
                onPress={() => setSeed((prev) => prev + 1)}
              >
                <Text style={styles.shuffleBtnText}>🔀 {copy.shuffle}</Text>
              </Pressable>
            </View>

            <Pressable
              onPress={() => router.push('/(tabs)')}
              style={({ pressed }) => [styles.toBuySyncBanner, pressed && styles.cardPressed]}
              accessibilityLabel="View auto-populated To Buy list in Kitchen"
            >
              <AppIcon name="toBuy" size={18} />
              <Text style={styles.toBuySyncText}>
                {copy.toBuySyncPrefix}
                <Text style={styles.toBuySyncBold}>{copy.toBuySyncLink}</Text>
                {copy.toBuySyncSuffix}
              </Text>
            </Pressable>

            {/* Horizontal Day Pills (Sun..Sat) */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.dayPillsRow}
            >
              {DAY_PILLS.map((label, idx) => {
                const selected = idx === selectedDayIndex;
                return (
                  <Pressable
                    key={label}
                    style={[styles.dayPill, selected && styles.dayPillActive]}
                    onPress={() => setSelectedDayIndex(idx)}
                  >
                    <Text
                      style={[
                        styles.dayPillText,
                        selected && styles.dayPillTextActive,
                      ]}
                    >
                      {label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            {/* Meal Slot Cards */}
            {activeDay ? (
              <View style={styles.slotsList}>
                {MEAL_SLOTS.map(({ key, label, icon }) => {
                  const slot = activeDay[key];
                  const mainTitle = formatRecipeTitle(
                    slot?.mainDishTitle || slot?.primaryRecipe?.title || 'Chef Selection'
                  );
                  const sideTitle = formatRecipeTitle(
                    slot?.pairedWithTitle || slot?.secondaryRecipe?.title
                  );
                  const slotDisplayLabel =
                    key === 'breakfast'
                      ? copy.breakfast
                      : key === 'lunch'
                        ? copy.lunch
                        : key === 'eveningSnack'
                          ? copy.eveningSnacks
                          : copy.dinner;
                  const canOpen = Boolean(slot?.primaryRecipe);

                  return (
                    <View key={key} style={styles.slotCard}>
                      <View style={styles.slotHeader}>
                        <View style={styles.slotLabelRow}>
                          <AppIcon name={icon} size={18} />
                          <Text style={styles.slotLabel}>{slotDisplayLabel}</Text>
                        </View>
                      </View>

                      <Pressable
                        style={({ pressed }) => [
                          styles.slotDishBtn,
                          pressed && canOpen && styles.cardPressed,
                        ]}
                        disabled={!canOpen}
                        onPress={() => openSlotModal(label, slot, 'primary')}
                      >
                        <View style={styles.slotThumbWrap}>
                          <Image
                            source={{ uri: getRecipeImageUri(slot?.primaryRecipe || { title: mainTitle }) }}
                            style={styles.slotThumb}
                            resizeMode="cover"
                          />
                        </View>
                        <Text style={styles.mainDishText} numberOfLines={2}>
                          🍽️ {mainTitle}
                        </Text>
                        {canOpen ? <Text style={styles.viewPill}>📖 →</Text> : null}
                      </Pressable>

                      {sideTitle ? (
                        <Pressable
                          style={({ pressed }) => [
                            styles.slotPairedBtn,
                            pressed && Boolean(slot?.secondaryRecipe) && styles.cardPressed,
                          ]}
                          disabled={!slot?.secondaryRecipe && !canOpen}
                          onPress={() =>
                            openSlotModal(
                              label,
                              slot,
                              slot?.secondaryRecipe ? 'secondary' : 'primary'
                            )
                          }
                        >
                          {slot?.secondaryRecipe ? (
                            <View style={styles.slotThumbWrap}>
                              <Image
                                source={{ uri: getRecipeImageUri(slot.secondaryRecipe) }}
                                style={styles.slotThumb}
                                resizeMode="cover"
                              />
                            </View>
                          ) : null}
                          <Text style={styles.sideDishText} numberOfLines={2}>
                            <Text style={styles.sideDishPrefix}>+ Paired with: </Text>
                            {sideTitle}
                          </Text>
                          <Text style={styles.viewPill}>📖 →</Text>
                        </Pressable>
                      ) : null}

                      {slot?.pairingTraditionNote ? (
                        <Text style={styles.pairingNoteText}>
                          ✨ {slot.pairingTraditionNote}
                        </Text>
                      ) : null}
                    </View>
                  );
                })}
              </View>
            ) : (
              <Text style={styles.mutedText}>No meal plan available.</Text>
            )}
          </ScrollView>
        ) : (
          <View style={styles.flex}>
            {/* Native Search Bar */}
            <View style={styles.searchRowWrap}>
              <View style={[styles.searchWrap, styles.searchWrapFlex]}>
                <TextInput
                  style={styles.searchInput}
                  value={searchQuery}
                  onChangeText={setSearchQuery}
                  placeholder={copy.searchRecipes}
                  placeholderTextColor={theme.textMuted}
                  returnKeyType="search"
                  clearButtonMode="while-editing"
                />
              </View>
              <Pressable
                onPress={() => setFavoritesOnly((prev) => !prev)}
                style={[styles.favFilterBtn, favoritesOnly && styles.favFilterBtnActive]}
                accessibilityLabel="Filter favorite recipes"
              >
                <Text style={[styles.favFilterText, favoritesOnly && styles.favFilterTextActive]}>
                  {favoritesOnly ? '♥ Favorites' : '♡ Favorites'}
                </Text>
              </Pressable>
            </View>

            {/* Recipes FlatList */}
            <FlatList
              data={filteredRecipes}
              keyExtractor={(item, index) => item.id ?? `${item.title}-${index}`}
              contentContainerStyle={styles.listContent}
              keyboardShouldPersistTaps="handled"
              refreshControl={
                <RefreshControl
                  refreshing={refreshing}
                  onRefresh={() => void loadData(seed, true)}
                  tintColor={theme.teal}
                />
              }
              ListEmptyComponent={
                <View style={styles.centered}>
                  <Text style={styles.mutedText}>No matching recipes found.</Text>
                </View>
              }
              renderItem={({ item }) => (
                <Pressable
                  style={({ pressed }) => [
                    styles.recipeCard,
                    pressed && styles.cardPressed,
                  ]}
                  onPress={() => openRecipeModal(item)}
                >
                  <View style={styles.recipeThumbWrap}>
                    <Image
                      source={{ uri: getRecipeImageUri(item) }}
                      style={styles.recipeThumb}
                      resizeMode="cover"
                    />
                  </View>
                  <View style={styles.recipeRowTop}>
                    <Text style={styles.recipeTitle} numberOfLines={2}>
                      {formatRecipeTitle(item.title)}
                    </Text>
                    <View style={styles.recipeActionsRight}>
                      <Pressable
                        onPress={() => void toggleFavorite(item)}
                        style={styles.heartBtn}
                        accessibilityLabel={`Favorite ${item.title}`}
                      >
                        <Text style={styles.heartText}>
                          {feedbackMap[getDishSlug(item)]?.isFavorite ? '♥' : '♡'}
                        </Text>
                      </Pressable>
                      <Text style={styles.dietTag}>
                        {isNonVegRecipe(item) ? '🍗' : '🥬'}
                      </Text>
                    </View>
                  </View>
                  <View style={styles.recipeMetaRow}>
                    {item.category ? (
                      <Text style={styles.recipeMeta} numberOfLines={1}>
                        {item.category}
                      </Text>
                    ) : null}
                  </View>
                </Pressable>
              )}
            />
          </View>
        )}

        {/* Native Recipe Detail Modal */}
        <Modal
          visible={Boolean(modalCtx)}
          animationType="slide"
          presentationStyle="pageSheet"
          onRequestClose={() => setModalCtx(null)}
        >
          <SafeAreaView style={styles.modalSafe}>
            <View style={styles.modalHeader}>
              <View style={styles.modalHeaderLeft}>
                {modalCtx?.slotLabel ? (
                  <Text style={styles.modalEyebrow}>{modalCtx.slotLabel}</Text>
                ) : null}
                <Text style={styles.modalTitle} numberOfLines={2}>
                  {formatRecipeTitle(activeModalRecipe?.title)}
                </Text>
              </View>
              <Pressable
                style={styles.closeBtn}
                onPress={() => setModalCtx(null)}
                accessibilityLabel="Close recipe details"
              >
                <Text style={styles.closeBtnText}>✕</Text>
              </Pressable>
            </View>

            {modalCtx?.secondary ? (
              <View style={styles.modalSwitchRow}>
                <Pressable
                  style={[
                    styles.modalSwitchPill,
                    modalTab === 'primary' && styles.modalSwitchPillActive,
                  ]}
                  onPress={() => setModalTab('primary')}
                >
                  <Text
                    style={[
                      styles.modalSwitchText,
                      modalTab === 'primary' && styles.modalSwitchTextActive,
                    ]}
                  >
                    {copy.mainDish}
                  </Text>
                </Pressable>
                <Pressable
                  style={[
                    styles.modalSwitchPill,
                    modalTab === 'secondary' && styles.modalSwitchPillActive,
                  ]}
                  onPress={() => setModalTab('secondary')}
                >
                  <Text
                    style={[
                      styles.modalSwitchText,
                      modalTab === 'secondary' && styles.modalSwitchTextActive,
                    ]}
                  >
                    {copy.pairedSide}
                  </Text>
                </Pressable>
              </View>
            ) : null}

            {activeModalRecipe ? (
              <ScrollView contentContainerStyle={styles.modalScroll}>
                <View style={styles.modalHeroWrap}>
                  <Image
                    source={{ uri: getRecipeImageUri(activeModalRecipe) }}
                    style={styles.modalHeroImage}
                    resizeMode="cover"
                  />
                </View>

                <View style={styles.modalFeedbackRow}>
                  <Pressable
                    onPress={() => void toggleFavorite(activeModalRecipe)}
                    style={[
                      styles.modalFeedbackBtn,
                      feedbackMap[getDishSlug(activeModalRecipe)]?.isFavorite && styles.modalFeedbackBtnActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.modalFeedbackText,
                        feedbackMap[getDishSlug(activeModalRecipe)]?.isFavorite && styles.modalFeedbackTextActive,
                      ]}
                    >
                      {feedbackMap[getDishSlug(activeModalRecipe)]?.isFavorite ? '♥ Liked' : '♡ Like Dish'}
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => void markDishCooked(activeModalRecipe)}
                    style={styles.modalFeedbackBtn}
                  >
                    <Text style={styles.modalFeedbackText}>
                      🍳 Cooked ({feedbackMap[getDishSlug(activeModalRecipe)]?.cookedCount ?? 0})
                    </Text>
                  </Pressable>
                </View>

                {/* Time & Meta Pills */}
                <View style={styles.metaBadgesRow}>
                  <View style={styles.metaBadge}>
                    <Text style={styles.metaBadgeText}>
                      ⏱ {copy.prepLabel}: {activeModalRecipe.prepTime || '15 min'}
                    </Text>
                  </View>
                  <View style={styles.metaBadge}>
                    <Text style={styles.metaBadgeText}>
                      🔥 {copy.cookLabel}: {activeModalRecipe.cookTime || '25 min'}
                    </Text>
                  </View>
                  {activeModalRecipe.difficulty ? (
                    <View style={styles.metaBadge}>
                      <Text style={styles.metaBadgeText}>
                        {activeModalRecipe.difficulty}
                      </Text>
                    </View>
                  ) : null}
                  {activeModalRecipe.totalCalories ? (
                    <View style={styles.metaBadge}>
                      <Text style={styles.metaBadgeText}>
                        ⚡ {activeModalRecipe.totalCalories} kcal
                      </Text>
                    </View>
                  ) : null}
                </View>

                {activeModalRecipe.bhurkoNote ? (
                  <View style={styles.noteBox}>
                    <Text style={styles.noteText}>
                      ✨ {activeModalRecipe.bhurkoNote}
                    </Text>
                  </View>
                ) : null}

                {modalCtx?.pairingNote ? (
                  <View style={styles.noteBox}>
                    <Text style={styles.noteText}>{modalCtx.pairingNote}</Text>
                  </View>
                ) : null}

                {/* Prepped Ingredients & Quantities (Prep Plate Grid) */}
                <View style={styles.prepPlateCard}>
                  <View style={styles.prepPlateHeader}>
                    <Text style={styles.sectionTitle}>
                      🍽️ {copy.preppedIngredients}
                    </Text>
                    <View style={styles.legendRow}>
                      <View style={[styles.legendChip, styles.fridgeChip]}>
                        <Text style={styles.fridgeChipText}>🫙 {copy.fridge}</Text>
                      </View>
                      <View style={[styles.legendChip, styles.pantryChip]}>
                        <Text style={styles.pantryChipText}>🌾 {copy.pantry}</Text>
                      </View>
                    </View>
                  </View>

                  {(activeModalRecipe.fridgeIngredientsUsed?.length ||
                    activeModalRecipe.pantryAdditives?.length ||
                    getIngredientsList(activeModalRecipe).length) > 0 ? (
                    <View style={styles.prepGrid}>
                      {(activeModalRecipe.fridgeIngredientsUsed ?? []).map((ing, i) => {
                        const imgUri = getIngredientImageUri(ing);
                        return (
                          <View key={`f-${i}-${ing}`} style={[styles.prepItemCard, styles.prepItemFridge]}>
                            <View style={styles.prepBowl}>
                              {imgUri ? (
                                <Image source={{ uri: imgUri }} style={styles.prepBowlImg} resizeMode="cover" />
                              ) : (
                                <Text style={styles.prepBowlEmoji}>🥬</Text>
                              )}
                            </View>
                            <Text style={styles.prepItemName} numberOfLines={2}>
                              {ing}
                            </Text>
                            <Text style={styles.fridgeChipText}>🫙 Fridge</Text>
                          </View>
                        );
                      })}
                      {(activeModalRecipe.pantryAdditives ?? []).map((ing, i) => {
                        const imgUri = getIngredientImageUri(ing);
                        return (
                          <View key={`p-${i}-${ing}`} style={[styles.prepItemCard, styles.prepItemPantry]}>
                            <View style={styles.prepBowl}>
                              {imgUri ? (
                                <Image source={{ uri: imgUri }} style={styles.prepBowlImg} resizeMode="cover" />
                              ) : (
                                <Text style={styles.prepBowlEmoji}>🧂</Text>
                              )}
                            </View>
                            <Text style={styles.prepItemName} numberOfLines={2}>
                              {ing}
                            </Text>
                            <Text style={styles.pantryChipText}>🌾 Pantry</Text>
                          </View>
                        );
                      })}
                      {!activeModalRecipe.fridgeIngredientsUsed?.length &&
                      !activeModalRecipe.pantryAdditives?.length
                        ? getIngredientsList(activeModalRecipe).map((ing, i) => {
                            const imgUri = getIngredientImageUri(ing);
                            return (
                              <View key={`g-${i}-${ing}`} style={[styles.prepItemCard, styles.prepItemFridge]}>
                                <View style={styles.prepBowl}>
                                  {imgUri ? (
                                    <Image source={{ uri: imgUri }} style={styles.prepBowlImg} resizeMode="cover" />
                                  ) : (
                                    <Text style={styles.prepBowlEmoji}>🥣</Text>
                                  )}
                                </View>
                                <Text style={styles.prepItemName} numberOfLines={2}>
                                  {ing}
                                </Text>
                                <Text style={styles.fridgeChipText}>🥣 Ready</Text>
                              </View>
                            );
                          })
                        : null}
                    </View>
                  ) : (
                    <Text style={styles.mutedText}>
                      Standard pantry spices and fresh produce.
                    </Text>
                  )}
                </View>

                {/* Traditional Cooking Process */}
                <Text style={styles.sectionTitle}>👩‍🍳 {copy.cookingProcess}</Text>
                {(() => {
                  const steps = getStepsList(activeModalRecipe);
                  if (steps.length === 0) {
                    return (
                      <Text style={styles.mutedText}>
                        Prepare and temper with traditional Sourashtra spices.
                      </Text>
                    );
                  }
                  const opsSummary = getUniqueStepOperations(steps);
                  return (
                    <>
                      <View style={styles.opsSummaryRow}>
                        {opsSummary.map((op) => (
                          <View key={op.label} style={styles.opsPill}>
                            <Text style={styles.opsPillText}>
                              {op.icon} {op.label}
                            </Text>
                          </View>
                        ))}
                      </View>
                      {steps.map((step, i) => {
                        const op = getStepOperation(step);
                        return (
                          <View key={`${i}-${step.slice(0, 12)}`} style={styles.stepCard}>
                            <View style={styles.stepBadge}>
                              <Text style={styles.stepBadgeText}>{i + 1}</Text>
                            </View>
                            <StepOperationIcon icon={op.icon} label={op.label} size={18} />
                            <Text style={styles.stepText}>{step}</Text>
                          </View>
                        );
                      })}
                    </>
                  );
                })()}

                {/* Weight & Nutrition Breakdown Table */}
                {Array.isArray(activeModalRecipe.ingredientsBreakdown) &&
                activeModalRecipe.ingredientsBreakdown.length > 0 ? (
                  <View style={styles.nutritionCard}>
                    <Text style={styles.sectionTitle}>
                      ⚖️ {copy.nutritionBreakdown} (Approx.{' '}
                      {activeModalRecipe.totalCalories ||
                        activeModalRecipe.ingredientsBreakdown.reduce(
                          (s, it) => s + (Number(it?.calories) || 50),
                          0
                        )}{' '}
                      kcal)
                    </Text>
                    <View style={styles.nutritionTableHeader}>
                      <Text style={[styles.nutritionTh, styles.nutritionColName]}>{copy.colIngredient}</Text>
                      <Text style={[styles.nutritionTh, styles.nutritionColNum]}>{copy.colWeight}</Text>
                      <Text style={[styles.nutritionTh, styles.nutritionColNum]}>{copy.colCalories}</Text>
                    </View>
                    {activeModalRecipe.ingredientsBreakdown.map((item, i) => (
                      <View key={`nut-${i}`} style={styles.nutritionRow}>
                        <Text style={[styles.nutritionTd, styles.nutritionColName]} numberOfLines={1}>
                          {item?.name || item?.ingredient || 'Ingredient'}
                        </Text>
                        <Text style={[styles.nutritionTd, styles.nutritionColNum]}>
                          {Number(item?.weightGrams) || 100} g
                        </Text>
                        <Text style={[styles.nutritionTd, styles.nutritionColNum]}>
                          {Number(item?.calories) || 50} kcal
                        </Text>
                      </View>
                    ))}
                    <View style={styles.nutritionTotalRow}>
                      <Text style={[styles.nutritionTotalText, styles.nutritionColName]}>Total</Text>
                      <Text style={[styles.nutritionTotalText, styles.nutritionColNum]}>
                        {activeModalRecipe.ingredientsBreakdown.reduce(
                          (s, it) => s + (Number(it?.weightGrams) || 100),
                          0
                        )}{' '}
                        g
                      </Text>
                      <Text style={[styles.nutritionTotalText, styles.nutritionColNum]}>
                        {activeModalRecipe.totalCalories ||
                          activeModalRecipe.ingredientsBreakdown.reduce(
                            (s, it) => s + (Number(it?.calories) || 50),
                            0
                          )}{' '}
                        kcal
                      </Text>
                    </View>
                  </View>
                ) : null}
              </ScrollView>
            ) : null}
          </SafeAreaView>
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
  flex: {
    flex: 1,
  },
  header: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 10,
    backgroundColor: Theme.bgMain,
    borderBottomWidth: 1,
    borderBottomColor: Theme.border,
  },
  segmentedBar: {
    flexDirection: 'row',
    backgroundColor: Theme.bgInput,
    borderRadius: 10,
    padding: 3,
    borderWidth: 1,
    borderColor: Theme.border,
  },
  segmentBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: 8,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentBtnActive: {
    backgroundColor: Theme.teal,
  },
  segmentText: {
    fontSize: 15,
    fontWeight: '600',
    color: Theme.textMain,
    textAlign: 'center',
  },
  segmentTextActive: {
    color: '#FFFFFF',
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 32,
  },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12,
  },
  dietRow: {
    flexDirection: 'row',
    gap: 6,
    flexShrink: 1,
  },
  dietPill: {
    flexDirection: 'row',
    gap: 5,
    minHeight: 44,
    paddingHorizontal: 10,
    borderRadius: 8,
    backgroundColor: Theme.bgCard,
    borderWidth: 1,
    borderColor: Theme.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dietPillActive: {
    backgroundColor: Theme.tealLight,
    borderColor: Theme.teal,
  },
  dietPillText: {
    fontSize: 13,
    fontWeight: '600',
    color: Theme.textMuted,
  },
  dietPillTextActive: {
    color: Theme.teal,
  },
  shuffleBtn: {
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: 8,
    backgroundColor: Theme.bgStrip,
    borderWidth: 1,
    borderColor: Theme.border,
    alignItems: 'center',
    justifyContent: 'center',
    ...HoverShadow,
  },
  shuffleBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: Theme.textMain,
  },
  toBuySyncBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Theme.tealLight,
    borderWidth: 1,
    borderColor: Theme.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    marginBottom: 12,
  },
  toBuySyncText: {
    flex: 1,
    fontSize: 12.5,
    lineHeight: 17,
    color: Theme.textMain,
  },
  toBuySyncBold: {
    fontWeight: '700',
    color: Theme.teal,
  },
  dayPillsRow: {
    gap: 8,
    paddingBottom: 14,
  },
  dayPill: {
    minHeight: 44,
    minWidth: 54,
    paddingHorizontal: 14,
    borderRadius: 22,
    backgroundColor: Theme.bgCard,
    borderWidth: 1,
    borderColor: Theme.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayPillActive: {
    backgroundColor: Theme.teal,
    borderColor: Theme.teal,
  },
  dayPillText: {
    fontSize: 14,
    fontWeight: '600',
    color: Theme.textMain,
  },
  dayPillTextActive: {
    color: '#FFFFFF',
  },
  slotsList: {
    gap: 12,
  },
  slotCard: {
    minHeight: 76,
    backgroundColor: Theme.bgCard,
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: Theme.border,
    ...SoftShadow,
  },
  cardPressed: {
    opacity: 0.8,
  },
  searchRowWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  searchWrapFlex: {
    flex: 1,
    marginBottom: 0,
  },
  favFilterBtn: {
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: Theme.bgCard,
    borderWidth: 1,
    borderColor: Theme.border,
    alignItems: 'center',
    justifyContent: 'center',
    ...SoftShadow,
  },
  favFilterBtnActive: {
    backgroundColor: Theme.teal,
    borderColor: Theme.teal,
    ...HoverShadow,
  },
  favFilterText: {
    fontSize: 13,
    fontFamily: Fonts.bold,
    color: Theme.teal,
  },
  favFilterTextActive: {
    color: '#FFFFFF',
  },
  recipeActionsRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  heartBtn: {
    minWidth: 32,
    minHeight: 32,
    borderRadius: 16,
    backgroundColor: Theme.tealLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heartText: {
    fontSize: 16,
    color: Theme.teal,
  },
  modalFeedbackRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 10,
  },
  modalFeedbackBtn: {
    flex: 1,
    minHeight: 42,
    borderRadius: 10,
    backgroundColor: Theme.bgCard,
    borderWidth: 1,
    borderColor: Theme.border,
    alignItems: 'center',
    justifyContent: 'center',
    ...SoftShadow,
  },
  modalFeedbackBtnActive: {
    backgroundColor: Theme.teal,
    borderColor: Theme.teal,
    ...HoverShadow,
  },
  modalFeedbackText: {
    fontSize: 14,
    fontFamily: Fonts.bold,
    color: Theme.teal,
  },
  modalFeedbackTextActive: {
    color: '#FFFFFF',
  },
  slotHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  slotLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  slotLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: Theme.teal,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  viewLink: {
    fontSize: 13,
    fontWeight: '600',
    color: Theme.teal,
  },
  mainDishText: {
    flex: 1,
    fontSize: 15,
    fontFamily: Fonts.bold,
    color: Theme.textMain,
  },
  sideDishText: {
    flex: 1,
    fontSize: 14,
    fontFamily: Fonts.regular,
    color: Theme.textMuted,
  },
  searchWrap: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 8,
    backgroundColor: Theme.bgMain,
  },
  searchInput: {
    minHeight: 46,
    fontSize: 16,
    backgroundColor: Theme.bgInput,
    color: Theme.textMain,
    borderRadius: 10,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: Theme.border,
  },
  listContent: {
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 28,
    gap: 10,
  },
  recipeCard: {
    minHeight: 60,
    backgroundColor: Theme.bgCard,
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: Theme.border,
    justifyContent: 'center',
    ...SoftShadow,
  },
  recipeRowTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
  },
  recipeTitle: {
    flex: 1,
    fontSize: 16,
    fontFamily: Fonts.bold,
    color: Theme.textMain,
  },
  dietTag: {
    fontSize: 15,
  },
  recipeMetaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 6,
  },
  recipeMeta: {
    fontSize: 12,
    color: Theme.textMuted,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 12,
  },
  mutedText: {
    fontSize: 14,
    color: Theme.textMuted,
    textAlign: 'center',
  },
  errorText: {
    fontSize: 14,
    color: Theme.danger,
    textAlign: 'center',
  },
  primaryBtn: {
    minHeight: 44,
    paddingHorizontal: 20,
    borderRadius: 8,
    backgroundColor: Theme.teal,
    alignItems: 'center',
    justifyContent: 'center',
    ...HoverShadow,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
  },
  modalSafe: {
    flex: 1,
    backgroundColor: Theme.bgMain,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: Theme.border,
    gap: 12,
  },
  modalHeaderLeft: {
    flex: 1,
  },
  modalEyebrow: {
    fontSize: 12,
    fontWeight: '700',
    color: Theme.teal,
    textTransform: 'uppercase',
    marginBottom: 2,
  },
  modalTitle: {
    fontSize: 23,
    fontFamily: Fonts.headingBold,
    letterSpacing: 0.2,
    color: Theme.textMain,
  },
  closeBtn: {
    minWidth: 44,
    minHeight: 44,
    borderRadius: 22,
    backgroundColor: Theme.bgInput,
    alignItems: 'center',
    justifyContent: 'center',
    ...SoftShadow,
  },
  closeBtnText: {
    fontSize: 18,
    fontWeight: '700',
    color: Theme.textMain,
  },
  modalSwitchRow: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 16,
    paddingTop: 10,
  },
  modalSwitchPill: {
    flex: 1,
    minHeight: 44,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Theme.border,
    backgroundColor: Theme.bgCard,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalSwitchPillActive: {
    backgroundColor: Theme.teal,
    borderColor: Theme.teal,
  },
  modalSwitchText: {
    fontSize: 14,
    fontWeight: '600',
    color: Theme.textMain,
  },
  modalSwitchTextActive: {
    color: '#FFFFFF',
  },
  modalScroll: {
    padding: 16,
    paddingBottom: 36,
  },
  metaBadgesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12,
  },
  metaBadge: {
    backgroundColor: Theme.bgStrip,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Theme.border,
  },
  metaBadgeText: {
    fontSize: 12,
    fontWeight: '600',
    color: Theme.warning,
  },
  noteBox: {
    backgroundColor: Theme.tealLight,
    padding: 12,
    borderRadius: 10,
    marginBottom: 12,
  },
  noteText: {
    fontSize: 13,
    color: Theme.teal,
    lineHeight: 19,
  },
  slotDishBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: Theme.bgMain,
    borderRadius: 10,
    padding: 8,
    marginTop: 6,
    borderWidth: 1,
    borderColor: Theme.border,
  },
  slotPairedBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: Theme.bgStrip,
    borderRadius: 10,
    padding: 8,
    marginTop: 6,
    borderWidth: 1,
    borderColor: Theme.border,
  },
  sideDishPrefix: {
    fontWeight: '700',
    color: Theme.teal,
  },
  viewPill: {
    fontSize: 12,
    fontWeight: '700',
    color: Theme.teal,
    backgroundColor: Theme.tealLight,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  pairingNoteText: {
    fontSize: 12,
    color: Theme.textMuted,
    marginTop: 8,
    lineHeight: 17,
  },
  slotThumbWrap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    padding: 2,
    backgroundColor: Theme.bgCard,
    borderWidth: 1,
    borderColor: Theme.border,
    ...SoftShadow,
  },
  slotThumb: {
    width: '100%',
    height: '100%',
    borderRadius: 26,
    backgroundColor: Theme.bgCard,
  },
  recipeThumbWrap: {
    width: '100%',
    height: 158,
    borderRadius: 18,
    padding: 4,
    marginBottom: 10,
    backgroundColor: Theme.bgCard,
    borderWidth: 1,
    borderColor: Theme.border,
    ...SoftShadow,
  },
  recipeThumb: {
    width: '100%',
    height: '100%',
    borderRadius: 14,
    backgroundColor: Theme.bgCard,
  },
  modalHeroWrap: {
    width: '100%',
    height: 176,
    borderRadius: 20,
    padding: 4,
    marginBottom: 10,
    backgroundColor: Theme.bgCard,
    borderWidth: 1,
    borderColor: Theme.border,
    ...HoverShadow,
  },
  modalHeroImage: {
    width: '100%',
    height: '100%',
    borderRadius: 16,
    backgroundColor: Theme.bgCard,
  },
  sectionTitle: {
    fontSize: 16,
    fontFamily: Fonts.bold,
    color: Theme.textMain,
    marginTop: 8,
    marginBottom: 8,
  },
  listItem: {
    fontSize: 14,
    color: Theme.textMain,
    lineHeight: 22,
    marginBottom: 4,
  },
  stepRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 8,
  },
  stepNum: {
    fontSize: 14,
    fontWeight: '700',
    color: Theme.teal,
    minWidth: 20,
  },
  stepCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: Theme.bgCard,
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: Theme.border,
  },
  stepBadge: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: Theme.teal,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  stepBadgeText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  prepPlateCard: {
    backgroundColor: Theme.bgCard,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: Theme.border,
    marginBottom: 14,
  },
  prepPlateHeader: {
    marginBottom: 10,
  },
  legendRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 4,
  },
  legendChip: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  fridgeChip: {
    backgroundColor: Theme.tealLight,
  },
  fridgeChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: Theme.teal,
  },
  pantryChip: {
    backgroundColor: Theme.bgStrip,
  },
  pantryChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: Theme.warning,
  },
  prepGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  prepItemCard: {
    width: '31.5%',
    borderRadius: 10,
    paddingVertical: 6,
    paddingHorizontal: 4,
    alignItems: 'center',
    gap: 4,
  },
  prepBowl: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: Theme.border,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  prepBowlImg: {
    width: 38,
    height: 38,
  },
  prepBowlEmoji: {
    fontSize: 18,
  },
  prepItemFridge: {
    backgroundColor: Theme.bgMain,
  },
  prepItemPantry: {
    backgroundColor: Theme.bgStrip,
  },
  prepItemName: {
    fontSize: 11,
    fontWeight: '600',
    color: Theme.textMain,
    textAlign: 'center',
    lineHeight: 14,
  },
  nutritionCard: {
    backgroundColor: Theme.bgCard,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: Theme.border,
    marginBottom: 14,
  },
  nutritionTableHeader: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: Theme.border,
    paddingBottom: 6,
    marginBottom: 4,
  },
  nutritionTh: {
    fontSize: 12,
    fontWeight: '700',
    color: Theme.textMuted,
  },
  nutritionRow: {
    flexDirection: 'row',
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: Theme.bgStrip,
  },
  nutritionTd: {
    fontSize: 13,
    color: Theme.textMain,
  },
  nutritionColName: {
    flex: 2,
    paddingRight: 8,
  },
  nutritionColNum: {
    flex: 1,
    textAlign: 'right',
  },
  nutritionTotalRow: {
    flexDirection: 'row',
    paddingTop: 8,
    marginTop: 4,
    borderTopWidth: 1.5,
    borderTopColor: Theme.border,
  },
  nutritionTotalText: {
    fontSize: 13,
    fontWeight: '700',
    color: Theme.teal,
  },
  opsSummaryRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 10,
  },
  opsPill: {
    backgroundColor: Theme.bgStrip,
    borderWidth: 1,
    borderColor: Theme.border,
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  opsPillText: {
    fontSize: 11,
    fontWeight: '600',
    color: Theme.textMain,
  },
  stepOpIcon: {
    fontSize: 16,
    marginTop: 2,
  },
  stepText: {
    flex: 1,
    fontSize: 14,
    fontFamily: Fonts.regular,
    color: Theme.textMain,
    lineHeight: 21,
  },
});
