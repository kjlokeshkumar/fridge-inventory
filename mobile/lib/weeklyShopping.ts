import AsyncStorage from '@react-native-async-storage/async-storage';
import type { WeeklyPlanDay } from './api';
import type { DietMode } from './weeklyShoppingCore';

export * from './weeklyShoppingCore';

export const WEEKLY_PLAN_STORAGE_KEY = 'kitchen_weekly_plan_v1';
export const WEEKLY_PLAN_PREFS_KEY = 'kitchen_weekly_plan_prefs_v1';

export async function saveWeeklyPlan(plan: WeeklyPlanDay[]): Promise<void> {
  try {
    await AsyncStorage.setItem(WEEKLY_PLAN_STORAGE_KEY, JSON.stringify(plan));
  } catch (err) {
    console.warn('Failed to save weekly plan:', err);
  }
}

export async function readWeeklyPlan(): Promise<WeeklyPlanDay[]> {
  try {
    const raw = await AsyncStorage.getItem(WEEKLY_PLAN_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (
      Array.isArray(parsed) &&
      parsed.every(
        (day) =>
          Boolean(day) &&
          typeof day === 'object' &&
          typeof (day as WeeklyPlanDay).dayName === 'string'
      )
    ) {
      return parsed as WeeklyPlanDay[];
    }
  } catch (err) {
    console.warn('Failed to read weekly plan:', err);
  }
  return [];
}

export async function saveWeeklyPlanPrefs(prefs: { dietMode: DietMode; seed: number }): Promise<void> {
  try {
    await AsyncStorage.setItem(WEEKLY_PLAN_PREFS_KEY, JSON.stringify(prefs));
  } catch (err) {
    console.warn('Failed to save weekly plan prefs:', err);
  }
}

export async function readWeeklyPlanPrefs(): Promise<{ dietMode: DietMode; seed: number } | null> {
  try {
    const raw = await AsyncStorage.getItem(WEEKLY_PLAN_PREFS_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      const obj = parsed as { dietMode?: unknown; seed?: unknown };
      const dietMode: DietMode =
        obj.dietMode === 'veg' || obj.dietMode === 'nonveg' || obj.dietMode === 'both'
          ? obj.dietMode
          : 'both';
      const seed = typeof obj.seed === 'number' && Number.isFinite(obj.seed) ? obj.seed : 0;
      return { dietMode, seed };
    }
  } catch {
    return null;
  }
  return null;
}
