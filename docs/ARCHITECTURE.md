# Sourashtra Chef (Fridge AI) — System Architecture Wiki

> **App ID:** `com.fridge.ai` · **Current Release:** `v1.18` (`versionCode 18`) · **Production URL:** `https://fridge-inventory-one.vercel.app`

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

**Sourashtra Chef (Fridge AI)** is a full-stack Next.js 16 / React 19 web application paired with an Android Capacitor 9 hybrid shell. Both desktop/mobile web browsers and the Google Play Android app render the **same hosted Next.js application** served from Vercel (`https://fridge-inventory-one.vercel.app`), while the Android shell augments the WebView with native hardware and OS integrations (Camera, System Print/PDF, Calendar insertion, Share sheet, DownloadManager, and In-App Update checks).

```mermaid
flowchart TB
    subgraph Clients["Client Layer (Untrusted Edge)"]
        Web["Desktop & Mobile Browsers\n(Chrome, Safari, Edge)"]
        subgraph AndroidShell["Android App (com.fridge.ai v1.18)"]
            WV["Android System WebView\n(HTTPS -> Vercel)"]
            CapPlugins["Capacitor 9 Plugins\n(Camera, Share, AppUpdate,\nGoogleSignIn, SystemBars)"]
            NativeBridges["MainActivity.java JS Bridges\n(AndroidPrintBridge, AndroidCalendarBridge,\nAndroidShareBridge, DownloadListener)"]
        end
    end

    subgraph Vercel["Vercel Edge & Serverless Perimeter"]
        NextPages["Next.js 16 App Router\n(9 SSR/Client Pages)"]
        NextAPI["Next.js Route Handlers\n(12 Node.js Serverless APIs)"]
        AuthGuard["Session & Auth Boundary\n(HMAC-SHA256 Cookie + DB Lookup)"]
        Guardrails["Food Guardrails & Recipe Engine\n(174 Deduped Sourashtra Dishes)"]
    end

    subgraph External["External Managed Services & Data"]
        Neon[("Neon Serverless Postgres\n(users, inventory, profiles)")]
        Gemini["Google Gemini Vision API\n(gemini-2.5-flash -> gemini-2.0-flash)"]
        GoogleAuth["Google Identity / OAuth 2.0\n(google-auth-library)"]
        PlayStore["Google Play Store\n(App Update & Distribution)"]
        YouTube["YouTube / Local Assets\n(public/images/recipes/* & i.ytimg.com)"]
    end

    Web -->|"HTTPS"| NextPages
    WV -->|"HTTPS (allowNavigation)"| NextPages
    WV <-->|"JS <-> Native"| CapPlugins
    WV <-->|"JavascriptInterface"| NativeBridges

    NextPages -->|"fetch() + HttpOnly Cookie"| NextAPI
    NextAPI --> AuthGuard
    AuthGuard -->|"Verified userId"| Guardrails
    NextAPI -->|"Parameterized SQL"| Neon
    NextAPI -->|"Base64 Images + Prompt"| Gemini
    NextAPI -->|"ID Token Verification"| GoogleAuth
    CapPlugins -->|"Play Core Check"| PlayStore
    NextPages -->|"Static & Remote Images"| YouTube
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
| **Mobile Shell** | Capacitor (`@capacitor/core`, `@capacitor/android`, `@capacitor/cli`) | `^9.1.0` | Native Android WebView container (`android-capacitor/`) |
| **Native Plugins** | `@capacitor/camera`, `@capacitor/share`, `@capawesome/capacitor-app-update`, `@capawesome/capacitor-google-sign-in` | `9.0.0` / `9.0.2` / `8.1.1` / `0.1.4` | Camera capture, native share, Play Store update prompt, native Google Sign-In |
| **Android SDK** | Android Gradle (`com.fridge.ai`, Gradle `9.8.2`, AGP `9.4.1`) | `minSdk 26`, `targetSdk 37` | Signed release `.aab` (`versionCode 18`, `versionName "1.18"`) |
| **Hosting** | Vercel | `framework: nextjs` | Edge TLS termination, CI/CD from `master`, environment secrets |
| **Testing** | Node Test Runner + Playwright | Node `--test` / `^1.64.1` | 41 unit/integration/AI tests + E2E browser verification |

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

## 8. Android Capacitor Native Bridge

The Android app (`android-capacitor/`) wraps the live Vercel web app inside a configured `BridgeActivity` (`MainActivity.java`):

- **Viewport & Soft Keyboard Alignment**:
  - `AndroidManifest.xml` sets `android:windowSoftInputMode="adjustResize"`.
  - `capacitor.config.ts` sets `backgroundColor: '#fffdf6'` and `plugins.SystemBars` (`insetsHandling: 'css'`, `style: 'LIGHT'`, `initialViewportFitValueHint: 'cover'`).
  - `MainActivity.java` and `styles.xml` apply `#FFFDF6` background to `DecorView` and `WebView` and avoid duplicate `EdgeToEdge.enable(this)` calls so the software keyboard resizes cleanly without leaving a blank white box.
  - `WebSettings.FORCE_DARK_OFF` prevents OEM dark-mode inversion on branded teal/cream UI surfaces.
- **Native JavaScript Interfaces** (exposed on `window`):
  - `AndroidPrintBridge.print(jobName)` -> `PrintManager` / Save as PDF.
  - `AndroidCalendarBridge.openCalendarEvent(title, description, startTimeMs, endTimeMs)` -> `CalendarContract.Events` intent.
  - `AndroidShareBridge.shareText(title, text)` -> Android `ACTION_SEND` chooser.
  - `DownloadListener` -> validates `http`/`https` URLs and delegates to `DownloadManager`.
  - Hardware back button (`OnBackPressedCallback`) -> navigates `webView.goBack()` before exiting.

---

## 9. Build, Test & Release Pipeline

```mermaid
flowchart LR
    Dev["Local Development\n(npm run dev)"] --> Check["Typecheck & Tests\nnpx tsc --noEmit\nnpm test (41/41 tests)"]
    Check --> Git["git push origin master"]
    Git --> VercelBuild["Vercel Auto-Deploy\n(next build -> 26 routes)"]
    Check --> CapSync["npx cap sync android\n(Syncs capacitor.config.ts & plugins)"]
    CapSync --> Gradle["Gradle Release Bundle\n./gradlew bundleRelease\n(Minified + Play Upload Signed)"]
    Gradle --> AAB["app-release.aab\n(versionCode 17, v1.17)"]
    AAB --> Play["Google Play Console\n(Internal / Production Track)"]
    VercelBuild --> Live["Live Production\nfridge-inventory-one.vercel.app"]
    Play --> Device["Android Devices\n(Live WebView -> Vercel)"]
```

### Verification Commands
- **TypeScript check**: `npx tsc --noEmit`
- **Unit & live AI integration tests**: `npm test` (`node --experimental-strip-types --test tests/*.test.mjs`)
- **Production Next.js build**: `npm run build`
- **Capacitor sync**: `npx cap sync android`
- **Signed Android App Bundle**: `cd android-capacitor && ./gradlew bundleRelease` (requires `FRIDGE_AI_UPLOAD_KEYSTORE` and `FRIDGE_AI_UPLOAD_STORE_PASSWORD` environment variables).
