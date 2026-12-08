import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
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
import { Theme } from '@/constants/Theme';
import { getRecipeImageUri } from '@/lib/recipeImages';
import {
  fetchRecipes,
  getLanguage,
  MealSlot,
  Recipe,
  WeeklyPlanDay,
} from '@/lib/api';

type TopTab = 'plan' | 'recipes';
type DietMode = 'veg' | 'nonveg' | 'both';
type SlotKey = 'breakfast' | 'lunch' | 'eveningSnack' | 'dinner';

type ApiRecipe = Recipe & {
  fridgeIngredientsUsed?: string[];
  pantryAdditives?: string[];
  bhurkoNote?: string;
};

interface ModalContext {
  slotLabel?: string;
  pairingNote?: string;
  primary: ApiRecipe;
  secondary?: ApiRecipe;
}

const DAY_PILLS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

const MEAL_SLOTS: { key: SlotKey; label: string; icon: string }[] = [
  { key: 'breakfast', label: 'Breakfast', icon: '🌅' },
  { key: 'lunch', label: 'Lunch', icon: '🍛' },
  { key: 'eveningSnack', label: 'Evening Snacks', icon: '☕' },
  { key: 'dinner', label: 'Dinner', icon: '🌙' },
];

const NON_VEG_RE =
  /\b(mutton|chicken|fish|prawn|egg|anda|chaino|koli|meen|koddi|karuvadu|non-veg)\b/i;

function isNonVeg(recipe?: Recipe): boolean {
  if (!recipe) return false;
  if (recipe.isVeg === false) return true;
  if (recipe.diet?.toLowerCase().includes('non')) return true;
  return NON_VEG_RE.test(`${recipe.title} ${recipe.category ?? ''}`);
}

function seededShuffle<T>(items: T[], seed: number): T[] {
  const arr = [...items];
  let s = ((seed + 1) * 2654435761) >>> 0;
  for (let i = arr.length - 1; i > 0; i--) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const j = s % (i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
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

function buildWeeklyPlan(
  catalog: ApiRecipe[],
  diet: DietMode,
  seed: number
): WeeklyPlanDay[] {
  if (catalog.length === 0) return [];

  const vegPool = catalog.filter((r) => !isNonVeg(r));
  const nonVegPool = catalog.filter((r) => isNonVeg(r));
  const basePool =
    diet === 'veg'
      ? vegPool.length > 0
        ? vegPool
        : catalog
      : diet === 'nonveg'
        ? nonVegPool.length > 0
          ? nonVegPool
          : catalog
        : catalog;

  const sideCandidates = (diet === 'veg' ? vegPool : catalog).filter((r) =>
    /budith|losto|polte|chutney|pilchar|charu|rasam|sambar|ounty/i.test(
      `${r.title} ${r.category ?? ''}`
    )
  );
  const sides = seededShuffle(
    sideCandidates.length > 0 ? sideCandidates : vegPool.length > 0 ? vegPool : catalog,
    seed + 31
  );

  const bfCandidates = basePool.filter((r) =>
    /phalar|idli|diido|dosa|pongal|bhairi|appam|kanji|paes|tiffin|sevai|upma/i.test(
      `${r.title} ${r.category ?? ''}`
    )
  );
  const snackCandidates = (diet === 'veg' ? vegPool : catalog).filter((r) =>
    /bhairi|vadai|appam|bonda|bajji|sundal|fritter|tiffin|chutney/i.test(
      `${r.title} ${r.category ?? ''}`
    )
  );

  const bfPool = seededShuffle(bfCandidates.length > 0 ? bfCandidates : basePool, seed + 3);
  const lnPool = seededShuffle(basePool, seed + 7);
  const snPool = seededShuffle(snackCandidates.length > 0 ? snackCandidates : basePool, seed + 13);
  const dnPool = seededShuffle(basePool, seed + 19);

  const makeSlot = (
    primary: ApiRecipe,
    idx: number,
    slotKey: SlotKey
  ): MealSlot => {
    const candidateSide = sides[idx % sides.length];
    const secondary =
      candidateSide?.title !== primary.title
        ? candidateSide
        : sides[(idx + 1) % sides.length];
    return {
      comboId: `${slotKey}-${primary.id ?? idx}-${seed}`,
      mainDishTitle: primary.title,
      pairedWithTitle: secondary?.title,
      pairingTraditionNote: primary.bhurkoNote,
      primaryRecipe: primary,
      secondaryRecipe: secondary,
    };
  };

  return DAY_PILLS.map((dayName, idx) => ({
    dayName,
    breakfast: makeSlot(bfPool[idx % bfPool.length], idx, 'breakfast'),
    lunch: makeSlot(lnPool[idx % lnPool.length], idx + 1, 'lunch'),
    eveningSnack: makeSlot(snPool[idx % snPool.length], idx + 2, 'eveningSnack'),
    dinner: makeSlot(dnPool[(idx + 3) % dnPool.length], idx + 3, 'dinner'),
  }));
}

export default function RecipesScreen() {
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
  const [modalCtx, setModalCtx] = useState<ModalContext | null>(null);
  const [modalTab, setModalTab] = useState<'primary' | 'secondary'>('primary');

  const loadData = useCallback(async (nextSeed: number, isRefresh = false) => {
    try {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);
      const lang = await getLanguage();
      const data = await fetchRecipes(lang, nextSeed);
      setRecipes((data.recipes ?? []) as ApiRecipe[]);
      setApiWeeklyPlan(data.weeklyPlan);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load recipes.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadData(seed);
  }, [loadData, seed]);

  const weeklyPlan = useMemo(() => {
    if (apiWeeklyPlan && apiWeeklyPlan.length === 7 && dietMode === 'both') {
      return apiWeeklyPlan;
    }
    return buildWeeklyPlan(recipes, dietMode, seed);
  }, [apiWeeklyPlan, recipes, dietMode, seed]);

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
    if (!q) return recipes;
    return recipes.filter(
      (r) =>
        r.title.toLowerCase().includes(q) ||
        (r.category?.toLowerCase().includes(q) ?? false)
    );
  }, [recipes, searchQuery]);

  const openSlotModal = (slotLabel: string, slot?: MealSlot) => {
    if (!slot?.primaryRecipe) return;
    setModalTab('primary');
    setModalCtx({
      slotLabel,
      pairingNote: slot.pairingTraditionNote,
      primary: slot.primaryRecipe as ApiRecipe,
      secondary: slot.secondaryRecipe as ApiRecipe | undefined,
    });
  };

  const openRecipeModal = (recipe: ApiRecipe) => {
    setModalTab('primary');
    setModalCtx({ primary: recipe });
  };

  const activeModalRecipe =
    modalTab === 'secondary' && modalCtx?.secondary
      ? modalCtx.secondary
      : modalCtx?.primary;

  return (
    <SafeAreaView style={styles.safeArea}>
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
                📅 7-Day Plan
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
                🍳 Recipes
              </Text>
            </Pressable>
          </View>
        </View>

        {loading && recipes.length === 0 ? (
          <View style={styles.centered}>
            <ActivityIndicator size="large" color={Theme.teal} />
            <Text style={styles.mutedText}>Loading Sourashtra recipes…</Text>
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
                tintColor={Theme.teal}
              />
            }
          >
            {/* 3-Way Diet Filter + Shuffle */}
            <View style={styles.controlsRow}>
              <View style={styles.dietRow}>
                {(
                  [
                    { key: 'veg', label: '🥬 Veg' },
                    { key: 'nonveg', label: '🍗 Non-Veg' },
                    { key: 'both', label: '🍽️ Both' },
                  ] as const
                ).map((item) => {
                  const selected = dietMode === item.key;
                  return (
                    <Pressable
                      key={item.key}
                      style={[styles.dietPill, selected && styles.dietPillActive]}
                      onPress={() => setDietMode(item.key)}
                    >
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
                <Text style={styles.shuffleBtnText}>🔀 Shuffle</Text>
              </Pressable>
            </View>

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
                  const mainTitle =
                    slot?.mainDishTitle || slot?.primaryRecipe?.title || 'Chef Selection';
                  const sideTitle =
                    slot?.pairedWithTitle || slot?.secondaryRecipe?.title;
                  const canOpen = Boolean(slot?.primaryRecipe);

                  return (
                    <Pressable
                      key={key}
                      style={({ pressed }) => [
                        styles.slotCard,
                        pressed && canOpen && styles.cardPressed,
                      ]}
                      disabled={!canOpen}
                      onPress={() => openSlotModal(label, slot)}
                    >
                      <View style={styles.slotHeader}>
                        <Text style={styles.slotLabel}>
                          {icon} {label}
                        </Text>
                        {canOpen ? (
                          <Text style={styles.viewLink}>View ›</Text>
                        ) : null}
                      </View>
                      <View style={styles.slotBodyRow}>
                        <Image
                          source={{ uri: getRecipeImageUri(slot?.primaryRecipe || { title: mainTitle }) }}
                          style={styles.slotThumb}
                          resizeMode="cover"
                        />
                        <View style={styles.slotTextCol}>
                          <Text style={styles.mainDishText}>{mainTitle}</Text>
                          {sideTitle ? (
                            <Text style={styles.sideDishText}>
                              Paired with: {sideTitle}
                            </Text>
                          ) : null}
                        </View>
                      </View>
                    </Pressable>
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
            <View style={styles.searchWrap}>
              <TextInput
                style={styles.searchInput}
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder="Search recipes by dish or category…"
                placeholderTextColor={Theme.textMuted}
                returnKeyType="search"
                clearButtonMode="while-editing"
              />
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
                  tintColor={Theme.teal}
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
                  <Image
                    source={{ uri: getRecipeImageUri(item) }}
                    style={styles.recipeThumb}
                    resizeMode="cover"
                  />
                  <View style={styles.recipeRowTop}>
                    <Text style={styles.recipeTitle} numberOfLines={2}>
                      {item.title}
                    </Text>
                    <Text style={styles.dietTag}>
                      {isNonVeg(item) ? '🍗' : '🥬'}
                    </Text>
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
                  {activeModalRecipe?.title ?? ''}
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
                    Main Dish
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
                    Paired Side
                  </Text>
                </Pressable>
              </View>
            ) : null}

            {activeModalRecipe ? (
              <ScrollView contentContainerStyle={styles.modalScroll}>
                <Image
                  source={{ uri: getRecipeImageUri(activeModalRecipe) }}
                  style={styles.modalHeroImage}
                  resizeMode="cover"
                />

                {/* Time & Meta Pills */}
                <View style={styles.metaBadgesRow}>
                  <View style={styles.metaBadge}>
                    <Text style={styles.metaBadgeText}>
                      ⏱ Prep: {activeModalRecipe.prepTime || '15 min'}
                    </Text>
                  </View>
                  <View style={styles.metaBadge}>
                    <Text style={styles.metaBadgeText}>
                      🔥 Cook: {activeModalRecipe.cookTime || '25 min'}
                    </Text>
                  </View>
                  {activeModalRecipe.difficulty ? (
                    <View style={styles.metaBadge}>
                      <Text style={styles.metaBadgeText}>
                        {activeModalRecipe.difficulty}
                      </Text>
                    </View>
                  ) : null}
                </View>

                {modalCtx?.pairingNote ? (
                  <View style={styles.noteBox}>
                    <Text style={styles.noteText}>{modalCtx.pairingNote}</Text>
                  </View>
                ) : null}

                {/* Ingredients */}
                <Text style={styles.sectionTitle}>Ingredients</Text>
                {getIngredientsList(activeModalRecipe).length > 0 ? (
                  getIngredientsList(activeModalRecipe).map((ing, i) => (
                    <Text key={`${ing}-${i}`} style={styles.listItem}>
                      • {ing}
                    </Text>
                  ))
                ) : (
                  <Text style={styles.mutedText}>
                    Standard pantry spices and fresh produce.
                  </Text>
                )}

                {/* Steps */}
                <Text style={styles.sectionTitle}>Preparation Steps</Text>
                {getStepsList(activeModalRecipe).length > 0 ? (
                  getStepsList(activeModalRecipe).map((step, i) => (
                    <View key={`${i}-${step.slice(0, 12)}`} style={styles.stepRow}>
                      <Text style={styles.stepNum}>{i + 1}.</Text>
                      <Text style={styles.stepText}>{step}</Text>
                    </View>
                  ))
                ) : (
                  <Text style={styles.mutedText}>
                    Prepare and temper with traditional Sourashtra spices.
                  </Text>
                )}
              </ScrollView>
            ) : null}
          </SafeAreaView>
        </Modal>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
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
  },
  shuffleBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: Theme.textMain,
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
  },
  cardPressed: {
    opacity: 0.8,
  },
  slotHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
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
    fontSize: 16,
    fontWeight: '700',
    color: Theme.textMain,
    marginBottom: 4,
  },
  sideDishText: {
    fontSize: 14,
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
  },
  recipeRowTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
  },
  recipeTitle: {
    flex: 1,
    fontSize: 15,
    fontWeight: '600',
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
    fontSize: 18,
    fontWeight: '700',
    color: Theme.textMain,
  },
  closeBtn: {
    minWidth: 44,
    minHeight: 44,
    borderRadius: 22,
    backgroundColor: Theme.bgInput,
    alignItems: 'center',
    justifyContent: 'center',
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
  slotBodyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 4,
  },
  slotThumb: {
    width: 64,
    height: 64,
    borderRadius: 10,
    backgroundColor: Theme.bgStrip,
  },
  slotTextCol: {
    flex: 1,
  },
  recipeThumb: {
    width: '100%',
    height: 150,
    borderRadius: 10,
    marginBottom: 10,
    backgroundColor: Theme.bgStrip,
  },
  modalHeroImage: {
    width: '100%',
    height: 210,
    borderRadius: 14,
    marginBottom: 14,
    backgroundColor: Theme.bgStrip,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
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
  stepText: {
    flex: 1,
    fontSize: 14,
    color: Theme.textMain,
    lineHeight: 21,
  },
});
