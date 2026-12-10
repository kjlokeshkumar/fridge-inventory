# Sourashtra Chef (Fridge AI)

Sourashtra Chef (Fridge AI) is a Next.js web app and native Expo (React Native) mobile app for tracking household food inventory, scanning
fridge/pantry photos, meal planning, and authentic culinary recipe generation (featuring Sourashtra cuisine with Madurai & Salem dialects, English and Tamil translations, mise-en-place ingredient platters, and 7-day meal planning). The native mobile app (`mobile/`) connects directly to the hosted Vercel API (`https://fridge-inventory-one.vercel.app`) and uses OS-native navigation, camera/photo picker, safe areas, and animations.

## Repository and current handoff

- Keep this repository **private**. Do not make it public or publish credentials,
  database exports, `.env` files, signing keys, or signing passwords.
- Remote: `origin` (`https://github.com/kjlokeshkumar/fridge-inventory.git`)
- Branch: `master`
- **Release Version**: Signed release AAB version `1.24.0` (`versionCode 24`, `versionName "1.24.0"`) built from `mobile/` with **EAS Update OTA enabled** (`https://u.expo.dev/8167e20e-79c2-4a5f-98bf-9f7a842ac994`) and signature-verified locally with the official upload certificate (`CN=Fridge AI Upload`).
- Output: `mobile/android/app/build/outputs/bundle/release/app-release.aab`
- **Package ID & Store Name**:
  - Internal Android Package ID: `com.fridge.ai` (Target SDK: 36).
  - Public Store & Launcher Name: **Sourashtra Chef** (defined in `strings.xml`, `manifest.json`, and Play Console store listing).
- **Google Play App Signing & Package ID Immutability**:
  - The Android application ID `com.fridge.ai` and the upload keystore (`fridge-ai-upload.p12`) are permanently registered in the Google Play Console. **Do not attempt to change the package name or generate a new upload key**, as Google Play will reject bundle uploads with package or certificate fingerprint mismatches. Internal technical IDs do not impact public branding.
- `Fridge_AI_Feature_List_and_Release_Notes.txt` contains the user-facing
  feature overview and Play Store release-notes draft.

## Architecture

- Web app/API: Next.js 15, React 19, TypeScript, App Router.
- Hosting: Vercel; current production URL:
  `https://fridge-inventory-one.vercel.app`
- Database: Neon Postgres, configured with `DATABASE_URL`.
- Image analysis: Google Gemini, configured with `GEMINI_API_KEY`; images are
  sent from the app API to Gemini for analysis.
- Mobile (Android & iOS): Native Expo / React Native app in `mobile/` (`android-capacitor/` is the legacy Capacitor WebView wrapper).
- Mobile config: `mobile/app.json` (`package: "com.fridge.ai"`, `bundleIdentifier: "com.fridge.ai"`, `extra.apiBaseUrl: "https://fridge-inventory-one.vercel.app"`).
- Native camera & gallery capture use `expo-image-picker`; animations use `react-native-reanimated`.
- Main areas: `/inventory`, `/upload`, `/recipes`, `/shopping-list`, and `/admin`.

### Privacy and release review notes

Use the source of truth in the API routes when preparing a privacy policy and
Play Data safety form. Current app behavior includes:

- Google account identifiers, verified email addresses, and display names;
  household profile names, dietary preferences, and allergy information;
  inventory names, quantities, categories, and estimated expiration dates.
- Food photos are sent to the app server and Google Gemini for analysis. The
  inventory database stores the extracted food data and a placeholder image
  URL, not the uploaded photo itself.
- Inventory records with expiration dates before today, and records older than
  14 days from when they were added, are purged when the signed-in user accesses
  inventory or the shopping list. This is request-triggered cleanup, not a
  background job. There is no equivalent automatic retention limit for user
  accounts or household profiles.
- Language, account/profile IDs, and the saved Sourashtra meal plan are stored
  in browser/WebView local storage.
- The app uses Vercel, Neon, and Google Gemini. No separate analytics SDK was
  identified during the source review.
- Google ID tokens are verified on the server. Google passwords are never
  received or stored by Fridge AI. Authentication uses a signed,
  HttpOnly/SameSite=Lax session cookie, and profile and inventory APIs scope
  records to the authenticated account. Existing passkey accounts are not
  automatically linked to Google accounts; their inventory remains attached
  to the old account until migrated separately.
- The home dashboard, inventory, upload, shopping list, and admin areas require
  an active sign-in. The recipe catalog and privacy policy remain publicly
  accessible; signed-out recipe browsing is limited to the public recipe
  catalog, while the weekly planner, shopping tools, and fridge matching
  require sign-in. Anonymous recipe browsing uses a sample ingredient basket
  rather than anyone's account inventory.
- Admin APIs require an active account with the admin role and a separately
  configured `ADMIN_SECRET_KEY`. There is no self-service admin bootstrap;
  provision the role through a trusted database operation.
- These access controls and the legacy-data migration have not been tested
  against a live database or independently security-audited. Verify both before
  public release.
- Publisher name, contact email, and general-audience intent were provided by
  the user. An in-app policy is available at `/privacy`; review it and publish
  the deployed page at a stable public URL before Play submission.

## Local web development

Requirements: Node.js 22 or newer and npm.

```powershell
npm install
npm run dev
```

Open `http://localhost:3000`. To run the production build locally:

```powershell
npm run build
npm run start
```

The Next.js server needs environment variables from `.env.local` (at minimum
`DATABASE_URL`, `GEMINI_API_KEY`, `AUTH_SESSION_SECRET`, and `GOOGLE_CLIENT_ID`
for authenticated features). Set `NEXT_PUBLIC_GOOGLE_CLIENT_ID` to the same
Google **Web application** client ID for the sign-in button. Configure the web
client's authorized JavaScript origins (`http://localhost:3000` and the
production origin) and redirect URIs (`http://localhost:3000/auth/google/callback`
and `https://fridge-inventory-one.vercel.app/auth/google/callback`) in Google
Cloud Console. `AUTH_SESSION_SECRET` must be at least 32 bytes.
`ADMIN_SECRET_KEY` must also be at least 32 bytes to use admin APIs. Optionally
set `GOOGLE_ADMIN_EMAILS` to a comma-separated list of verified Google account
emails that should receive the admin role when their account is first created.
Configure production values in Vercel's environment settings.
`.env.local` is gitignored; never print it, commit it, or copy its secrets into
documentation.

For Android, create an **Android OAuth client** in the same Google Cloud
project, using application ID `com.fridge.ai` and the signing certificate's
SHA-1 fingerprint. Add both the local debug certificate and the **Play app
signing certificate** from Play Console; the upload certificate alone does not
cover Play-distributed installs. The app continues to render the existing
Fridge AI UI in its Capacitor WebView, while the Google account picker opens
through Android's native sign-in flow. The Android client ID is not a runtime
environment variable; the native plugin uses the Web client ID above.

## Android debug build

Set `ANDROID_HOME` to the installed SDK path on this Windows machine before
building (the current SDK is `C:\Users\reksl\AppData\Local\Android\Sdk`):

```powershell
$env:ANDROID_HOME = "$HOME\AppData\Local\Android\Sdk"
$env:ANDROID_SDK_ROOT = $env:ANDROID_HOME
npm run android:sync
Set-Location android-capacitor
.\gradlew.bat assembleDebug
```

Debug APK output:
`android-capacitor/app/build/outputs/apk/debug/app-debug.apk`.
`Fridge_AI.apk` in the repository root is a copy of the tested Capacitor debug
APK, not a Play release. The emulator/device was not available during the last
mobile check, so a real Android installation and camera flow still need device
testing.

## Build a signed Android App Bundle (AAB)

The app's Android application ID is `com.fridge.ai`; its target SDK is 36.
The existing Play Console app must use this same package ID; it cannot be
changed for an existing app.

The signing files are outside the repository:

- `$HOME\.android\fridge-ai-upload.p12` — upload keystore
- `$HOME\.android\fridge-ai-upload-password.sec` — password protected with
  Windows DPAPI for the Windows user that created it

The user reports the upload keystore is backed up and its password is saved in
a password manager. The `.sec` file only decrypts under the Windows account
that created it. On a different computer/account, securely restore the `.p12`
keystore to `$HOME\.android\fridge-ai-upload.p12`; the build script prompts for
the password from the password manager if the DPAPI file is absent or cannot
be decrypted. Never commit, upload, or share the keystore or password.

**Do not generate a new upload key for an app that already exists in Play
Console.** Restore the original key from its secure backup. The setup command
below is only for a brand-new Play app that has never had an upload key:

```powershell
pwsh -File .\android-capacitor\scripts\setup-play-signing.ps1
```

### One-time machine setup

Install Node.js 22+, JDK 17+, and Android Studio with Android SDK Platform 36
and Android SDK Build-Tools. In Android Studio's SDK Manager, install those
components before disconnecting from the internet. Gradle and Android
dependencies may also need to be downloaded on the first build.

Open PowerShell at the repository root and set the SDK location (change it if
Android Studio installed the SDK elsewhere):

```powershell
$env:ANDROID_HOME = "$HOME\AppData\Local\Android\Sdk"
$env:ANDROID_SDK_ROOT = $env:ANDROID_HOME
Test-Path $env:ANDROID_HOME
java -version
```

`Test-Path` should return `True`. Ensure the original upload keystore is at
`$HOME\.android\fridge-ai-upload.p12`. On a new computer, restore it securely;
do not email it or put it in source control.

### Build online, or fully offline if dependencies are cached

The Android app is a Capacitor WebView that loads the production Vercel URL.
Deploy web-only changes to Vercel separately; they are not copied into the AAB.
Build and upload a new AAB when native Android code, Capacitor plugins, or
Android release metadata changes. Deploy web changes before testing the Android
app.

If dependencies are missing, install them while online:

```powershell
Set-Location mobile
npm install
npx expo prebuild --platform android
```

Before each new Play upload, open `mobile/app.json` and increment
`expo.android.versionCode` (and `expo.version`) to a number higher than every version already uploaded to any
Play track, then re-run `npx expo prebuild --platform android`.

> **Windows Note**: If `expo prebuild` regenerates `mobile/android/`, ensure `mobile/android/build.gradle` sets `buildStagingDirectory` to `C:/cx/<module>` and `mobile/android/app/build.gradle` sets `arguments "-DCMAKE_OBJECT_PATH_MAX=230"` + the `FRIDGE_AI_UPLOAD_KEYSTORE` / `FRIDGE_AI_UPLOAD_STORE_PASSWORD` release signing config before running `build-play-bundle.ps1`.

### Publishing OTA Updates (`v1.24.0`+)

For JS/TypeScript or bundled asset changes (without native module or `appVersion` changes) once `v1.24.0` is live:

```powershell
Set-Location mobile
npx eas-cli update --channel production --message "Describe your update"
```

From the repository root, build the signed release bundle:

```powershell
$env:ANDROID_HOME = "$HOME\AppData\Local\Android\Sdk"
$env:ANDROID_SDK_ROOT = $env:ANDROID_HOME
pwsh -File .\mobile\scripts\build-play-bundle.ps1
```

If the JDK, SDK, npm packages, Gradle distribution, and all Android/Gradle
dependencies have already been downloaded on this computer, build without
network access by adding `-Offline`:

```powershell
pwsh -File .\mobile\scripts\build-play-bundle.ps1 -Offline
```

Offline mode cannot fetch missing dependencies. If Gradle reports that a
dependency is unavailable offline, reconnect and run the online build once,
then retry offline. The AAB can be built offline; uploading
it to Play Console requires internet access.

The build script reads the password locally and passes it to Gradle through
temporary process environment variables; it does not put the password on the
command line. It produces:

`mobile/android/app/build/outputs/bundle/release/app-release.aab`

Check that the bundle exists and note its size/time:

```powershell
Get-Item .\mobile\android\app\build\outputs\bundle\release\app-release.aab |
  Select-Object FullName, Length, LastWriteTime
```

Verify the bundle signature with the JDK (it must show `CN=Fridge AI Upload, O=Fridge AI, C=US` and `jar verified`):

```powershell
& "C:\Program Files\Microsoft\jdk-21.0.11.10-hotspot\bin\jarsigner.exe" -verify -verbose -certs .\mobile\android\app\build\outputs\bundle\release\app-release.aab | Select-String -Pattern "jar verified|CN=Fridge AI Upload"
```

## Testing in Expo (Device & Simulator Checklist)

Before building or uploading a release `.aab` (or before publishing an OTA update), test the mobile app in Expo:

```powershell
Set-Location mobile
npx expo start
# Press 'a' for Android emulator/device, or scan the QR code in Expo Go / Dev Client
```

Verify the following end-to-end flows:
1. **Authentication**: Google Sign-In & account modal (`mobile/app/modal.tsx`) sign in cleanly against `https://fridge-inventory-one.vercel.app`.
2. **Bottom Navigation & 3D Icons**: `Kitchen`, `Scan`, and `Recipes` tabs render crisp 3D PNG icons (`AppIcon.tsx`), with glossy 3D `Fridge` and `Pantry` icons across all tabs and modals.
3. **Scan Flow (`Scan` tab)**: Capture or pick a photo in `Auto`, `Fridge`, or `Pantry` mode, review AI-detected items, toggle Fridge/Pantry, and save to inventory.
4. **Inventory (`Kitchen → Available`)**: `Fridge` and `Pantry` sub-tabs display synced items with quantity steppers (`−` / `+`), search, and delete.
5. **7-Day Meal Plan (`Recipes` tab)**: `Sun..Sat` day pills, `Veg` / `Non-Veg` / `Both` diet filters, `Shuffle`, and recipe detail modals load and persist the 7-day plan to `AsyncStorage`.
6. **To Buy Diff (`Kitchen → To Buy`)**: Automatically shows `7-Day Meal Plan Required Items − Active Inventory` split into `Fridge` (with `Need: <qty>`) and `Pantry` (bulk pack sizes), supports checking off bought items, `→ Fridge` / `→ Pantry` moves, custom items, and `Share`.
7. **Alerts (`Kitchen → Alerts`)**: Shows depleted/expired items with `+ Buy` quick-add.

## Upload the AAB in Google Play Console

This part must be done online in the browser; build and keep the artifact
locally until you have internet access.

1. Sign in to [Google Play Console](https://play.google.com/console) and select the existing **Sourashtra Chef** (`com.fridge.ai`) application.
2. Open **Testing > Internal testing** (or **Production** / **Closed testing** depending on your rollout stage). Do not create a second app listing.
3. Click **Create new release** (or **Edit release**), then upload `mobile/android/app/build/outputs/bundle/release/app-release.aab` (currently `v1.24.0`, `versionCode 24`).
4. Wait for Play Console to process the bundle and verify that `versionCode` is accepted and the upload key fingerprint matches `CN=Fridge AI Upload`.
5. Enter release notes (e.g., *Automatic To Buy list from 7-day meal plan minus inventory, glossy 3D icons for Fridge/Pantry/Tabs, and OTA update support*), click **Next / Save**, review warnings, and click **Start rollout**.
6. Confirm the release status in Play Console (**In review** / **Available**). An uploaded draft is not published until rolled out.

For each later release, upload a newly built AAB with a higher `versionCode`.
Google Play rejects a version code already uploaded to any track. Keep the
original upload key; losing it can block future updates unless the Play
Console upload-key reset process is available and completed.

## Remaining Play readiness work

1. **Keep the GitHub repository private.** This project is not intended for
   public source release.
2. Configure Google OAuth client IDs, `AUTH_SESSION_SECRET`, and
   `GOOGLE_ADMIN_EMAILS` in Vercel; configure `ADMIN_SECRET_KEY` only if admin
   features are needed. Verify the
   legacy-data migration and account isolation against the production database
   before public release.
3. Review the in-app privacy policy, deploy it, and confirm its public URL is
   stable and reachable; link that URL from the Play store listing.
4. Verify the existing `com.fridge.ai` Play Console listing and its current
   release/track status.
5. Complete Data safety and other App content declarations based on actual
   data flows, SDK behavior, audience, and access controls.
6. Prepare store listing text, a 512x512 icon, 1024x500 feature graphic, at
   least two screenshots, contact details, and reviewer instructions if needed.
7. Test the internal track on a real Android device, especially camera/gallery,
   authentication, upload, inventory, and navigation.
8. Follow any account-specific testing gate shown by Play Console. Some newer
   personal developer accounts require a closed test with at least 12 testers
   opted in continuously for 14 days before production access.
9. The user reports that an AAB was uploaded to Play Console on October 29,
   2026. Verify which track it is in and whether the release is draft, in
   review, or published. Complete testing and declarations before production.

Play policy requirements and deadlines can change; confirm current requirements
in Play Console and Google's official developer documentation before submission.

## Checks last completed

- **Complete 329 Recipe Catalog**:
  - Restored the full authentic catalog of 329 traditional Sourashtra recipes (36 core hand-curated + 293 community recipes).
  - Purged 100% of non-food items (songs, trailers, movie scenes).
  - Cleaned all dish titles and subtitles (removed clickbait phrases, hashtags, emojis, and video ID codes).
  - Audited recipe content for privacy: strictly zero personal phone numbers, caterer advertisements, or location identifiers.
- **100% Local Culinary Food Photography**:
  - All recipe images are stored locally in `public/images/recipes/` with zero external scraper dependencies, zero generic stock photos (e.g. Unsplash), and **strictly zero human faces, portraits, or selfies**.
  - Smart culinary matcher accurately distributes dishes across authentic presentations (Ounty, Kolkar, Ambat, Pitla, Budith, Losto, Pilchar, Charu, Bhaath, Pongal, Sambar, Bhairi, Appam, Chaino, Koli, Meen, Anda).
- **Original Creator & Channel Attribution**:
  - Transparent creator attribution (`👨‍🍳 Recipe by: {sourceAttribution}`) displayed prominently on every catalog card and recipe modal (`Chef Deena's Kitchen`, `Sugi Cooks`, `Buddy Recipes`, `Hema's Sourashtra Samayal`, `Palkar.org`, `Sou Sou Samayal`, etc.).
  - Direct links to original YouTube videos allow users to watch the creator's video while giving them full credit.
- **Interactive Verification Gallery**:
  - `recipe-gallery.html` and `public/images/recipes/index.html` provide an interactive visual viewer for all 329 recipes with real-time text search, category filter pills, dietary badges, creator credits, and local asset filenames.
- `npm test` passed all 43 unit tests (including mobile `To Buy` 7-day meal plan diff, recipe pairings, pantry categorizations, shopping list deduplication, share text, and Tamil translation coverage).
- `npx tsc --noEmit` passed in both root and `mobile/`.
- `npm run build` succeeded, compiling all Next.js static and dynamic routes cleanly.
- `git diff --check` passed.
- Web UI tested across responsive viewports (Desktop, Galaxy Z Flip 5 412px, 390px, and 320px); zero horizontal overflow.
- Signed release AAB version `1.24.0` (`versionCode 24`) built from `mobile/` with EAS Update OTA enabled (`@kjlokeshkumar/sourashtra-chef`) and signed with `CN=Fridge AI Upload`.
- Verified signature via `jarsigner`: `X.509, CN=Fridge AI Upload, O=Fridge AI, C=US`.
- Verified on live connected Samsung Galaxy Z Flip 5 (`SM-F731U`):
  - Permanent bottom navigation tabs with zero layout flicker or vanishing icons on cold starts.
  - Direct `.ics` calendar file downloads directly to `/sdcard/Download` via `DownloadManager`.
  - Android Print Spooler / "Save as PDF" bridge and offline `.html` meal plan exports.
  - Hardware/gesture back-button navigation in `MainActivity.java` pops active webview history instead of exiting app.

The original checked-in database export may contain user data; keep the
repository private and review its handling before changing repository
visibility.
