# AI Engineering Log – Student 1 (UC1 Browse Restaurants, UC2 View Menu)

Tool: Claude Code (model: Claude Sonnet 5.5). Entries record what actually happened.
Generated code is stored in the files listed; paste the final code from those files into the report.

> TODO (student): the prompts for Entries 1 and 2 must be pasted **verbatim** from your own
> chat history. The assistant summarises them here but a summary is not the exact prompt.

---

## Entry 1 – Project inspection and Phase 2 plan

**Prompt:** Master brief "PHASE 2 IMPLEMENTATION – STUDENT 1 (UC1 & UC2)": inspect the project,
do not modify code, report architecture, UC1/UC2 status, missing requirements, plan and files.
*(Paste full text here.)*

**Output:** No code. Report stating: Expo SDK 57 / React Native 0.86, JavaScript, custom stack
navigation in `App.jsx`, Screen -> Repository -> Mock data pattern, no backend, no tests.
UC1 about 60% done and UC2 about 65% done. Missing: loading/error states, validation, invalid-ID
handling in MenuScreen, Google API, device feature, tests. Seven-step plan and five open decisions.

**Critical analysis & adaptation:** The assistant read these files: `App.jsx`, `package.json`,
`app.json`, `restaurantRepository.js`, `mockData.js`, `BrowseRestaurantsScreen.jsx`,
`RestaurantDetailsScreen.jsx`, `MenuScreen.jsx`, `RestaurantCard.jsx`, `MenuItemRow.jsx`,
`EmptyState.jsx`, `SearchBar.jsx`, `FoodDetailsModal.jsx`, `groupRepository.js`, `validation.js`,
`images.js`, `format.js`, `.gitignore`. I answered the five decisions: keep mock data (but
swappable), Google Maps SDK via react-native-maps, Android phone, I create the key later, no
food images. Gap to verify myself: the "60% / 65%" figures are the assistant's estimate, not a
measurement.

**Rationale:** A full codebase review across ~45 files is slow by hand; AI summarised it so I
could decide on scope. I confirmed the findings against the files.

---

## Entry 2 – Step 0 and Step 1: tooling, async repository, validation, errors

**Prompt:** Approved decisions (mock data kept, must be replaceable by a real backend without
rewriting screens; no Firebase/DB/backend; Option A Google Maps; Android phone; no hardcoded key;
skip food images; preserve existing exports and signatures). Asked to install dependencies,
confirm the app runs, configure testing, implement the async repository layer, add validation
and error utilities, then stop and wait for review. *(Paste full text here.)*

**Output (files, see them for complete code):**
- `src/utils/errors.js` (new): error codes, user messages, `ok`/`fail` Result helpers, `toError`, `isRetryable`, `sourceError`.
- `src/utils/validation.js` (added functions only): `validateSearchQuery`, `normalizeSearchQuery`, `validateProviderId`, `isValidProvider`, `isValidMenuItem`.
- `src/data/mockDataSource.js` (new): async mock data source with configurable latency.
- `src/repositories/restaurantRepository.js` (added): `fetchRestaurants`, `fetchRestaurantById`, `fetchMenu`, `fetchCuisines`, `setDataSource`, `resetDataSource`; `getMenuSections` now shares an internal `buildSections` helper.
- `jest.config.js` (new), `package.json` (`test` script and dev dependencies).
- `__tests__/dataLayer.verify.test.js` (new): 10 verification checks (not one of the three official tests).

**Critical analysis & adaptation:** *(Fill in your own review.)* Facts from the session:
the first draft was kept as written and no code was changed after testing. Verification run:
`npm test` -> 1 suite, 10 tests passed; `npx expo export --platform android` bundled successfully
before and after the changes. `npx expo-doctor` reported 3 pre-existing patch-version mismatches
(expo, react-native-reanimated, react-native-worklets), which were not changed.
The app was NOT yet launched on a phone/emulator; a bundle compiling is not the same as running.

**Rationale:** Boilerplate-heavy, pattern-based work (Result type, validation, test scaffolding)
where AI saves time; the architecture decision (data-source injection) was reviewed by me.

---

## Entry 3 – Step 2: UC1 Browse Restaurants screen

**Prompt:** Approved Step 1 and asked for Step 2: loading state, error state with Retry, empty
state, search validation and sanitization, debounced search, proper clearing, keep cuisine filters,
result count, restaurant cards and navigation, prevent race conditions, handle unexpected
repository errors; keep Phase 1 design and theme.js; reusable loading/error components; no new
dependencies; then run the 10 existing checks, add screen tests (loading, success, empty, error,
Retry, search+cuisine, navigation), export the Android bundle, and stop before UC2.
*(Paste full text here.)*

**Output (files, see them for complete code):**
- `src/hooks/useDebouncedValue.js` (new): 300 ms debounce; empty values apply immediately.
- `src/hooks/useAsyncData.js` (new): runs a Result-returning loader, ignores stale responses (request id), ignores results after unmount, turns rejected promises into an UNKNOWN error, keeps previous data while reloading.
- `src/components/LoadingState.jsx`, `src/components/ErrorState.jsx` (new, reusable, theme.js only).
- `src/screens/BrowseRestaurantsScreen.jsx` (rewritten body, same props, same layout).
- `src/components/SearchBar.jsx`: added optional `maxLength` prop (shared file; backwards compatible, other callers unaffected).
- `__tests__/BrowseRestaurantsScreen.test.jsx` (new): 10 screen tests.

**Critical analysis & adaptation:** *(Fill in your own review.)* Facts from the session:
- Testing Library 14 `render` and `fireEvent` are async; tests use `await`.
- All 20 tests passed on the first run, so I did a mutation check: I removed the stale-response guard in `useAsyncData`. The race-condition test then failed (1 failed, 9 passed); I restored the guard and all tests passed again. This shows that test really detects the bug.
- Design choice to review: the search text is limited to 50 characters at the input (`maxLength`), so the inline validation message in the screen is a defensive fallback that normal typing cannot reach.
- Cuisine chips load separately; if they fail the list still works (only the "All" chip shows).
- Not yet verified: appearance and behaviour on the real Android phone.

**Verification results (actual):**
- `npm test`: 2 suites, 20 tests passed (10 data-layer checks + 10 screen tests).
- `npx expo export --platform android`: succeeded.

**Rationale:** Async state handling with race conditions is easy to get subtly wrong; AI produced
the hook and tests quickly, and I verified the key behaviour with the mutation check.

---

## Entry 4 – Step 3: UC2 View Menu (MenuScreen, RestaurantDetailsScreen)

**Prompt:** Approved Step 2 and asked for Step 3: MenuScreen fetching through the async repository
with loading, correct restaurant name, categories, names/descriptions/prices, existing SectionList and
FoodDetailsModal kept, empty menu handled; fix the invalid-restaurant bug completely (undefined, null,
empty, invalid, non-existent IDs must never look orderable); reuse LoadingState/ErrorState with working
Retry and no raw errors; validate menu items (IDs, restaurant association, names, prices, negative/NaN,
unavailable) using existing utilities and keep piaster formatting; integrate RestaurantDetailsScreen
minimally; do not touch other students' features; tests for 10 listed areas; run all tests; export the
Android bundle; update this log; no GPS/Maps yet; stop afterwards. *(Paste full text here.)*

**Output (files, see them for complete code):**
- `src/components/RestaurantLoadError.jsx` (new): invalid ID -> "Invalid restaurant"; unknown -> "Restaurant not found" (no Retry); other errors -> ErrorState with Retry.
- `src/screens/MenuScreen.jsx` (modified): uses `fetchMenu` via `useAsyncData`; `restaurantAvailable = Boolean(provider?.isAvailable)` so nothing is orderable unless a restaurant loaded and is available; menu data is only used if its provider id matches the requested id; loading / error / not-found / empty states.
- `src/screens/RestaurantDetailsScreen.jsx` (modified): loads provider + items with `fetchMenu`; loading and error/not-found states; same layout and props.
- `__tests__/MenuScreen.test.jsx` (new): 21 test cases (counting parameterised cases).
- No change to `restaurantRepository.js` this step; item validation (id, name, price, restaurant) was already done in Step 1 (`isValidMenuItem`, filter by provider id).

**Critical analysis & adaptation:** *(Fill in your own review.)* Facts from the session:
- The old bug: `restaurantAvailable = provider ? provider.isAvailable : true` made an unknown restaurant "available". It is replaced by a default of `false`.
- First test run: 40 passed, 1 failed. The failure was a flaw in my test, not the app: `await render` already flushed an instantly failing mock, so the loading state could not be observed. I rewrote that test to hold the request open, check "Loading restaurant…", then reject. No app code was changed for it.
- Mutation check: I removed the "restaurant not found" check in `fetchMenu` (so an unknown ID returned an empty available menu); 3 tests failed. I restored the file and all tests passed again.
- Indentation of the `SectionList` block in `MenuScreen.jsx` is not re-indented after wrapping it in `{menu && (...)}` (cosmetic only).
- Not yet verified: behaviour on the real Android phone.

**Verification results (actual):**
- `npm test`: 3 suites, 41 tests passed (10 data layer + 10 UC1 screen + 21 UC2).
- `npx expo export --platform android`: succeeded.
- All previous repository exports still present (checked by listing `export` lines); `App.jsx` and other students' files were not modified.

**Rationale:** The invalid-ID bug and many state combinations make this error-prone; AI generated
the state handling and a broad test matrix quickly, and I checked it with a mutation test.

---

## Entry 5 – Step 4: Device GPS feature, "Nearest to you" (UC1)

**Prompt:** Approved Step 3 and asked for Step 4: a "Find Restaurants Near Me" feature inside Browse
Restaurants using expo-location (installed with `npx expo install`, SDK 57); foreground permission only,
no background location, no automatic access; handle granted/denied/services-off/failure/loading;
Haversine distance; "Nearest to you" sort that works with search and cuisine filters; restaurants without
coordinates must not crash; check mockData for reliable coordinates and do NOT invent coordinates presented
as real (explain options, label demo values); reusable `src/services/locationService.js`; keep Phase 1 UI;
tests (permission granted/denied, services off, coordinates, distance, sorting, missing coordinates,
filters + sorting, GPS errors) with mocked location, not confused with device verification; explain
app.json, Android permissions, Expo Go vs dev build, commands and how to verify on the phone; update this
log; run all tests and export the bundle. The prompt was cut off after "Any" in section 11.
*(Paste full text here.)*

**Output (files, see them for complete code):**
- `src/services/locationService.js` (new): `requestLocationPermission`, `getCurrentCoordinates` (permission, services check, 15 s timeout, coordinate validation; returns a Result, never throws).
- `src/utils/geo.js` (new): `haversineKm`, `isValidCoordinate`, `withDistances` (sort, missing coordinates last), `formatDistance`.
- `src/hooks/useUserLocation.js` (new): location state, in-flight guard, only runs on `locate()`.
- `src/utils/errors.js` (added): LOCATION_PERMISSION_DENIED / _BLOCKED, LOCATION_SERVICES_DISABLED, LOCATION_UNAVAILABLE and messages.
- `src/data/mockData.js` (added fields only): `latitude`, `longitude`, `locationSource: 'demo-district'` on each restaurant.
- `src/screens/BrowseRestaurantsScreen.jsx`, `src/components/RestaurantCard.jsx` (optional `distanceLabel` prop): UI.
- `app.json`: `expo-location` plugin and Android permissions (fine and coarse, foreground only).
- `package.json`: `expo-location ~57.0.24`.
- Tests: `__tests__/geo.test.js`, `__tests__/locationService.test.js`, `__tests__/BrowseNearest.test.jsx`.

**Critical analysis & adaptation:** *(Fill in your own review.)* Facts from the session:
- `mockData.js` had NO coordinates (only text addresses) and the restaurants are fictional. The assistant did not use real or random coordinates; it added district-level DEMO coordinates (approximate centres of New Cairo, Madinaty, El Sherouk and the Lotus area, rounded to 2 decimals), labelled `locationSource: 'demo-district'`, shown in the UI as "~distance" with a note that distances are approximate. These values come from the assistant's general knowledge, not a map lookup, so verify or replace them. Restaurants in the same district share identical coordinates.
- First full run: 70 of 72 passed. (1) My test helper's default parameter turned `pos: undefined` into a valid position, so I fixed the test (`pos: null`). (2) The "Nearest to you" press handler returned a promise, and Testing Library awaited it, hanging when the location never resolved; I changed the handlers to not return the promise. This is a small improvement in the app code too.
- Mutation checks: removing `useMemo` made the "not recalculated" test fail (1 failed); reversing the sort made 7 tests fail. Code was restored and all tests passed again.
- IMPORTANT: location is mocked in Jest. The GPS feature has NOT been verified on a real phone yet.

**Verification results (actual):**
- `npx jest`: 6 suites, 72 tests passed (41 earlier + 9 geo + 10 location service + 12 Nearest-screen tests).
- `npx expo export --platform android`: succeeded.
- `npx expo config` resolves the plugin and the permissions ACCESS_FINE/COARSE_LOCATION.
- `npx expo-doctor`: same 3 pre-existing patch mismatches; `expo-location` not flagged.
- Real-device test: NOT done yet (to be recorded after the student runs it).

**Rationale:** Permission flows have many branches (granted, denied, blocked, services off, timeout)
that are tedious to enumerate; AI produced the service and a full branch matrix of tests. I decided
the data policy (demo coordinates must be labelled) and I will verify the real behaviour on my phone.

---

## Entry 6 – Step 5: Google Maps (react-native-maps) in Browse Restaurants

**Prompt:** Approved Step 4 at implementation/automated-test level; keep demo coordinates clearly
labelled as approximate. Prepare Step 5: an interactive Google Map (react-native-maps, Google provider,
Android) with restaurant markers, restaurant info on marker selection, integration with UC1, the user's
location when permission is granted, list/map navigation, handling of restaurants without coordinates,
existing list/search kept, secure API key configuration, map loading and API error handling. Before
coding: inspect Expo config, check react-native-maps compatibility with SDK 57, say whether a development
build is needed, list the required Google Cloud APIs, explain key restrictions, give setup instructions
before a key is needed. No invented credentials; don't touch other students' features; don't claim the map
works until tested on Android; investigate geocoding without silently replacing data; run all tests, add
map tests, update this log. *(Paste full text here.)*

**Output (files, see them for complete code):**
- `app.config.js` (new): extends `app.json`; reads `GOOGLE_MAPS_ANDROID_API_KEY` from the environment, passes it to the `react-native-maps` plugin, exposes only the boolean `extra.googleMapsConfigured`.
- `app.json` (added `android.package: com.sharedfoodorder.app`), `eas.json` (new, development APK profile), `.env.example` (new, no values).
- `package.json`: `react-native-maps 1.27.2`, `expo-dev-client ~57.0.22`, `expo-constants ~57.0.25` (all via `npx expo install`); new script `android:dev`.
- `src/services/mapsConfig.js` (new): `isGoogleMapsConfigured()`, lazy and safe `loadMapsModule()`.
- `src/components/RestaurantMap.jsx` (new): markers grouped by identical coordinates, selection panel, approximate-location note, notice for restaurants without coordinates, loading overlay, 15 s load timeout with Retry, missing-key and missing-module fallback.
- `src/utils/geo.js` (added `groupByLocation`, `getDistanceLabel`), `src/services/locationService.js` (added `hasLocationPermission`, no prompt).
- `src/screens/BrowseRestaurantsScreen.jsx`: List / Map toggle sharing the same filters and sorting.
- `src/utils/geocoding.js` + `scripts/geocodeAddresses.js` (new): optional review-only geocoding tool; it never edits `mockData.js`.
- `docs/GOOGLE_MAPS_SETUP.md` (new): APIs, key restrictions, build and verification steps.
- Tests: `__tests__/mapHelpers.test.js` (8), `RestaurantMap.test.jsx` (14), `BrowseMap.test.jsx` (9).

**Critical analysis & adaptation:** *(Fill in your own review.)* Facts from the session:
- A development build is required for the Google Maps key on Android; Expo Go cannot carry it.
- The assistant found by running `expo prebuild` (with a dummy value, not a real key) that the key reaches `com.google.android.geo.API_KEY`, only FINE/COARSE foreground permissions are present, and the application id is `com.sharedfoodorder.app`. That same command also rewrote the shared `package.json` scripts (`android`, `ios`) to `expo run:*`; the assistant noticed it through a file-hash comparison, restored the original scripts and added a separate `android:dev` script. The generated `android/` folder was deleted.
- First run of the new map tests: 10 of 22 failed. Cause: my tests called `act()` without `await`; Testing Library 14's `act` is async, so overlapping act scopes broke later tests. Fixed in the tests only.
- Mutation checks: removing the missing-key guard made 3 tests fail; making the load timeout never raise an error made 1 fail. Code restored; all tests passed again.
- The first attempt to write the test files through a shell heredoc failed with a quoting error; the files were then written with the file-writing tool (no code was affected).
- Geocoding: only `--dry-run` was executed (no key). Nothing was geocoded, so any statement about geocoding quality is an expectation, not a result.
- `expo-dev-client` may make `npx expo start` default to development-build mode for teammates; documented in the setup guide.
- IMPORTANT: Google Maps has NOT been run on a phone. Jest uses a fake map module.

**Verification results (actual):**
- `npx jest`: 9 suites, 103 tests passed (72 earlier + 8 + 14 + 9).
- `npx expo export --platform android`: succeeded (lazy `react-native-maps` import bundles).
- `npx expo prebuild --platform android --no-install` with a dummy key value: manifest contained the meta-data entry, correct permissions and application id (then removed).
- `npx expo-doctor`: same 3 pre-existing patch mismatches.
- `node scripts/geocodeAddresses.js --dry-run`: listed 7 requests; without a key and without `--dry-run` it refuses to run.
- Real-device test of the map: NOT done yet.

**Rationale:** The config plumbing (key injection, plugin options, build profiles) is easy to get wrong
and hard to find in the docs; AI inspected the plugin source and produced the wiring and tests. I will
create the key, build the app and verify the map on my phone myself.

---

## Entry 7 – GPS "nothing happens" diagnostic instrumentation

**Prompt:** After testing "Nearest to you" on a physical Android phone in Expo Go (permission already
granted, nothing visible happened), asked the assistant to diagnose the root cause by tracing the whole
flow (press -> screen handler -> hook -> service -> expo-location -> state -> sorting -> labels), adding
temporary diagnostic logs if needed, without rewriting the feature, and to report before fixing. *(Paste full text here.)*

**Output:** No behaviour change. Static review found no logic defect (expo-location is bundled in Expo Go;
`Location.Accuracy` is exported). Temporary `[GPS-DIAG]` logs were added (marked `// TEMP-DIAG`) in
`src/utils/diag.js` (new), the Browse screen, `useUserLocation.js` and `locationService.js`. Noted a real
weakness: only `getCurrentPositionAsync` has a timeout, not the permission/services calls.

**Critical analysis & adaptation:** *(Fill in your own review.)* The student later reported that the logs
showed Android Location Services were disabled even though Expo Go had permission. The assistant did NOT
see that log output in the conversation; this is the student's report. Open point: with services off the
service should return LOCATION_SERVICES_DISABLED and the screen should show a red message, yet the
original report said nothing appeared. Still to verify on the device after enabling Location Services.
The diagnostic logs must stay until GPS is verified on the phone, then be removed.

**Rationale:** Runtime native behaviour cannot be observed from code or mocked tests; instrumentation
was the honest way to locate the stopping point.

---

## Entry 8 – MVVM architecture audit, Git investigation and migration proposal

**Prompt:** Professor feedback (Phase 1): MVVM described but not implemented; architecture is the
foundation of Phase 2; monolith risk. Asked for an audit of Student 1's four screens, then (after
decisions on GPS, repository, App.jsx, scope, Git) a detailed migration proposal without modifying code.
*(Paste full text here.)*

**Output:** Audit: layered but not MVVM (business logic inside the screens, no Model layer, no
ViewModels, `RestaurantMap` view holding logic, repository partly bypassing its data source, UI constant
imported by the repository, App.jsx monolithic). Proposal: `models/` (Restaurant, MenuItem, Cuisine,
Coordinates), `viewmodels/` (Home, Browse, Details, Menu), pure-View `RestaurantMap`, architecture test,
6 migration stages, App.jsx and sync repository API untouched.

**Critical analysis & adaptation:** *(Fill in your own review.)* Facts: the Git investigation was
read-only (no fetch, commit, init or branch change). The working folder is an extracted zip, not a clone.
Two GitHub remotes with older `.js`-based Phase 1 layouts were found; which repository/branch is
authoritative for Phase 2 is UNRESOLVED and the student is confirming with teammates. No Git operation
has been performed. Student decisions: approve editing the 14 RestaurantMap tests, Home loading states,
and an automated architecture test.

**Rationale:** An audit against explicit criteria before refactoring avoids creating folders without
real separation of concerns.

---

## Entry 9 – MVVM Stage 1: Models and repository integration

**Prompt:** Authorised the six migration stages, starting with Stage 1 (Models and repository
integration), with restrictions: do not modify App.jsx or other students' code, keep sync repository
functions and signatures unchanged, no duplicated validation, keep diagnostic logs, run the full suite
after every stage and the Android bundle export after every significant stage, never report mocked
tests as device verification, no Git operations. *(Paste full text here.)*

**Output (files, see them for complete code):**
- New: `src/models/Coordinates.js`, `Restaurant.js`, `MenuItem.js`, `Cuisine.js`.
- Modified: `src/repositories/restaurantRepository.js` (async functions now return Models; new `fetchFeaturedRestaurants`; private `buildSections` replaced by the model's `groupMenuItemsIntoSections`, imported under the same local name so the sync `getMenuSections` text is unchanged), `src/utils/validation.js` and `src/utils/geo.js` (their validators are now re-exports of the model functions).
- New tests: `__tests__/models.test.js` (14), `__tests__/repositoryModels.test.js` (9). New doc: `docs/TEST_BASELINE.md`.

**Critical analysis & adaptation:** *(Fill in your own review.)* Facts from the session:
- Baseline recorded first: 9 suites, 103 tests, all passing.
- The sync functions `getProviders` to `isMenuItemOrderable` and `getMenuSections` were diffed against a pre-change copy and are identical; a new test asserts `getProviders()` still returns the same array object as the mock data.
- `fetchCuisines` still returns `image` for now (marked in a code comment): removing it before the Browse and Home Views look up artwork themselves would have changed the UI in between. It is scheduled for Stages 4-5.
- The model now defaults a missing menu item category to "Other" (the modal called `category.toUpperCase()`, which would have crashed on a missing category) and treats `isAvailable` strictly as `=== true`.
- `fetchMenu` keeps its result key `provider` (existing contract and tests) although the model is named Restaurant.
- Mutation checks (broken on purpose, then restored byte-identical): model keeps invalid coordinates -> 2 failed; model stops validating prices -> 3 failed; sync `getProviders` returns a copy -> 1 failed.
- The 103 baseline tests were not edited.

**Verification results (actual):**
- `npx jest`: 11 suites, 126 tests passed (103 baseline + 23 new).
- `npx expo export --platform android`: succeeded.
- Not device-verified: this stage changes data-layer code only; nothing was run on the phone.

**Rationale:** Models and validation are mechanical, rule-based code where AI saves time; the layering
decisions (what belongs in a model versus the repository) were reviewed by me.

---

## Entry 10 – MVVM Stage 2: Menu ViewModel and MenuScreen as a View (UC2)

**Prompt:** Approved Stage 1 and authorised Stage 2: create `src/viewmodels/useMenuViewModel.js` and
refactor `src/screens/MenuScreen.jsx`. The ViewModel must own fetching, loading/success/error, invalid and
not-found restaurants, sections, selected item and modal state, availability and orderability, Retry, and
Add to Cart / Back / View Cart coordination, using the existing MenuItem and Restaurant models without
duplicating rules. The View must only render and forward actions and must not import repositories,
services, data sources or validation utilities. Preserve props, callbacks, FoodDetailsModal behaviour,
SectionList design, theme, price formatting, cart integration; keep the 21 UC2 tests; add separate
ViewModel tests; run the full suite and the Android bundle; inspect MenuScreen imports; update the
docs; do not touch App.jsx, other students' files or Git. *(Paste full text here.)*

**Output (files, see them for complete code):**
- New: `src/viewmodels/useMenuViewModel.js` (returns `{ state, actions }`), `__tests__/useMenuViewModel.test.jsx` (22 tests).
- Modified: `src/screens/MenuScreen.jsx` (now a View; props unchanged), `src/components/FoodDetailsModal.jsx` (gets an `orderable` prop instead of re-deriving the rule), `src/models/Restaurant.js` (`isRestaurantOrderable`), `src/models/MenuItem.js` (`isItemOrderable`), `__tests__/models.test.js` (+2 tests), `docs/TEST_BASELINE.md`.

**Critical analysis & adaptation:** *(Fill in your own review.)* Facts from the session:
- The "can this be ordered" rule existed in three places on my side (MenuScreen, FoodDetailsModal, and the legacy sync `isMenuItemOrderable`) plus a copy in `App.jsx` (Student 3's `addToCart`). I centralised my side in the models; the sync repository function and `App.jsx` were deliberately left untouched, so the rule still exists there as separate copies.
- `FoodDetailsModal` and `MenuItemRow` are used only by MenuScreen, so changing the modal was inside Student 1's scope. The modal's default is now "not orderable", the safe direction.
- The ViewModel looks the selected item up in the loaded menu (by id) instead of trusting an object from the View, and the row still shows unavailable items disabled.
- All 126 earlier tests passed unchanged right after the refactor, including the 21 UC2 screen tests.
- My first ViewModel test run had 1 failure: a test helper's default parameter turned an explicit `undefined` restaurant id into a valid one (test bug). After fixing it, the suite was unstable (failed about 2 of 3 runs): a second hook created in one test was never awaited, kept loading after the test ended and called the data source installed by the next test (test bug, not an app bug). I made that test wait for the hook; the suite then passed 8 consecutive runs and the full suite passed 3 consecutive runs.
- Mutation checks (broken on purpose, then restored byte-identical): orderability ignored -> 1 failed; unavailable items openable -> 1 failed; foreign data trusted -> 1 failed; `restaurantAvailable` always true -> 9 failed.
- Not device-verified: the refactored Menu screen has only been exercised by Jest and a successful bundle export, not on the phone.

**Verification results (actual):**
- `npx jest`: 12 suites, 150 tests passed (103 baseline + 47 new), repeated 3 times.
- `npx expo export --platform android`: succeeded.
- Import inspection: `MenuScreen.jsx` imports no repository/service/data/util/model/hook modules; `useMenuViewModel.js` has no UI imports.
- `restaurantRepository.js` is byte-identical to its Stage 1 version; `App.jsx`, `MenuItemRow.jsx` and `groupRepository.js` are unmodified.

**Rationale:** Moving logic between layers is repetitive and easy to get subtly wrong (for example,
orderability for invalid restaurants); AI produced the ViewModel and a wide test matrix, and the
mutation checks plus the unchanged screen tests were my evidence that behaviour was preserved.

---

## Entry 11 – MVVM Stage 3: Restaurant Details ViewModel and View

**Prompt:** Approved Stage 2 and authorised Stage 3: create `src/viewmodels/useRestaurantDetailsViewModel.js`
and refactor `src/screens/RestaurantDetailsScreen.jsx` into a pure View. The ViewModel must own fetching of
the restaurant and menu summary, loading/success/error, invalid and not-found restaurants, stale-data
protection when the restaurant id changes, info rows and summary calculations, and Retry / Back / View Menu;
return `{ state, actions }`; use existing repository and model functions; no React Native imports; no
duplicated rules. The View keeps the same props, callbacks, UI and theme and imports no repositories,
services, data sources, validation or business logic. Keep the existing Details tests, add ViewModel tests
(including that changing ids cannot expose the previous restaurant), run the full suite, investigate any
intermittent failure, do mutation checks, export the bundle, check imports and protected files, update the
docs; no Stage 4, no Git. *(Paste full text here.)*

**Output (files, see them for complete code):**
- New: `src/viewmodels/useRestaurantDetailsViewModel.js`, `__tests__/useRestaurantDetailsViewModel.test.jsx` (21), `__tests__/useAsyncData.test.jsx` (5).
- Modified: `src/screens/RestaurantDetailsScreen.jsx` (now a View; props unchanged), `src/hooks/useAsyncData.js` (additive `isFor`), `src/viewmodels/useMenuViewModel.js` (uses `isFor`), `src/repositories/restaurantRepository.js` (async API: a source that returns a different restaurant than requested is `INVALID_DATA`), `src/models/MenuItem.js` (`summarizeMenu`), `__tests__/useMenuViewModel.test.jsx` (+1), `__tests__/repositoryModels.test.js` (+1), `docs/TEST_BASELINE.md`.

**Critical analysis & adaptation:** *(Fill in your own review.)* Facts from the session:
- The old Details screen had NO protection against a changed `providerId` (it rendered `data.provider` unchecked), so stale-data protection is new behaviour, not moved code.
- My first approach added a model function `matchesRestaurantId` and used it in both ViewModels. A strict test that records every render then showed that the previous id's ERROR was still shown for one render after the id changed. The root cause was in the shared `useAsyncData` hook, and the Stage 2 Menu ViewModel had the same flaw. I fixed it in the hook (additively) and in both ViewModels.
- After that fix two guards overlapped (`isFor` and `matchesRestaurantId`). I removed the model function and moved the remaining case (a data source answering with a different restaurant) into the repository as an `INVALID_DATA` error, which also avoids an endless spinner. This is a small change to the async repository API; the sync functions were diffed one by one against the Stage 1 copy and are identical.
- All 150 earlier tests (including the 4 Restaurant Details screen tests) passed unchanged against the new View, before and after these fixes.
- The Details screen still loads the restaurant together with its menu (needed for the summary), so a failing menu request makes the whole screen show an error. This preserves the old behaviour.
- No flaky test this time: the full suite passed 3 consecutive runs and each new suite passed 6 consecutive runs alone (the Stage 2 flakiness lesson was applied: every hook is awaited and each test records its renders).
- Mutation checks (broken on purpose, then restored byte-identical): stale error guard removed -> 1 failed; stale data guard -> 2; summary counts everything -> 5; read-only always false -> 8; View Menu before load -> 6; repository integrity check removed -> 2; `isFor` always true -> 8.
- Not device-verified: the refactored screen has only been exercised by Jest and a successful bundle export.

**Verification results (actual):**
- `npx jest`: 14 suites, 178 tests passed (103 baseline + 75 new).
- `npx expo export --platform android`: succeeded.
- Import inspection: `RestaurantDetailsScreen.jsx` has no repository/service/data/util/model/hook imports; the ViewModels have no UI imports.
- Sync repository functions: identical to the Stage 1 copy (8 of 8 compared). `App.jsx`, `HomeScreen.jsx` and other students' files keep their original timestamps.

**Rationale:** Stale-state bugs are easy to miss because the final state looks correct; writing tests that
record every render exposed the problem. AI produced the ViewModel and test matrix quickly; I reviewed the
design choices (where the guard belongs, removing the duplicate rule).

---

## Entry 12 – MVVM Stage 4: Browse ViewModel, Browse View and pure RestaurantMap

**Prompt:** Approved Stage 3 and authorised Stage 4, the largest stage: create
`useBrowseRestaurantsViewModel` (search + validation + debounce, cuisine filters, restaurant data with
loading/ready/error and stale protection, GPS/nearest with permission and services errors, retry, open
settings, distances, missing/approximate coordinates, List/Map mode, marker grouping, map selection,
user-location marker, map availability, navigation) and keep the existing GPS diagnostics exactly when
moving them; make `BrowseRestaurantsScreen` and `RestaurantMap` pure Views (a small `useMapLoadState`
hook allowed); rewrite the 14 RestaurantMap tests only as needed; add ViewModel tests covering the listed
areas; test stale data and errors across intermediate renders; run the suites independently more than
once and the full suite at least three times; mutation checks restored byte-identically; keep the
architecture boundaries; do not touch App.jsx, HomeScreen, groupRepository or other students' files or the
sync repository API; no Git; stop before Stage 5. *(Paste full text here.)*

**Output (files, see them for complete code):**
- New: `src/viewmodels/useBrowseRestaurantsViewModel.js`, `src/hooks/useMapLoadState.js`, `src/services/deviceSettings.js`, `__tests__/useBrowseRestaurantsViewModel.test.jsx` (53), `__tests__/useMapLoadState.test.jsx` (6).
- Modified: `src/screens/BrowseRestaurantsScreen.jsx` (pure View, props unchanged), `src/components/RestaurantMap.jsx` (pure View, props-only), `__tests__/RestaurantMap.test.jsx` (14 -> 17 tests), `docs/TEST_BASELINE.md`.

**Critical analysis & adaptation:** *(Fill in your own review.)* Facts from the session:
- The ViewModel owns everything the screen used to compute. The Browse View now only renders and forwards actions; the map View receives groups, selection, availability and the maps module as props and keeps only the widget's load lifecycle (`useMapLoadState`) and the camera fit.
- `Linking.openSettings` could not stay in the ViewModel (no react-native imports there) and could not move into `locationService` (the unedited `BrowseNearest` test mocks that module and spies on `Linking`). A tiny `deviceSettings` service solves both.
- Design choices to review: cuisine names only travel through the ViewModel (artwork is looked up by the View); the map receives the maps module as a prop; one new behaviour: an error from the previous search/filter is no longer shown for the new one (the same flaw found in Stage 3), using the existing `isFor`.
- The unedited 31 Browse screen tests passed on the first run after the refactor; the 14 map tests were rewritten (approved) with a documented mapping (see `docs/TEST_BASELINE.md`).
- Problems found in my own work: the `useMapLoadState` timer-cleanup test counted timers and failed deterministically (the test library schedules its own timers), so I changed it to capture our timer's id and assert that exactly that timer is cleared on unmount; the first mutation run lost its output to a Windows encoding error in my harness (files were restored; the final suite was green) and was repeated with a fixed harness.
- Mutation results: 15 of 16 mutations were caught first time. One survivor was a redundant line (clear selection on view switch) which I removed; one was an equivalent mutant (the ViewModel's and `useUserLocation`'s identical double-tap guards), proven protected by removing both (2 failed). All files were restored byte-identically.
- Correction: earlier reports said there were 22 `TEMP-DIAG` lines; the real number was 17 (my search pattern matched the screens folder twice). It is 17 now. The diagnostics were moved with identical text and a test asserts their order and arguments.
- NOT device-verified: GPS (the student's earlier diagnostic logs reportedly showed Android Location Services were disabled; GPS must be re-tested with Location Services on), Google Maps rendering, the blue dot, the 15 s timeout path and the refactored Browse screen on the phone. All tests mock GPS and use a fake map module.

**Verification results (actual):**
- `npx jest`: 16 suites, 240 tests passed (3 consecutive full runs; six runs each of the new/rewritten suites alone).
- `npx expo export --platform android`: succeeded.
- Import checks: Browse View, Browse ViewModel, RestaurantMap, models and repository respect the boundaries (no forbidden imports found).
- Protected files (App.jsx, HomeScreen.jsx, groupRepository.js, students 2-4 screens, mockAuth, TabBar, MenuItemRow) unchanged since extraction; sync repository functions identical; `restaurantRepository.js` byte-identical to Stage 3.

**Rationale:** Moving a large, stateful screen into a ViewModel is error-prone (stale state, effects,
GPS flow). AI produced the ViewModel and a wide test matrix; the unedited screen tests, recorded renders
and mutation checks were my evidence that behaviour was preserved.

---

## Entry 13 – MVVM Stage 5: Home ViewModel and View

**Prompt:** Approved Stage 4 and authorised Stage 5: create `src/viewmodels/useHomeViewModel.js` and refactor
`HomeScreen.jsx` into a pure View. The ViewModel owns fetching featured restaurants and cuisines through the async
repository (loading, ready, error, empty, retry, no stale data), the greeting, and actions for every Home navigation
callback with unchanged signatures. The View keeps the same props, UI, theme and navigation and imports no
repositories, services, data sources or business logic. Inspect how Home gets its data before touching the repository;
if `fetchCuisines` still returns image information move the artwork lookup to the View; explain and list consumers
before any repository change. Add ViewModel tests (including one request failing while the other succeeds, stale data,
races and unmount), run the new suite alone at least six times and the full suite at least three times, do mutation
checks restored byte-identically, export the bundle, check boundaries and protected files, update the docs, no Git,
stop before the final audit. *(Paste full text here.)*

**Output (files, see them for complete code):**
- New: `src/viewmodels/useHomeViewModel.js`, `__tests__/useHomeViewModel.test.jsx` (21), `__tests__/HomeScreen.test.jsx` (10).
- Modified: `src/screens/HomeScreen.jsx` (pure View, props unchanged), `src/repositories/restaurantRepository.js` (async `fetchCuisines` returns names only), `src/viewmodels/useBrowseRestaurantsViewModel.js` (one line removed: it no longer strips `image`), `__tests__/repositoryModels.test.js` (+1), `docs/TEST_BASELINE.md`.

**Critical analysis & adaptation:** *(Fill in your own review.)* Facts from the session:
- Before Stage 5 Home read the synchronous `getCuisines()` and `getFeaturedProviders()` inside its render, with no loading or error handling. Only HomeScreen used those two sync functions; `App.jsx` and `groupRepository` use only `getProviderById` / `getProviders`.
- Home had no tests before this stage, so "preserve existing Home coverage" had nothing to preserve; the 10 new HomeScreen tests are new coverage (every navigation callback is asserted with its exact arguments).
- Visible behaviour change to review: Home now loads asynchronously, so each section shows a short loading placeholder (and an error with Retry, or an empty message) where it used to render instantly. A display name that is only whitespace now falls back to "Hello, there".
- Design choice to review: the ViewModel accepts an optional `featuredLimit` (default 4, the value Home always used). It exists so stale-data protection is real and testable (the featured section trusts a result only for the current limit); an invalid limit is an input error that offers no Retry.
- The two sections load independently, so one failing never hides the other.
- Repository change: only `fetchCuisines` (async) changed, to stop returning UI artwork. Its consumers (Browse ViewModel, Home ViewModel, two name-only tests) were listed before the change. The 8 synchronous functions are identical to the Stage 1 copy and the export list is unchanged.
- Problem in my own work: the greeting test used `forEach(async ...)`, which leaked un-awaited renders into the next tests (3 failures, `result.current` null). It was a test bug, fixed with a sequential loop.
- Mutation results: 15 of 15 caught, all files restored byte-identically.
- NOT device-verified: the refactored Home screen has only run in Jest and in a successful bundle export. Check in Expo Go: greeting, tiles, featured cards, every navigation (search, cuisine, restaurant, browse, group, cart, notifications, profile).

**Verification results (actual):**
- `npx jest`: 18 suites, 272 tests passed (3 consecutive full runs; six runs each of the Home suites alone).
- `npx expo export --platform android`: succeeded.
- Import checks: Home View and Home ViewModel respect the boundaries (no forbidden imports found).
- Protected files unchanged since extraction; sync repository functions identical; 17 diagnostic lines and `diag.js` still present.

**Rationale:** The Home refactor is mostly mechanical, but async states, stale inputs and navigation signatures are
easy to get subtly wrong. AI produced the ViewModel and the test matrix; the black-box View tests, recorded
renders and mutation checks were my evidence that behaviour and signatures were preserved.

---

## Entry 14 – MVVM Stage 6: architecture guard test, real-App navigation journeys, MVVM documentation

**Prompt:** Approved Stage 5 and authorised Stage 6 (audit, no unnecessary refactoring): (1) `__tests__/architecture.test.js`
that automatically enforces the boundaries (Views must not import repositories, data sources, services or business logic;
ViewModels must not import RN components, screens, theme, visual assets or presentation components; Models must not import
React/RN/screens/UI; Repositories must not import screens, ViewModels or presentation components), detects relative and
aliased imports, avoids false positives from comments and strings, is easy to extend, and fails when a prohibited import
is introduced, with mutation checks on a View, ViewModel, Model and Repository restored byte-identically; (2)
`__tests__/navigationFlows.test.jsx` exercising the REAL, unmodified `App.jsx` (start, Home -> Browse -> Details -> Menu,
Back, food details modal, Add to Cart and the cart badge, cart navigation, other students' screens where practical, valid
state after Back); if a flow is impossible without modifying protected code, stop and explain. The message ended
after section 2; the stage title mentions MVVM documentation, so the documentation of the approved plan was also
written. *(Paste full text here.)*

**Output (files, see them for complete code):**
- New: `__tests__/architecture.test.js` (31), `__tests__/support/architectureRules.js` (rule engine and rule table), `__tests__/navigationFlows.test.jsx` (16), `__tests__/support/styleStub.js`, `docs/ARCHITECTURE_MVVM.md`.
- Modified: `jest.config.js` (one `moduleNameMapper` entry so `App.jsx`'s `global.css` import works in Jest), `docs/TEST_BASELINE.md`.
- No application source file and no protected file was changed.

**Critical analysis & adaptation:** *(Fill in your own review.)* Facts from the session:
- Design choice to review: imports are read from the syntax tree (Babel parser, already installed) instead of regular expressions. This avoids false positives from comments and strings and finds `require`, `export ... from`, dynamic `import()` and the `@/`, `~/`, `src/` aliases. The rules are a whitelist per layer, so an unknown new kind of import is flagged rather than silently allowed. The tests also feed synthetic sources to the same engine to prove each import form is detected.
- The guard is stricter than the minimum you listed in one respect: ViewModels may not import the data layer directly, and Views may only use the presentation hook `useMapLoadState`. It has exactly one documented exception: `restaurantRepository` imports `constants/images` for the legacy synchronous `getCuisines()`, which must stay unchanged for other modules.
- The first run of the guard on the real project was green (31/31) and I treated that as meaningless until it was shown to fail: 16 violations were injected into real Views, ViewModels, Models and the Repository (and via an alias, a `require` and an `App` import) and every one was caught; a repository import mentioned only in a comment and a string was correctly ignored. `groupRepository` (Student 2) was not used for the repository mutation, to avoid touching a protected file even temporarily.
- Real-App journeys: `App.jsx` really starts on Login, so the "Home is displayed" journey signs in with the demo account first. The journeys needed no change to `App.jsx` or any other student's code.
- First run: 10 of 15 journeys passed. Four failures were wrong assumptions in my tests (the third menu section is not rendered at first by `SectionList`; the same text appears in the row and in the open details sheet; two texts matched twice) and were fixed in the tests.
- **Fifth failure = a real finding in protected code, reported and NOT fixed:** the cart's "Different restaurant" rule in `App.jsx` never fires. `onViewMenu` calls `setActiveRestaurant(<new restaurant>)` before opening the menu, so `addToCart` compares the restaurant with itself. A probe run confirmed no alert, a badge of 2 and a cart with items from two restaurants. I did not change `App.jsx`; the intended rule is recorded as `test.failing` and the current behaviour in a separate test. Someone who owns the cart/`App.jsx` should decide how to fix it.
- Navigation mutation checks: 9 of 9 caught (Back, Add to Cart, wrong menu, wrong restaurant, Home buttons, cart badge, modal button); all files restored byte-identically.
- Stability: full suite 3 consecutive runs; the two new suites 6 consecutive runs each, all green.
- NOT device-verified: everything here runs in Jest. The journeys should be repeated by hand in Expo Go; GPS and Google Maps are still unverified on the phone.

**Verification results (actual):**
- `npx jest`: 20 suites, 319 tests passed (3 full runs; 6 runs each of `architecture` and `navigationFlows`).
- `npx expo export --platform android`: succeeded.
- Protected files, `App.jsx` and the synchronous repository API unchanged; 17 diagnostic lines and `diag.js` still present.

**Rationale:** An architecture claim needs evidence that survives review. AI wrote the rule engine and journeys quickly,
but a green guard proves nothing until it has been shown to fail, so the injected violations and the broken
navigation code were my evidence. The journeys also found a real defect that unit tests could not see.

---

## Entry 15 – Final verification of Stage 6 (no application code changed)

**Prompt:** Before closing Stage 6, perform a focused verification (no new features, no refactoring): inspect the cart-defect
tests and explain them (mechanism, intended vs current behaviour, how Jest reports them, what happens after a fix, whether the
two tests are consistent; the test may be corrected without weakening assertions); verify the architecture guard (Babel
parsing, comments/strings, import forms, aliases, auto-discovery, the `constants/images` exception, four representative
mutations restored byte-identically); verify the navigation tests (real `App.jsx`, mocks only where necessary, defect
isolated, six independent runs); verify protected files by content/hashes, not timestamps; run the full suite three
consecutive times; export the bundle only if something changed; correct the docs only if needed and make sure
`ARCHITECTURE_MVVM.md` does not claim other students' modules use MVVM; do not touch `App.jsx`, the cart bug, other students'
code, repository APIs or Git; do not remove diagnostics; do not claim device verification. *(Paste full text here.)*

**Output:** no application source or configuration change. Changed files: `__tests__/navigationFlows.test.jsx` (comments only;
every `expect`/`await`/`test` line is identical), `docs/TEST_BASELINE.md`, `docs/ARCHITECTURE_MVVM.md`, this log. Temporary
probe files (for Jest's `test.failing` semantics, the real failure location, auto-discovery of new files, and `getMenuSections`
equivalence) were created and deleted; a hash snapshot confirms nothing else changed.

**Critical analysis & adaptation:** *(Fill in your own review.)* Facts from the session:
- The expected-failure test is declared with `test.failing`. It states the intended rule. Jest reports it as `passed` while
  the defect exists. When the defect is fixed Jest fails it ("Failing test passed even though it was supposed to fail"), so a
  person must remove `.failing` and delete the companion test; it does not become a normal test automatically.
- `test.failing` passes on any error, so I checked that this test fails at the right assertion (the alert expectation, 0 calls)
  after all steps succeeded. The companion test (same steps, normal test) would turn red if a step ever broke. I only improved
  the comments to say all this.
- The architecture guard claims were verified against the code lines, with throw-away probe files (a new ViewModel, repository
  and model were all caught without any configuration change) and four representative mutations plus a comment/string case,
  each restored with an equal SHA-256. Weakness noted: it relies on `@babel/parser`, which is only a transitive dependency.
- Protected files were compared by SHA-256 with the ORIGINAL archive, read in memory: 28 protected files byte-identical; the
  12 changed files are all Student 1 files or shared files with additive changes (verified for `package.json`, `app.json`,
  `mockData.js`, and Student 4's validators in `validation.js`).
- **I found an error in my own earlier reporting:** I had said all 8 synchronous repository functions were identical. I had
  compared against my Stage 1 copy, not the original. Against the original, 7 of 8 are identical; `getMenuSections` was
  refactored in the first repository step (disclosed then). Its output is identical for all data; the only difference is an edge
  case that does not occur in the data (a missing category now gives the section title "Other" instead of `undefined`). I left
  it as it is and documented it.
- Two of my own verification scripts had bugs (archive paths with backslashes; Python normalising them); both were fixed
  before any conclusion was drawn.
- Not device-verified: everything here is automated; GPS and Google Maps remain unverified on a phone.

**Verification results (actual):**
- `npx jest` three consecutive runs: 20 suites, 319 tests, 319 passed, 0 failed, 0 skipped, 0 todo, identical per-test results; `navigationFlows` six independent runs: 16/16 each.
- Application and configuration hash snapshot (83 files) before vs after: identical. Android bundle not re-exported (nothing changed).

**Rationale:** A green test and a confident report are not the same as verified. Re-checking my own claims against the
original archive found an overstatement in my earlier report, which I corrected here.
