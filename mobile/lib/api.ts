import Constants from 'expo-constants';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { notifyAppPrefsChanged } from './i18n';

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
  dietaryType?: string;
  totalCalories?: number;
  bhurkoNote?: string;
  ingredientsBreakdown?: {
    ingredient?: string;
    name?: string;
    weightGrams?: number;
    calories?: number;
  }[];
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

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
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
    throw new ApiError(data?.error || `Request failed (${res.status})`, res.status);
  }
  return data as T;
}

export const getLanguage = async (): Promise<'English' | 'Tamil'> => {
  const val = await AsyncStorage.getItem('appLanguage');
  return val === 'Tamil' ? 'Tamil' : 'English';
};

export const setLanguage = async (lang: 'English' | 'Tamil') => {
  await AsyncStorage.setItem('appLanguage', lang);
  notifyAppPrefsChanged();
};

const authListeners = new Set<() => void>();

export function subscribeAuthChanged(listener: () => void): () => void {
  authListeners.add(listener);
  return () => {
    authListeners.delete(listener);
  };
}

export function notifyAuthChanged(): void {
  authListeners.forEach((fn) => fn());
}

export const fetchSession = () =>
  apiFetch<{ success: boolean; user?: AuthUser }>('/api/auth');

export const requestGoogleNonce = () =>
  apiFetch<{ success: boolean; nonce: string; clientId?: string | null }>('/api/auth/google/nonce', {
    method: 'POST',
  });

export const loginWithGoogleToken = async (idToken: string) => {
  const res = await apiFetch<{ success: boolean; user?: AuthUser }>('/api/auth', {
    method: 'POST',
    body: JSON.stringify({ idToken }),
  });
  if (res.success) notifyAuthChanged();
  return res;
};

export const loginWithAppleToken = async (
  appleIdentityToken: string,
  fullName?: string | null,
  email?: string | null,
) => {
  const res = await apiFetch<{ success: boolean; user?: AuthUser }>('/api/auth', {
    method: 'POST',
    body: JSON.stringify({ appleIdentityToken, fullName, email }),
  });
  if (res.success) notifyAuthChanged();
  return res;
};

export const logoutAccount = async () => {
  const res = await apiFetch<{ success: boolean }>('/api/auth', {
    method: 'DELETE',
  });
  notifyAuthChanged();
  return res;
};

export const deleteAccount = async () => {
  const res = await apiFetch<{ success: boolean }>('/api/account', {
    method: 'DELETE',
  });
  notifyAuthChanged();
  return res;
};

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

export type SpiceLevel = 'mild' | 'medium' | 'spicy';

export interface DishFeedback {
  dishSlug: string;
  reaction: 'like' | 'dislike' | null;
  isFavorite: boolean;
  cookedCount: number;
  lastCookedAt: string | null;
}

export interface UserProfile {
  id: number;
  name: string;
  dietaryPreference?: string;
  allergies?: string;
  avatar?: string;
  householdSize?: number;
  spiceLevel?: SpiceLevel;
}

export const fetchDishFeedback = () =>
  apiFetch<{ success: boolean; feedback: DishFeedback[] }>('/api/recipes/feedback');

export const saveDishFeedback = (payload: {
  dishSlug: string;
  reaction?: 'like' | 'dislike' | null;
  isFavorite?: boolean;
  markCooked?: boolean;
}) =>
  apiFetch<{ success: boolean; item: DishFeedback }>('/api/recipes/feedback', {
    method: 'POST',
    body: JSON.stringify(payload),
  });

export const trackUserEvent = (eventType: string, metadata: Record<string, unknown> = {}) => {
  void apiFetch<{ success: boolean }>('/api/events', {
    method: 'POST',
    body: JSON.stringify({ eventType, metadata }),
  }).catch(() => {
    // Non-blocking analytics
  });
};

export const fetchProfiles = () =>
  apiFetch<{ success: boolean; profiles: UserProfile[] }>('/api/profiles');

export const updateProfilePrefs = (payload: {
  id: number;
  householdSize?: number;
  spiceLevel?: SpiceLevel;
}) =>
  apiFetch<{ success: boolean; profile: UserProfile }>('/api/profiles', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });

async function uriToDataUrl(uri: string, mimeType: string): Promise<string> {
  const res = await fetch(uri);
  const blob = await res.blob();
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Unable to encode image for AI analysis.'));
      }
    };
    reader.onerror = () => reject(new Error('Unable to read selected image.'));
    reader.readAsDataURL(blob);
  });
}

export const analyzeImageFile = async (
  uri: string,
  _fileName: string,
  mimeType: string,
  base64?: string | null,
  location: 'auto' | 'fridge' | 'pantry' = 'auto'
) => {
  const safeMime = mimeType && mimeType.startsWith('image/') ? mimeType : 'image/jpeg';
  const dataUrl = base64
    ? `data:${safeMime};base64,${base64}`
    : await uriToDataUrl(uri, safeMime);
  return apiFetch<{ items?: Array<{ id?: number; name: string; category?: string; quantity?: number; alternatives?: string[]; needsReview?: boolean }> }>(
    '/api/analyze-image',
    {
      method: 'POST',
      body: JSON.stringify({ images: [dataUrl], location }),
    }
  );
};
