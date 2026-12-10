# Sourashtra Chef (Fridge AI) — AI Agent & Developer Guide

> **Generic Repository Guide**: All paths below are relative to the repository root so any AI coding agent or developer on Windows, macOS, or Linux can navigate and work on this codebase immediately.

---

## 1. Project Overview & Tech Stack

**Sourashtra Chef (Fridge AI)** is a dual-client kitchen management, AI photo scanning, and Sourashtra recipe / 7-day meal planning application:

- **Web App & Backend API (`src/`)**: Next.js 16 (App Router), React 19, TypeScript, Neon Serverless Postgres (`@neondatabase/serverless`), Google Gemini Vision (`@google/genai`), Google OAuth (`google-auth-library`), hosted on Vercel (`https://fridge-inventory-one.vercel.app`).
- **Native Mobile App (`mobile/`)**: Expo SDK 58 + React Native 0.88.1 (`expo-router`, `expo-updates` OTA, `expo-image-picker`, `react-native-reanimated`, `@react-native-async-storage/async-storage`), targeting Android (`com.fridge.ai`) and iOS (`com.fridge.ai`).
- **Legacy Wrapper (`android-capacitor/`)**: Historical Capacitor WebView wrapper (superseded by `mobile/`).
- **Architecture & Diagrams**: See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for full Mermaid system, security, sequence, ER, and release pipeline diagrams.
- **Detailed Domain Skill**: See [.agents/skills/sourashtra-chef-dev/SKILL.md](.agents/skills/sourashtra-chef-dev/SKILL.md) for UI/WCAG rules, culinary pairings, 329-recipe catalog rules, and Play Store release specifics.

---

## 2. Key File Map (Relative Paths)

| Area | Path | Responsibility |
| :--- | :--- | :--- |
| **Web Kitchen Hub** | `src/components/KitchenHub.tsx` | Web `Available` (`Fridge` / `Pantry`), `To Buy`, and `Alerts` UI |
| **Web Weekly Shopping** | `src/lib/weekly-shopping.ts`, `src/lib/weekly-plan-storage.ts` | Web 7-day meal plan `localStorage` persistence & shopping diff |
| **Web Recipes & Planner** | `src/app/recipes/page.tsx`, `src/app/api/recipes/route.ts` | 329-recipe catalog, 7-day meal planner, calorie & ingredient formulation |
| **AI Photo Scanner API** | `src/app/api/analyze-image/route.ts`, `src/lib/food-guardrails.ts` | Gemini Vision food recognition + utensil/non-food guardrails |
| **Auth & DB** | `src/app/api/auth/route.ts`, `src/lib/session.ts`, `src/lib/db.ts` | HMAC-SHA256 `fridge_session` cookie, Google OAuth, Neon Postgres schema |
| **Mobile Navigation** | `mobile/app/(tabs)/_layout.tsx` | Bottom tabs (`Kitchen`, `Scan`, `Recipes`) + header (`chef`, `account` icons) |
| **Mobile Kitchen & To Buy** | `mobile/app/(tabs)/index.tsx` | `Available` (`Fridge` / `Pantry`), `To Buy` (`7-Day Plan − Inventory`), `Alerts` |
| **Mobile Scan** | `mobile/app/(tabs)/scan.tsx` | Camera / photo library capture, AI review, Fridge/Pantry assignment |
| **Mobile Recipes & Planner** | `mobile/app/(tabs)/recipes.tsx` | 7-day meal planner (`Sun..Sat`), diet filter, shuffle, recipe modal |
| **Mobile Shopping Engine** | `mobile/lib/weeklyShoppingCore.ts`, `mobile/lib/weeklyShopping.ts` | Pure TS `buildWeeklyPlan` + `calculateWeeklyShopping` + `AsyncStorage` persistence |
| **Mobile 3D Icons** | `mobile/components/AppIcon.tsx`, `mobile/assets/icons/*.png` | Bundled non-AI glossy 3D PNG icons (Fluent 3D / 3D Fluency) |
| **Mobile API Client** | `mobile/lib/api.ts`, `mobile/app.json`, `mobile/eas.json` | REST client targeting `https://fridge-inventory-one.vercel.app`, EAS Update OTA config |
| **Tests** | `tests/*.test.mjs` | Node `--experimental-strip-types --test` suite (43 tests) |

---

## 3. Critical Invariants & Rules

1. **Google Play Identity Immutability**:
   - Package ID `com.fridge.ai` and upload keystore (`~/.android/fridge-ai-upload.p12`, alias `fridge-ai-upload`, `CN=Fridge AI Upload, O=Fridge AI, C=US`) must NEVER be changed or regenerated.
2. **Mobile `To Buy` Diff (`7-Day Plan − Inventory`)**:
   - `mobile/app/(tabs)/recipes.tsx` persists the 7-day meal plan to `AsyncStorage` (`kitchen_weekly_plan_v1`).
   - `mobile/app/(tabs)/index.tsx` reads the saved plan (or auto-generates it via `GET /api/recipes` if empty) and computes `calculateWeeklyShopping(weeklyPlan, activeInventoryNames)` so `To Buy → Fridge` and `To Buy → Pantry` always reflect missing ingredients from the 7-day plan plus custom items.
3. **High-Quality Non-AI 3D Icons**:
   - Mobile icons use bundled local PNGs in `mobile/assets/icons/` rendered via `<AppIcon name="..." />` (`mobile/components/AppIcon.tsx`). Do not revert to generic `SymbolView` text-like icons or AI-generated icons.
4. **OTA Updates vs. New `.aab` Bundle**:
   - `mobile/app.json` is linked to `@kjlokeshkumar/sourashtra-chef` (`8167e20e-79c2-4a5f-98bf-9f7a842ac994`) with `runtimeVersion.policy: "appVersion"`.
   - Pure JS/asset changes on a matching `appVersion` can ship via `npx eas-cli update --channel production`. Native module or `appVersion` changes require `npx expo prebuild --platform android` + `mobile/scripts/build-play-bundle.ps1`.
5. **Security & Privacy**:
   - Never commit `.env*`, keystores (`.p12`), or DPAPI password files (`.sec`). Keep `devLogin` strictly restricted to localhost.

---

## 4. Verification & Release Commands

```powershell
# 1. Unit & integration tests (from repo root)
npm test

# 2. TypeScript checks (root and mobile)
npx tsc --noEmit
Set-Location mobile; npx tsc --noEmit

# 3. Web production build (from repo root)
npm run build

# 4. Mobile OTA update (JS/asset-only changes for live native version)
Set-Location mobile
npx eas-cli update --channel production --message "Describe update"

# 5. Full Android Play Store .aab build (when native config or versionCode changes)
Set-Location mobile
npx expo prebuild --platform android
# On Windows, ensure mobile/android/build.gradle uses short CMake staging (C:/cx/<module>)
# and mobile/android/app/build.gradle sets -DCMAKE_OBJECT_PATH_MAX=230 + FRIDGE_AI_UPLOAD_* signing
pwsh -File .\scripts\build-play-bundle.ps1
```
