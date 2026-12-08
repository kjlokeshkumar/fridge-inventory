import Constants from 'expo-constants';
import AsyncStorage from '@react-native-async-storage/async-storage';

export const API_BASE_URL: string =
  (Constants.expoConfig?.extra?.apiBaseUrl as string | undefined) ||
  process.env.EXPO_PUBLIC_API_URL ||
  'https://fridge-inventory-one.vercel.app';

export interface InventoryItem {
  id: number;
  name: string;
  quantity: number;
  category: string | null;
  expirationDate: string | null;
  imageUrl?: string | null;
}

export interface Recipe {
  id?: string;
  title: string;
  category?: string;
  difficulty?: string;
  ingredients?: string[];
  steps?: string[];
  instructions?: string;
  prepTime?: string;
  cookTime?: string;
  imageUrl?: string;
  isVeg?: boolean;
  diet?: string;
}

export interface MealSlot {
  comboId?: string;
  mainDishTitle?: string;
  pairedWithTitle?: string;
  pairingTraditionNote?: string;
  primaryRecipe?: Recipe;
  secondaryRecipe?: Recipe;
}

export interface WeeklyPlanDay {
  isoDate?: string;
  dayName: string;
  dateLabel?: string;
  breakfast?: MealSlot;
  lunch?: MealSlot;
  eveningSnack?: MealSlot;
  dinner?: MealSlot;
}

export interface AuthUser {
  id: number;
  username: string;
  email?: string | null;
  displayName?: string | null;
  role?: string;
  status?: string;
}

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    credentials: 'include',
    headers: {
      ...(init?.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...(init?.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const getLanguage = async (): Promise<'English' | 'Tamil'> => {
  const val = await AsyncStorage.getItem('appLanguage');
  return val === 'Tamil' ? 'Tamil' : 'English';
};

export const setLanguage = async (lang: 'English' | 'Tamil') => {
  await AsyncStorage.setItem('appLanguage', lang);
};

export const fetchSession = () =>
  apiFetch<{ success: boolean; user?: AuthUser }>('/api/auth');

export const requestGoogleNonce = () =>
  apiFetch<{ success: boolean; nonce: string; clientId?: string | null }>('/api/auth/google/nonce', {
    method: 'POST',
  });

export const loginWithGoogleToken = (idToken: string) =>
  apiFetch<{ success: boolean; user?: AuthUser }>('/api/auth', {
    method: 'POST',
    body: JSON.stringify({ idToken }),
  });

export const logoutAccount = () =>
  apiFetch<{ success: boolean }>('/api/auth', {
    method: 'DELETE',
  });

export const fetchInventory = (lang = 'English') =>
  apiFetch<{ items: InventoryItem[] }>(`/api/inventory?lang=${encodeURIComponent(lang)}`);

export const addInventoryItem = (payload: { name: string; category: string; quantity: number }) =>
  apiFetch<{ item: InventoryItem }>('/api/inventory', {
    method: 'POST',
    body: JSON.stringify(payload),
  });

export const updateInventoryItem = (payload: { id: number; quantity?: number; name?: string; category?: string }) =>
  apiFetch<{ item: InventoryItem }>('/api/inventory', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });

export const deleteInventoryItem = (id: number) =>
  apiFetch<{ success: boolean }>('/api/inventory', {
    method: 'DELETE',
    body: JSON.stringify({ id }),
  });

export const fetchShoppingAlerts = (lang = 'English') =>
  apiFetch<{ items: InventoryItem[] }>(`/api/shopping-list?lang=${encodeURIComponent(lang)}`);

export const fetchRecipes = (lang = 'English', seed = 0) =>
  apiFetch<{ recipes: Recipe[]; weeklyPlan?: WeeklyPlanDay[] }>(
    `/api/recipes?lang=${encodeURIComponent(lang)}&seed=${seed}`
  );

export const analyzeImageFile = async (uri: string, fileName: string, mimeType: string) => {
  const formData = new FormData();
  formData.append('images', { uri, name: fileName, type: mimeType } as unknown as Blob);
  return apiFetch<{ items?: Array<{ id?: number; name: string; category?: string; quantity?: number; alternatives?: string[]; needsReview?: boolean }> }>(
    '/api/analyze-image',
    { method: 'POST', body: formData }
  );
};
