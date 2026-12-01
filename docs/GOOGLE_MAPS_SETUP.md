# Google Maps setup (Student 1, UC1 map view)

Status: the code is written and unit-tested with a **fake** map. It has **not** been run with real
Google Maps on an Android phone. Do not describe the map as working until you have done the
verification at the end of this file.

## 1. Why a development build is needed

- The map uses `react-native-maps` (Expo SDK 57 pins **1.27.2**) with the Google provider.
- On Android the Google Maps API key must be written into the app's `AndroidManifest.xml`
  (`com.google.android.geo.API_KEY`) at build time. **Expo Go cannot carry your own key**, so the map
  needs a *development build*: your own APK of this app, with `expo-dev-client` included.
- Everything else (login, browse, menu, "Nearest to you") still works in Expo Go. In Expo Go the
  **Map** button shows "Map not available" because no key is built in. That is intentional.

Impact on teammates: `expo-dev-client` is now installed, so `npx expo start` may default to
"development build" mode. They can press `s` in the terminal to switch to Expo Go (or run
`npx expo start --go`).

## 2. Google Cloud setup (you do this)

1. Open https://console.cloud.google.com and create a project (e.g. `shared-food-order`).
2. Link a **billing account** to the project. Google requires it to enable Maps Platform APIs, even
   though Maps usage has a free allowance. Check the current prices and free usage at
   https://mapsplatform.google.com/pricing/ and set a **budget alert** (Billing > Budgets & alerts).
3. **APIs & Services > Library**: enable
   - **Maps SDK for Android** (required).
   - **Geocoding API** (optional, only for `scripts/geocodeAddresses.js`, see section 7).
   Do **not** enable APIs we do not use (Places, Directions, Maps JavaScript, etc.).
4. **APIs & Services > Credentials > Create credentials > API key**. Create the key for the app.

### Restrictions for the app key (important)

| Restriction | Value |
|---|---|
| Application restriction | **Android apps** |
| Package name | `com.sharedfoodorder.app` (set in `app.json`; if you change it there, change it here) |
| SHA-1 certificate fingerprint | the SHA-1 of the key that **signs the APK you install** (section 4) |
| API restriction | **Restrict key** > **Maps SDK for Android** only |

If the SHA-1 or package name does not match the installed app, the map shows as a grey grid with the
Google logo (or never loads, and the app shows "The map could not be loaded" after 15 seconds).

Create a **separate** key for the Geocoding script (API restriction: Geocoding API only). Never put
that key in the app.

A restricted key can still be extracted from an APK, which is why the restrictions matter. Never post
a key in chat, screenshots, the report or Git. If one leaks, delete it in the console and create a new one.

## 3. Give the app the key (never in source code)

1. Copy `.env.example` to `.env.local` (already git-ignored by `.env*.local`).
2. Set `GOOGLE_MAPS_ANDROID_API_KEY=<your key>`.

`app.config.js` reads that variable at build time and passes it to the `react-native-maps` config
plugin. Only a boolean (`googleMapsConfigured`) reaches the JavaScript code, never the key.
Without the variable the app still builds and the map screen shows a friendly message.

## 4. Find the SHA-1 to put in the key restriction

**Local build (option A below).** After the first build creates `android/app/debug.keystore`:

```powershell
keytool -list -v -keystore android\app\debug.keystore -alias androiddebugkey -storepass android -keypass android | Select-String "SHA1"
```

**EAS cloud build (option B).** Run `npx eas-cli credentials -p android` and read the SHA-1 of the
keystore EAS uses for the build.

You can create the key first, add the restriction after you know the SHA-1, then rebuild only if
the package name changed (restriction changes take effect without rebuilding, but can take a few minutes).

## 5. Build and run on your Android phone

### Option A: local build with USB (this PC already has JDK 21 and an Android SDK folder)

Phone: Settings > About phone > tap *Build number* 7 times; then Developer options > enable
**USB debugging**; connect by USB and accept the prompt on the phone.

```powershell
cd C:\Users\habib\Downloads\Akeela
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
$env:Path += ";$env:ANDROID_HOME\platform-tools"
adb devices                 # your phone must be listed as "device"
npm run android:dev         # = expo run:android: generates android/, builds, installs, starts Metro
```

The first build takes several minutes. Later you only need `npx expo start --dev-client`.
Rebuild (`npm run android:dev`) whenever the key, package name or a native dependency changes.

Note: `expo prebuild` / `expo run:android` may rewrite the `android` and `ios` scripts in
`package.json`. That file is shared. Check it afterwards and restore the original values
(`"android": "expo start --android"`, `"ios": "expo start --ios"`). The `android/` folder is
git-ignored.

### Option B: EAS cloud build (no Android tooling needed)

```powershell
npx eas-cli login
npx eas-cli env:create --name GOOGLE_MAPS_ANDROID_API_KEY --environment development --visibility secret
npx eas-cli build --profile development --platform android
```

(`eas.json` already has a `development` profile that builds an installable APK. The exact
`env:create` options depend on your EAS CLI version; see `npx eas-cli env:create --help`. The
`.env.local` file is not uploaded to EAS, so the key must be stored as an EAS environment variable.)
Open the build link on the phone, install the APK, then run `npx expo start --dev-client` on the PC
and open the app on the phone.

## 6. How to verify on the phone (record the results honestly)

1. Log in, open **Browse**, tap **Map**.
2. Expected: "Loading map…", then a Google map with up to 4 orange markers (the demo points).
3. Pan, pinch-zoom: it must be interactive.
4. Tap a marker: a panel lists the restaurant(s) at that point with the note
   "Approximate area location (demo data)". Tap a card: restaurant details open.
5. Type a search or choose a cuisine: markers update. Switch to **List**: the list still works.
6. Tap **Nearest to you**, allow location: a blue dot and the location button appear on the map
   (unless you are far from Cairo, in which case zoom out or use the location button).
7. Failure checks: turn on airplane mode before opening Map: after about 15 s you should see
   "The map could not be loaded" with **Try again**. Turn it off and retry.
8. If the map is grey: check the key restrictions (package, SHA-1), that *Maps SDK for Android* is
   enabled, that billing is linked, and `adb logcat | findstr /i "Google Maps Authorization"`.

## 7. Geocoding investigation (real restaurant coordinates)

The seven restaurants are fictional, so no coordinate is a "real restaurant location".
Current data: district-level **demo** coordinates, labelled `locationSource: 'demo-district'`,
shown as "~" distances and "Approximate area location (demo data)" in the UI.

`scripts/geocodeAddresses.js` asks the Geocoding API where each *address* is and writes a review
report to `docs/geocoding-report.json`. It never edits `mockData.js`.

```powershell
node --no-warnings scripts\geocodeAddresses.js --dry-run      # no key needed, prints the 7 requests
$env:GOOGLE_GEOCODING_API_KEY = "<geocoding key>"
node --no-warnings scripts\geocodeAddresses.js                # makes 7 requests, writes the report
```

It has been run in `--dry-run` mode only (no key was available). What the real run would show is
not known yet. Expectation (unverified): the addresses are partial (a street, a mall name, an area),
so many results will likely be street or area level (`GEOMETRIC_CENTER` / `APPROXIMATE`) rather than
exact (`ROOFTOP`). Even an exact result would be the location of an *address*, not proof that a
restaurant exists there.

Options (your decision, not applied automatically):
1. Keep the labelled demo coordinates (current; honest and sufficient for a demo).
2. Run the script, review the report, and adopt only results you accept, marking them
   `locationSource: 'geocoded'` (still approximate for fictional venues).
3. Choose real places by hand in Google Maps and enter their coordinates yourself.
4. With real restaurant data later, store coordinates from the data source.
