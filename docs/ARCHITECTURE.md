# Sourashtra Chef (Fridge AI) — System Architecture Wiki

> **App ID:** `com.fridge.ai` · **Current Release:** `v1.24.0` (`versionCode 24`) · **Production URL:** `https://fridge-inventory-one.vercel.app` · **EAS Update:** `https://u.expo.dev/8167e20e-79c2-4a5f-98bf-9f7a842ac994`

---

## Table of Contents

1. [System Overview](#1-system-overview)
2. [Tech Stack Matrix](#2-tech-stack-matrix)
3. [Perimeter, Trust Boundaries & Security](#3-perimeter-trust-boundaries--security)
4. [Component-to-Component Architecture](#4-component-to-component-architecture)
5. [Core Interaction Sequences](#5-core-interaction-sequences)
6. [Route & API Inventory](#6-route--api-inventory)
7. [Database Schema & Lifecycle](#7-database-schema--lifecycle)
8. [Android Capacitor Native Bridge](#8-android-capacitor-native-bridge)
9. [Build, Test & Release Pipeline](#9-build-test--release-pipeline)

---

## 1. System Overview

**Sourashtra Chef (Fridge AI)** is a full-stack Next.js 16 / React 19 web application paired with a native **Expo (React Native) mobile app** (`mobile/`) for Android and iOS. Both the web client and the native mobile app communicate with the **same hosted Next.js API** on Vercel (`https://fridge-inventory-one.vercel.app`), while `mobile/` delivers OS-native tabs (`Kitchen`, `Scan`, `Recipes`), native camera/photo picking (`expo-image-picker`), local `AsyncStorage` 7-day meal plan persistence, bundled 3D PNG icons (`AppIcon`), and **EAS Update OTA** (`expo-updates`). (`android-capacitor/` is the legacy Capacitor WebView wrapper.)

```mermaid
flowchart TB
    subgraph Clients["Client Layer (Untrusted Edge)"]
        Web["Desktop & Mobile Browsers\n(Chrome, Safari, Edge)"]
        subgraph MobileApp["Native Expo App (mobile/ · com.fridge.ai v1.24.0)"]
            RNUI["Expo Router Tabs\n(Kitchen · Scan · Recipes)"]
            RNLocal["Local State & Assets\n(AsyncStorage Weekly Plan · 3D PNG AppIcons)"]
            ExpoPlugins["Expo Native Modules\n(expo-image-picker · expo-updates OTA · expo-web-browser)"]
        end
    end

    subgraph Vercel["Vercel Edge & Serverless Perimeter"]
        NextPages["Next.js 16 App Router\n(SSR/Client Pages)"]
        NextAPI["Next.js Route Handlers\n(Node.js Serverless APIs)"]
        AuthGuard["Session & Auth Boundary\n(HMAC-SHA256 Cookie + DB Lookup)"]
        Guardrails["Food Guardrails & Recipe Engine\n(Deduped Sourashtra Dishes)"]
    end

    subgraph External["External Managed Services & Data"]
        Neon[("Neon Serverless Postgres\n(users, inventory, profiles)")]
        Gemini["Google Gemini Vision API\n(gemini-2.5-flash -> gemini-2.0-flash)"]
        GoogleAuth["Google Identity / OAuth 2.0\n(google-auth-library)"]
        PlayStore["Google Play Store\n(App Distribution)"]
        EAS["Expo EAS Update\n(u.expo.dev OTA Channel)"]
    end

    Web -->|"HTTPS"| NextPages
    RNUI -->|"HTTPS REST + Session Cookie"| NextAPI
    RNUI <-->|"Read/Write 7-Day Plan & To Buy"| RNLocal
    RNUI <-->|"Camera / OTA / Auth"| ExpoPlugins
    ExpoPlugins -->|"Check & Fetch JS/Asset Bundles"| EAS
    MobileApp -->|"Signed AAB"| PlayStore

    NextPages -->|"fetch() + HttpOnly Cookie"| NextAPI
    NextAPI --> AuthGuard
    AuthGuard -->|"Verified userId"| Guardrails
    NextAPI -->|"Parameterized SQL"| Neon
    NextAPI -->|"Base64 Images + Prompt"| Gemini
    NextAPI -->|"ID Token Verification"| GoogleAuth
```

---

## 2. Tech Stack Matrix

| Layer | Technology | Version / Spec | Purpose |
| :--- | :--- | :--- | :--- |
| **Web Framework** | Next.js (App Router, Turbopack) | `16.5.0` | SSR/CSR pages, Node.js serverless API routes, static assets |
| **UI Runtime** | React & React DOM | `19.3.1` | Component rendering, hooks, client state |
| **Language** | TypeScript | `^5` | Strict static typing (`npx tsc --noEmit`) |
| **Database** | Neon Serverless Postgres (`@neondatabase/serverless`) | `^1.2.2` | Multi-user `users`, `inventory`, and `profiles` persistence |
| **AI Vision** | Google Gen AI SDK (`@google/genai`) | `^3.7.0` | Fridge/pantry photo analysis (`gemini-2.5-flash`, fallback `gemini-2.0-flash`) |
| **Authentication** | `google-auth-library` + Node `crypto` | `^11.3.4` | Google ID token verification + HMAC-SHA256 `fridge_session` cookie |
| **Image Handling** | `heic2any` (client) + `sharp` (dev/assets) | `^0.0.4` / `^0.35.6` | HEIC-to-JPEG conversion on mobile uploads & recipe image optimization |
| **Mobile App** | Expo + React Native (`expo-router`, `expo-updates`, `react-native-reanimated`, `expo-image-picker`, `async-storage`) | `~58.1.1` / `0.88.1` | Native cross-platform Android & iOS app (`mobile/`) with OTA updates |
| **Mobile Icons** | Bundled 3D PNGs (`mobile/assets/icons/*.png` via `AppIcon.tsx`) | Fluent 3D / 3D Fluency | Non-AI glossy 3D icons for Tabs, Fridge, Pantry, Scan, Recipes, Diet & Meal Slots |
| **Android Build** | Expo Prebuild + Gradle (`com.fridge.ai`) | `versionCode 24` | Signed release `.aab` (`versionName "1.24.0"`) via `mobile/scripts/build-play-bundle.ps1` |
| **Hosting & OTA** | Vercel + Expo EAS Update (`@kjlokeshkumar/sourashtra-chef`) | `u.expo.dev` (`production`) | Edge API hosting + instant JS/asset OTA updates for `runtimeVersion: appVersion` |
| **Testing** | Node Test Runner + Playwright | Node `--test` / `^1.64.1` | 43 unit/integration/AI tests (including `mobile/lib/weeklyShoppingCore.ts`) + E2E verification |

---

## 3. Perimeter, Trust Boundaries & Security

The system enforces four distinct trust boundaries between untrusted clients, serverless APIs, external AI/identity providers, and native OS capabilities.

```mermaid
flowchart LR
    subgraph B1["Boundary 1: Device & WebView Perimeter"]
        direction TB
        UserDevice["User Device / Browser"]
        AndroidManifest["AndroidManifest.xml\nPermissions: INTERNET, CAMERA\nFileProvider (exported=false)"]
        CapNav["Capacitor allowNavigation\nONLY fridge-inventory-one.vercel.app\nScheme: https"]
    end

    subgraph B2["Boundary 2: Edge & Session Perimeter"]
        direction TB
        Cookie["fridge_session Cookie\nHttpOnly · SameSite=Lax · Secure\nHMAC-SHA256 (7-day TTL)"]
        Nonce["fridge_google_nonce Cookie\nOAuth CSRF / Replay Protection"]
        DBCheck["Active User & Role Check\nSELECT status, role FROM users\n(Never trusted from cookie)"]
    end

    subgraph B3["Boundary 3: Data & Guardrail Perimeter"]
        direction TB
        TenantScope["Row-Level Ownership\nWHERE userId = session.userId"]
        AdminGate["Admin Gate\nuser.role === 'admin'"]
        FoodFilter["AI Output Guardrails\n(sanitizeAndFilterFoodItems)\nRejects NSFW/non-food/utensils"]
    end

    subgraph B4["Boundary 4: Secret & Infra Perimeter"]
        direction TB
        EnvVars["Vercel Env Secrets\nDATABASE_URL · GEMINI_API_KEY\nAUTH_SESSION_SECRET · GOOGLE_CLIENT_ID"]
        Keystore["Local Release Signing\nfridge-ai-upload.p12\n(Never committed to Git)"]
    end

    B1 -->|"TLS 1.3"| B2 -->|"AuthenticatedUser"| B3 -->|"Server-Side Only"| B4
```

### Key Boundary Rules
1. **WebView Navigation Lock (`capacitor.config.ts`)**: `server.url` points strictly to `https://fridge-inventory-one.vercel.app` with `allowNavigation: ['fridge-inventory-one.vercel.app']` and `androidScheme: 'https'`. External links (e.g., YouTube recipe videos) hand off to the OS browser rather than executing inside the privileged WebView context.
2. **Download URL Guard (`MainActivity.java`)**: The WebView `DownloadListener` explicitly rejects non-`http`/`https` schemes before handing off to Android's `DownloadManager`.
3. **Stateless Token + Stateful DB Verification (`src/lib/session.ts` & `session-token.ts`)**:
   - `fridge_session` stores `{ userId, expiresAt }` signed with `HMAC-SHA256` using `AUTH_SESSION_SECRET` (minimum 32 bytes) and verified with `timingSafeEqual`.
   - Every authenticated API request calls `getAuthenticatedUser(req)`, which re-queries `users` in Neon Postgres to confirm `status === 'active'` and fetch the authoritative `role`. Blocked accounts are rejected immediately even with an unexpired cookie.
4. **Localhost-Only Dev Login (`src/app/api/auth/route.ts`)**: `devLogin` is restricted strictly to local development hosts and disabled in production.
5. **ICS Header Sanitization (`src/app/api/calendar/ics/route.ts`)**: Calendar event fields strip/escape CRLF injection sequences before generating `.ics` downloads.
6. **AI Input/Output Perimeter (`src/app/api/analyze-image/route.ts` & `src/lib/food-guardrails.ts`)**:
   - Capped at 12 base64 images per request (`jpeg`, `png`, `webp`, `heic`).
   - Gemini prompt and post-processing (`sanitizeAndFilterFoodItems`) reject non-food images (`rejected: true`) and strip cookware/utensils/containers.

---

## 4. Component-to-Component Architecture

### 4.1 Frontend Shell & Component Hierarchy

Every route renders inside `RootLayout` (`src/app/layout.tsx`), which composes global lifecycle wrappers around page content:

```mermaid
flowchart TD
    Root["RootLayout (src/app/layout.tsx)"]
    Update["AppUpdateChecker\n(Play Store update prompt on Android)"]
    Nav["Navigation\n(Top/Bottom bar, EN/TA toggle,\nKeyboard-open scroll & focus manager)"]
    Gate["AppAccessGate\n(Checks /api/auth; renders UserAuthModal\nwhen unauthenticated on gated routes)"]
    Footer["Site Footer\n(/privacy · /delete-account)"]

    Root --> Update
    Root --> Nav
    Root --> Gate
    Root --> Footer

    Gate --> Home["/ (Dashboard & Expiry Alerts)"]
    Gate --> Upload["/upload (AI Fridge Scanner)"]
    Gate --> Inv["/inventory (Fridge & Pantry CRUD)"]
    Gate --> Recipes["/recipes (Sourashtra Recipes & 7-Day Plan)"]
    Gate --> Print["/recipes/print (Print-Optimized View)"]
    Gate --> Shop["/shopping-list (Weekly Shopping List)"]
    Gate --> Admin["/admin (Admin User Management)"]

    Inv --> InspectModal["IngredientInspectionModal"]
    Inv --> ProfSel["ProfileSelector"]
    Gate --> AuthModal["UserAuthModal\n(Google Sign-In + Passkey/Account)"]
```

### 4.2 Domain Logic Modules (`src/lib/`)

| Module | Responsibility |
| :--- | :--- |
| `db.ts` | Lazy Neon SQL proxy, memoized `initDb()` cold-start schema/migration runner, `purgeStaleInventoryItems()` (retains expired items for 7 days for alerts). |
| `session.ts` / `session-token.ts` | `HttpOnly` cookie parsing, HMAC-SHA256 token signing/verification, `getAuthenticatedUser()`. |
| `google-identity.ts` | Google `sub` username mapping, admin email allowlist check, OAuth nonce matching. |
| `passkeys.ts` | Scrypt/salt password/passkey hashing and timing-safe verification. |
| `sourashtra-recipes.ts` | Curated catalog of 174 deduplicated Sourashtra & South Indian dishes (Madurai & Salem variations), bhurko pairings, and calorie/ingredient metadata. |
| `recipe-images.ts` | 1:1 unique dish image resolver (local studio `.jpg` in `public/images/recipes/` + upgraded YouTube `maxresdefault`/`sddefault` URLs). |
| `recipe-manager.ts` | Pantry-to-recipe matching, dietary/allergy filtering, and 7-day meal plan generation. |
| `weekly-shopping.ts` / `weekly-plan-storage.ts` | Ingredient equivalence matching (`doesInventorySatisfyRecipeIngredient`), weekly shopping list aggregation, `localStorage` plan persistence. |
| `translations.ts` | Full English (`en`) and Tamil (`ta`) UI + culinary localization dictionary. |
| `food-guardrails.ts` / `produce-styles.ts` | Non-food/utensil filtering and produce/ingredient thumbnail mapping. |

---

## 5. Core Interaction Sequences

### 5.1 AI Fridge Photo Scan & Inventory Commit

```mermaid
sequenceDiagram
    actor User
    participant UploadUI as /upload (Client)
    participant CapCam as @capacitor/camera / File Input
    participant AnalyzeAPI as POST /api/analyze-image
    participant Gemini as Google Gemini 2.5 Flash
    participant Guardrails as food-guardrails.ts
    participant InvAPI as POST /api/inventory
    participant Neon as Neon Postgres

    User->>UploadUI: Tap "Scan Fridge / Receipt"
    UploadUI->>CapCam: Capture or select photo(s) (max 12)
    CapCam-->>UploadUI: Image data URL (heic2any if HEIC)
    UploadUI->>AnalyzeAPI: POST { images: [...] } + fridge_session cookie
    AnalyzeAPI->>AnalyzeAPI: getAuthenticatedUser() -> 401 if invalid
    AnalyzeAPI->>Gemini: Prompt + inlineData images + responseSchema (fallback 2.0-flash)
    Gemini-->>AnalyzeAPI: Schema-enforced JSON { rejected, items, suggestions }
    AnalyzeAPI->>Guardrails: sanitizeAndFilterFoodItems(items)
    Guardrails-->>AnalyzeAPI: Clean food items + Sourashtra names + thumbnails
    AnalyzeAPI-->>UploadUI: 200 OK { items, suggestions }
    User->>UploadUI: Review & confirm items
    UploadUI->>InvAPI: POST confirmed items
    InvAPI->>Neon: INSERT INTO inventory ("userId", name, sourashtraName, ...)
    Neon-->>InvAPI: Inserted rows
    InvAPI-->>UploadUI: 200 OK
```

### 5.2 Google Sign-In (Web OAuth vs. Android Native)

```mermaid
sequenceDiagram
    actor User
    participant Modal as UserAuthModal
    participant NonceAPI as GET /api/auth/google/nonce
    participant GoogleWeb as Google Identity / OAuth
    participant NativeGoogle as @capawesome/capacitor-google-sign-in
    participant AuthAPI as POST /api/auth
    participant Neon as Neon Postgres

    alt Android Capacitor App
        User->>Modal: Tap "Continue with Google"
        Modal->>NativeGoogle: signIn()
        NativeGoogle-->>Modal: Google ID Token
        Modal->>AuthAPI: POST { googleIdToken }
    else Web Browser
        User->>Modal: Tap "Continue with Google"
        Modal->>NonceAPI: Fetch signed nonce (sets fridge_google_nonce cookie)
        Modal->>GoogleWeb: Redirect / Callback (/auth/google/callback)
        GoogleWeb-->>Modal: ID Token + Nonce
        Modal->>AuthAPI: POST { googleIdToken, nonce }
    end

    AuthAPI->>AuthAPI: Verify ID token via google-auth-library
    AuthAPI->>Neon: Upsert user by googleSub / ensureUserData()
    Neon-->>AuthAPI: User record (id, status, role)
    AuthAPI-->>Modal: 200 OK + Set-Cookie: fridge_session (HttpOnly)
```

### 5.3 Recipe Formulation, 7-Day Plan & Android Native Bridges

```mermaid
sequenceDiagram
    actor User
    participant RecipesUI as /recipes
    participant RecipesAPI as GET /api/recipes
    participant OfflineAPI as GET /api/recipes/offline-html
    participant IcsAPI as GET /api/calendar/ics
    participant Bridge as MainActivity.java Bridges

    User->>RecipesUI: Open Recipes / Generate 7-Day Plan
    RecipesUI->>RecipesAPI: Fetch matched recipes (uses Neon inventory)
    RecipesAPI-->>RecipesUI: 174 deduped recipes + bhurko + missing items

    alt Print / Save PDF (Android)
        User->>RecipesUI: Tap Print Plan
        RecipesUI->>Bridge: window.AndroidPrintBridge.print(jobName)
        Bridge->>Bridge: PrintManager.print(WebViewAdapter)
    else Add to Calendar (Android)
        User->>RecipesUI: Tap Sync to Calendar
        RecipesUI->>Bridge: window.AndroidCalendarBridge.openCalendarEvent(...)
        Bridge->>Bridge: Intent(ACTION_INSERT, CalendarContract.Events)
    else Add to Calendar (Web)
        RecipesUI->>IcsAPI: Download sanitized .ics file
    else Offline Recipe Download
        RecipesUI->>OfflineAPI: Request standalone .html
        Bridge->>Bridge: DownloadListener -> Android DownloadManager
    end
```

### 5.4 Mobile 7-Day Meal Plan & `To Buy` Diff (`7-Day Plan − Inventory`)

```mermaid
sequenceDiagram
    actor User
    participant Kitchen as mobile/app/(tabs)/index.tsx
    participant RecipesTab as mobile/app/(tabs)/recipes.tsx
    participant Core as mobile/lib/weeklyShoppingCore.ts
    participant Storage as AsyncStorage (kitchen_weekly_plan_v1)
    participant API as Vercel API (/api/inventory & /api/recipes)

    alt User opens Recipes Tab first
        User->>RecipesTab: Open Recipes / Change Diet / Shuffle
        RecipesTab->>API: GET /api/recipes?lang=...&seed=...
        API-->>RecipesTab: Recipes catalog
        RecipesTab->>Core: buildWeeklyPlan(recipes, dietMode, seed)
        Core-->>RecipesTab: 7-day meal plan (Sun..Sat)
        RecipesTab->>Storage: saveWeeklyPlan(weeklyPlan)
    end

    User->>Kitchen: Open Kitchen -> To Buy Tab
    Kitchen->>API: GET /api/inventory & /api/shopping-list
    Kitchen->>Storage: readWeeklyPlan()
    alt No saved 7-day plan yet
        Kitchen->>API: GET /api/recipes
        Kitchen->>Core: buildWeeklyPlan(recipes, dietMode, seed)
        Kitchen->>Storage: saveWeeklyPlan(generatedPlan)
    end
    Kitchen->>Core: calculateWeeklyShopping(weeklyPlan, activeInventoryNames)
    Core-->>Kitchen: { fridgeToBuy, pantryToBuy } (with quantities)
    Kitchen-->>User: Render Fridge & Pantry To Buy lists (excluding checked/dismissed)

    opt User taps "-> Fridge" or "-> Pantry"
        User->>Kitchen: Move bought item to storage
        Kitchen->>API: POST /api/inventory
        Kitchen->>Core: Recompute diff (item disappears from To Buy)
    end
```

---

## 6. Route & API Inventory

### 6.1 Page Routes (`src/app/**/page.tsx`)

| Route | Auth Required | Purpose |
| :--- | :---: | :--- |
| `/` | Session | Household dashboard, expiring-soon produce alerts, quick actions |
| `/upload` | Session | Multi-photo fridge/receipt scanner powered by Gemini Vision |
| `/inventory` | Session | Full fridge & pantry CRUD, Sourashtra names, categories, profiles |
| `/recipes` | Session | Recipe catalog, ingredient filter chips, mise-en-place modal, 7-day meal planner |
| `/recipes/print` | Session | Print-friendly 7-day meal plan layout (`@media print` hides nav/footer) |
| `/shopping-list` | Session | Auto-generated weekly grocery list diffed against current inventory |
| `/admin` | Admin | User status (`active`/`blocked`) & system administration |
| `/auth/google/callback` | Public | OAuth callback handler for web Google Sign-In |
| `/privacy` | Public | Play Store & web privacy policy |
| `/delete-account` | Public | Self-service account deletion instructions & flow |

### 6.2 Serverless API Routes (`src/app/api/**/route.ts`)

| Endpoint | Methods | Auth | Responsibility |
| :--- | :--- | :--- | :--- |
| `/api/auth` | `GET`, `POST`, `DELETE` | Public / Session | Session check, Google/passkey login, registration, sign-out |
| `/api/auth/google/nonce` | `GET` | Public | Generates & sets `fridge_google_nonce` cookie for OAuth |
| `/api/account` | `DELETE` | Session | Permanent user account & owned data deletion |
| `/api/admin` | `GET`, `PATCH`, `DELETE` | Admin | Manage user accounts (`role === 'admin'`) |
| `/api/inventory` | `GET`, `POST`, `PATCH`, `DELETE` | Session | Scoped inventory CRUD + stale item purge |
| `/api/profiles` | `GET`, `POST`, `PATCH`, `DELETE` | Session | Household dietary & allergy profile management |
| `/api/analyze-image` | `POST` | Session | Gemini Vision food recognition + guardrail sanitization |
| `/api/recipes` | `GET`, `POST` | Session | Recipe matching, calorie breakdown, 7-day meal formulation |
| `/api/recipes/substitute` | `POST` | Session | Structured Gemini AI ingredient swap suggestions for missing pantry items |
| `/api/recipes/offline-html` | `GET` | Session | Generates downloadable standalone offline recipe HTML |
| `/api/shopping-list` | `GET`, `POST` | Session | Computes missing ingredients for planned recipes |
| `/api/calendar/ics` | `GET`, `POST` | Session | Generates sanitized `.ics` calendar export |
| `/api/version` | `GET` | Public | Returns `{ version: 2, status: "active" }` health/version check |

---

## 7. Database Schema & Lifecycle

Neon Serverless Postgres is accessed via `src/lib/db.ts`. To avoid redundant DDL overhead on every Vercel serverless invocation, `initDb()` memoizes a single `dbInitPromise` per cold-start instance (clearing the promise only on error so transient failures can retry).

```mermaid
erDiagram
    USERS ||--o{ INVENTORY : "owns (userId)"
    USERS ||--o{ PROFILES : "owns (userId)"

    USERS {
        serial id PK
        varchar username UK
        varchar passkey "nullable scrypt hash"
        varchar googleSub UK "nullable Google OAuth sub"
        varchar email
        varchar displayName
        varchar status "active | blocked"
        varchar role "user | admin"
        timestamp createdAt
    }

    INVENTORY {
        serial id PK
        varchar name
        varchar sourashtraName "nullable"
        integer quantity "default 1"
        varchar category "Produce | Dairy | Meat | Pantry | Other"
        varchar expirationDate "YYYY-MM-DD"
        text imageUrl
        integer userId FK
        timestamp addedAt
        timestamp updatedAt
    }

    PROFILES {
        serial id PK
        varchar name
        varchar dietaryPreference "default Any"
        varchar allergies
        varchar avatar
        integer userId FK
        timestamp createdAt
    }
```

- **Expiry Retention**: `purgeStaleInventoryItems(userId)` retains expired inventory rows for **7 days** past `expirationDate` so users continue seeing expiry alerts on the dashboard before automatic cleanup.

---

## 8. Native Mobile Architecture (`mobile/`)

The native mobile app (`mobile/`) is built with Expo + React Native (`expo-router`, `expo-updates`, `react-native-safe-area-context`, `react-native-reanimated`, `expo-image-picker`, `expo-web-browser`, `@react-native-async-storage/async-storage`) and connects directly to `https://fridge-inventory-one.vercel.app/api/*`:

- **Cross-Platform Native UI**: Shared TypeScript screens (`mobile/app/(tabs)/index.tsx`, `scan.tsx`, `recipes.tsx`, `_layout.tsx`, `mobile/app/modal.tsx`, `auth.tsx`) targeting both Android and iOS.
- **High-Quality 3D Bundled Icons (`mobile/components/AppIcon.tsx`)**: All navigation tabs (`Kitchen`, `Scan`, `Recipes`), storage selectors (`Fridge`, `Pantry`), status tabs (`Available`, `To Buy`, `Alerts`), diet pills (`Veg`, `Non-Veg`, `Both`), and meal slot headers (`Breakfast`, `Lunch`, `Evening Snacks`, `Dinner`) render local glossy 3D PNG assets from `mobile/assets/icons/*.png`.
- **7-Day Meal Plan & `To Buy` Diff (`mobile/lib/weeklyShoppingCore.ts` & `weeklyShopping.ts`)**: Shared pure TypeScript engine that builds 7-day meal plans, persists them in `AsyncStorage` (`kitchen_weekly_plan_v1`), and reconciles required Fridge & Pantry ingredients against active inventory (`quantity > 0`) using culinary equivalences and stop-word-safe matching.
- **EAS Update OTA**: Linked to `@kjlokeshkumar/sourashtra-chef` (`8167e20e-79c2-4a5f-98bf-9f7a842ac994`) with `runtimeVersion.policy: "appVersion"` and `updates.url: "https://u.expo.dev/8167e20e-79c2-4a5f-98bf-9f7a842ac994"`. JS/asset updates can be pushed over-the-air via `eas update --channel production` without rebuilding the `.aab` unless native modules or `appVersion` change.
- **Native Signing & Windows CMake Path Fix**: `mobile/android/app/build.gradle` reads `FRIDGE_AI_UPLOAD_KEYSTORE` and `FRIDGE_AI_UPLOAD_STORE_PASSWORD` (`keyAlias: 'fridge-ai-upload'`) via `mobile/scripts/build-play-bundle.ps1`. On Windows, `mobile/android/build.gradle` sets `buildStagingDirectory` to `C:/cx/<module>` and `mobile/android/app/build.gradle` passes `-DCMAKE_OBJECT_PATH_MAX=230` to avoid Ninja's 260-character `MAX_PATH` error.

---

## 9. Build, Test & Release Pipeline

```mermaid
flowchart LR
    Dev["Local Development\n(npm run dev)"] --> Check["Typecheck & Tests\nnpx tsc --noEmit\nnpm test (43/43)"]
    Check --> Git["git push origin master"]
    Git --> VercelBuild["Vercel Auto-Deploy\n(next build)"]
    Check --> Prebuild["npx expo prebuild --platform android\n(Syncs mobile/app.json & OTA manifest)"]
    Prebuild --> Gradle["Gradle Release Bundle\nmobile/scripts/build-play-bundle.ps1\n(Minified + Play Upload Signed)"]
    Gradle --> AAB["mobile/android/app/build/outputs/bundle/release/app-release.aab\n(versionCode 24, v1.24.0)"]
    AAB --> Play["Google Play Console\n(Internal / Production Track)"]
    Check -->|"JS / Asset-Only Update"| OTA["npx eas-cli update --channel production\n(Instant OTA to v1.24.0+)"]
    OTA --> Device["Android & iOS Devices\n(Native App -> Vercel API)"]
    VercelBuild --> Live["Live Production\nfridge-inventory-one.vercel.app"]
    Play --> Device
```

### Verification Commands
- **TypeScript check**: `npx tsc --noEmit` (in root and `mobile/`)
- **Unit & live AI integration tests**: `npm test` (`node --experimental-strip-types --test tests/*.test.mjs`)
- **Production Next.js build**: `npm run build`
- **Expo Android Prebuild**: `cd mobile && npx expo prebuild --platform android`
- **Signed Android App Bundle**: `pwsh -File .\mobile\scripts\build-play-bundle.ps1` (outputs `mobile/android/app/build/outputs/bundle/release/app-release.aab`, verified via `jarsigner -verify -verbose -certs`)
- **Publish OTA Update (for JS/asset changes on compatible native binaries)**: `cd mobile && npx eas-cli update --channel production --message "<description>"`
