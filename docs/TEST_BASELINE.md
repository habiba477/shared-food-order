# Test baseline and MVVM migration test log (Student 1)

## Original baseline (before the MVVM migration), recorded 2026-11-30

Command: `npx jest`. Result: **9 suites, 103 tests, 103 passed, 0 failed.**

| Suite | Tests | Covers |
|---|---|---|
| `dataLayer.verify.test.js` | 10 | async repository, validation, error mapping |
| `BrowseRestaurantsScreen.test.jsx` | 10 | UC1: loading, empty, error, retry, search, cuisine, debounce, race, navigation |
| `MenuScreen.test.jsx` | 21 | UC2: menu, invalid IDs, prices, unavailable items, retry; Restaurant Details |
| `geo.test.js` | 9 | Haversine, sorting, distance formatting |
| `locationService.test.js` | 10 | permission, services off, GPS errors, timeout (expo-location mocked) |
| `BrowseNearest.test.jsx` | 12 | "Nearest to you" on the Browse screen (location mocked) |
| `mapHelpers.test.js` | 8 | marker grouping, distance labels, geocoding report helper |
| `RestaurantMap.test.jsx` | 14 | map component (fake map module) |
| `BrowseMap.test.jsx` | 9 | List/Map integration in Browse (fake map module) |

Important: these tests use mocked data sources, a mocked location service and a fake map module.
They prove application logic. They are **not** device verification.

## Migration rules for the baseline
- 89 tests (8 suites) drive the screens as black boxes and must stay **unchanged**.
- Only the 14 `RestaurantMap` tests may be rewritten (approved: the component becomes a pure View
  with props). Each keeps the same behavioural assertion.
- Full suite and Android bundle export after every stage.

## Stage results

| Stage | Description | Suites | Tests | Result | Android bundle |
|---|---|---|---|---|---|
| Baseline | before migration | 9 | 103 | 103 passed | n/a |
| 1 | Models + repository integration | 11 | 126 | 126 passed (103 baseline unchanged + 23 new) | exported OK |
| 2 | Menu ViewModel + MenuScreen as a View | 12 | 150 | 150 passed (103 baseline unchanged + 47 new); full suite run 3 times, stable | exported OK |
| 3 | Restaurant Details ViewModel + View | 14 | 178 | 178 passed (103 baseline unchanged + 75 new); full suite run 3 times, each new suite alone 6 times, stable | exported OK |
| 4 | Browse ViewModel, Browse View, pure RestaurantMap | 16 | 240 | 240 passed (89 baseline unchanged + 14 baseline map tests rewritten as 17 + 134 new); full suite 3 times, each new/rewritten suite alone 6 times, stable | exported OK |
| 5 | Home ViewModel + Home View | 18 | 272 | 272 passed (89 baseline unchanged + 14 baseline map tests rewritten as 17 + 166 new); full suite 3 times, each new suite alone 6 times, stable | exported OK |
| 6 | Architecture guard + real-App journeys + docs | 20 | 319 | 319 passed (89 baseline unchanged + 14 baseline map tests rewritten as 17 + 213 new); full suite 3 times, each new suite alone 6 times, stable | exported OK |

New tests in Stage 1: `models.test.js` (14), `repositoryModels.test.js` (9).
Mutation checks in Stage 1 (code deliberately broken, then restored byte-identical):
model keeps invalid coordinates -> 2 failed; model stops validating prices -> 3 failed;
sync `getProviders` returns a copy -> 1 failed.

### Stage 2 details (Menu ViewModel)
- New: `useMenuViewModel.test.jsx` (22 tests, no screen rendered). Added to `models.test.js`: 2 tests for the orderability rules (file now 16).
- The 21 UC2 screen tests (`MenuScreen.test.jsx`, which also cover Restaurant Details) were **not edited** and still pass against the refactored View.
- Mutation checks (ViewModel deliberately broken, then restored byte-identical):
  Add to Cart ignores orderability -> 1 failed; unavailable items can be opened -> 1 failed;
  foreign restaurant data trusted -> 1 failed; `restaurantAvailable` always true (the Step 3 bug) -> 9 failed.
- Found and fixed a flaw in my own test: a second hook that was not awaited kept loading after its test ended and
  hit the next test's data source (the suite failed about 2 runs in 3 until fixed; then 8/8 stable runs).
  A helper default parameter also turned an explicit `undefined` id into a valid id. Both were test bugs, not app bugs.
- MVVM import check: `MenuScreen.jsx` imports no repositories, services, data, utils, models or hooks;
  `useMenuViewModel.js` imports only `react`, `useAsyncData`, two models and `fetchMenu` (no UI imports).

### Stage 3 details (Restaurant Details ViewModel)
- New: `useRestaurantDetailsViewModel.test.jsx` (21), `useAsyncData.test.jsx` (5).
  Added: 1 test in `useMenuViewModel.test.jsx` (now 23), 1 in `repositoryModels.test.js` (now 10). Stage 3 total: +28.
- The 4 existing Restaurant Details screen tests (inside `MenuScreen.test.jsx`, 21 tests) were **not edited** and pass against the new View.
- Exact per-suite counts at the end of Stage 3 (178): BrowseMap 9, BrowseNearest 12, BrowseRestaurantsScreen 10,
  dataLayer.verify 10, geo 9, locationService 10, mapHelpers 8, MenuScreen 21, RestaurantMap 14 (these nine = the original 103),
  models 16, repositoryModels 10, useAsyncData 5, useMenuViewModel 23, useRestaurantDetailsViewModel 21 (= 75 new).
- **Defect found by a deliberately strict test and fixed:** for one render after a restaurant id changed, the OLD id's
  *error* (e.g. "not found") was shown for the new id. It came from the shared `useAsyncData` hook (state is replaced only
  when a request finishes) and also affected the Stage 2 Menu ViewModel. Fix: the hook now records which inputs produced
  its result (`isFor(...)`, additive), and both ViewModels trust a result only when `isFor(providerId)`.
  Tests record every render, so they prove nothing stale is exposed even for a single render.
- The duplicate guard `matchesRestaurantId` (added earlier in this stage) was removed again: `isFor` covers staleness, and
  a data source that answers with a different restaurant is now rejected in the repository as `INVALID_DATA`
  (async API only; the sync API is untouched and was verified function by function against the Stage 1 copy).
- Mutation checks (broken on purpose, then restored byte-identical): stale error guard removed -> 1 failed;
  stale data guard removed -> 2; summary counts every item as available -> 5; read-only flag always false -> 8;
  View Menu allowed before load -> 6; repository integrity check removed -> 2; `isFor` always true -> 8.
- MVVM import check: `RestaurantDetailsScreen.jsx` imports no repositories, services, data, utils, models or hooks;
  both ViewModels have no UI imports. `App.jsx` and other students' files still carry their original timestamps.

### Stage 4 details (Browse ViewModel, Browse View, pure RestaurantMap)
- **Baseline status:** the original 103 = 89 tests in 8 files that were **not edited** (`BrowseRestaurantsScreen` 10,
  `BrowseNearest` 12, `BrowseMap` 9, `MenuScreen` 21, `dataLayer.verify` 10, `geo` 9, `locationService` 10, `mapHelpers` 8)
  + the 14 `RestaurantMap` tests, which were rewritten (approved) for the props-only contract and are now 17 tests.
  All 31 Browse screen tests (10 + 12 + 9) pass unedited against the new ViewModel, View and map.
- **RestaurantMap coverage mapping (14 -> 17):** the two availability tests ("no key", "native module missing") both mean
  `maps={null}` for the View, so the View has one test; the two *causes* are tested in the ViewModel suite
  ("no key configured", "native module cannot be loaded"). Selection used to be internal state, so it is now tested as
  "pressing a marker reports its key", "renders the selected group", "tapping the map clears the selection"; new: the
  note appears only for approximate locations, retry also clears the selection, the error hides the panel.
- New suites: `useBrowseRestaurantsViewModel.test.jsx` (53, no screen rendered), `useMapLoadState.test.jsx` (6).
  Exact per-suite counts (240): BrowseMap 9, BrowseNearest 12, BrowseRestaurantsScreen 10, dataLayer.verify 10, geo 9,
  locationService 10, mapHelpers 8, MenuScreen 21, models 16, repositoryModels 10, RestaurantMap 17, useAsyncData 5,
  useBrowseRestaurantsViewModel 53, useMapLoadState 6, useMenuViewModel 23, useRestaurantDetailsViewModel 21.
- **Stability:** full suite run 3 times (240/240 each); `useBrowseRestaurantsViewModel`, `useMapLoadState`,
  `RestaurantMap`, `BrowseNearest`, `BrowseMap`, `BrowseRestaurantsScreen` each run alone 6 times (all green).
- **Test problems found and fixed (not app bugs):** (1) a timer-count assertion in `useMapLoadState.test` was too broad
  (the test library schedules its own timers) -> replaced by capturing our timer's id and asserting that unmount clears it;
  (2) the first mutation-harness run lost its output to a Windows encoding error (files were still restored; the final
  suite was green) -> harness fixed and all mutations re-run.
- **Mutation checks (16 + 1; each broken on purpose, files restored byte-identical):** stale error guard removed -> 1 failed;
  nearest never turns on -> 17; debounce removed -> 2; invalid queries sent -> 1; blocked permission offers retry -> 2;
  approximate flag always false -> 1; blue dot always on -> 4; diagnostic stage 3 removed -> 1; vanished map selection kept
  -> 1; cuisines expose artwork -> 1; maps key ignored -> 2; diagnostic stage 1 removed -> 1; map load timeout never
  errors -> 6; map retry keeps selection -> 1; marker press selects nothing -> 2.
  Two findings from the mutation work: (a) one explicit "clear selection on view switch" line was **redundant** with the
  "selection that no longer exists is dropped" effect (its mutation could not be detected), so it was removed;
  (b) removing only the ViewModel's "ignore taps while locating" guard is not detectable because `useUserLocation` has the
  same guard (an equivalent mutant); removing **both** guards -> 2 failed, so the behaviour is protected.
- **MVVM import check:** `BrowseRestaurantsScreen.jsx` imports only react-native, components, `constants/images`
  (cuisine artwork), the theme and the ViewModel. `RestaurantMap.jsx` imports only react, react-native, `useMapLoadState`,
  theme and components. `useBrowseRestaurantsViewModel.js` has no react-native/component/theme/image imports (device
  settings go through `services/deviceSettings.js`). Models import no React; the repository imports no upper layer.
- **Diagnostics:** 17 `TEMP-DIAG`-tagged lines, same as before the stage (an earlier report said 22: that was a double
  count caused by an overlapping search pattern). The screen's stages 1, 2, 3 and `R state` now live in the ViewModel with
  identical text; a ViewModel test asserts their order and arguments. They stay until GPS is verified on the phone.
- Sync repository functions: 8 of 8 identical to the Stage 1 copy; `restaurantRepository.js` is byte-identical to Stage 3.

### Stage 5 details (Home ViewModel and View)
- **Baseline status:** unchanged. The original 103 = 89 untouched tests + the 14 map tests (rewritten in Stage 4, now 17).
  Stage 5 edited **no** existing test assertion; it added tests only.
- **Home had no tests before this stage**, so there was no existing Home coverage to preserve or weaken. `HomeScreen.test.jsx`
  (10) is new coverage of the View as a black box, including every navigation callback with its exact arguments.
- New: `useHomeViewModel.test.jsx` (21, no screen rendered), `HomeScreen.test.jsx` (10). Added 1 test to
  `repositoryModels.test.js` (now 11): the async cuisine list carries names only, and the sync `getCuisines` still has images.
  Stage 5 total: +32 (240 -> 272).
- Exact per-suite counts (272, 18 suites): BrowseMap 9, BrowseNearest 12, BrowseRestaurantsScreen 10, dataLayer.verify 10,
  geo 9, HomeScreen 10, locationService 10, mapHelpers 8, MenuScreen 21, models 16, repositoryModels 11, RestaurantMap 17,
  useAsyncData 5, useBrowseRestaurantsViewModel 53, useHomeViewModel 21, useMapLoadState 6, useMenuViewModel 23,
  useRestaurantDetailsViewModel 21.
- **Stability:** full suite run 3 times (272/272 each); `useHomeViewModel`, `HomeScreen` and `repositoryModels` each run
  alone 6 times (all green). The Home ViewModel tests record every render and prove that after the featured limit changes the
  old items or old error are never exposed, not even for one render, and that out-of-order responses and results arriving
  after unmount are harmless.
- **Test problem found and fixed (not an app bug):** the greeting test used `forEach(async ...)`, which fired renders that were
  never awaited; they leaked into the next tests and the test library's cleanup unmounted the hooks those tests were using
  (`result.current` was `null`; 3 failures). Fixed with a sequential `for...of` loop.
- **Mutation checks (15; each broken on purpose, files restored byte-identical):** stale items shown -> 1 failed; stale error
  shown -> 1; empty state never reported -> 3; non-retryable errors offer Retry -> 1; invalid restaurant ids passed on -> 1;
  invalid cuisine names passed on -> 1; greeting fallback removed -> 2; featured section ignores input changes -> 2;
  search callback signature changed -> 2; featured limit input ignored -> 5; cuisines retry reloads the wrong section -> 2;
  featured card opens the wrong restaurant -> 2; cuisines error has no Retry -> 1; cuisine tile opens the wrong cuisine -> 2;
  UI artwork leaks back into the async repository -> 4. All 15 caught.
- **Repository change (one, justified in advance):** the async `fetchCuisines` no longer returns `image` (cuisine artwork is
  looked up by the Views). Consumers: the Browse ViewModel (it used to strip the field itself; that line was removed to
  avoid duplicated logic) and the new Home ViewModel; two tests assert names only. The export list and all 8 synchronous
  functions are unchanged (compared one by one with the Stage 1 copy); the sync `getCuisines` keeps its image import.
- **MVVM import check:** `HomeScreen.jsx` imports only react-native, components, `constants/images` (artwork/icons), the theme
  and the ViewModel. `useHomeViewModel.js` imports only `useAsyncData`, the Cuisine model, two repository functions, `isRetryable`
  and `validateProviderId` (no react-native/component/theme/image imports). Models import no React; the repository imports no
  upper layer.
- **Diagnostics:** still 17 `TEMP-DIAG` lines plus `diag.js`.
- **Protected files:** `App.jsx`, `groupRepository.js` and all Student 2, 3, 4 screens/modules still carry the original
  extraction timestamp.

### Stage 6 details (architecture guard, real-App journeys, MVVM documentation)
- **Baseline status:** unchanged. The original 103 = 89 untouched tests + the 14 map tests (rewritten in Stage 4, now 17).
  Stage 6 edited no existing test and no application source file; it added tests, test support files, one line in
  `jest.config.js` (a stub for `.css`, because `App.jsx` imports `global.css`) and documentation.
- New: `architecture.test.js` (31), `navigationFlows.test.jsx` (16). Support files (not collected as tests):
  `__tests__/support/architectureRules.js`, `__tests__/support/styleStub.js`. Stage 6 total: +47 (272 -> 319).
- Exact per-suite counts (319, 20 suites): architecture 31, BrowseMap 9, BrowseNearest 12, BrowseRestaurantsScreen 10,
  dataLayer.verify 10, geo 9, HomeScreen 10, locationService 10, mapHelpers 8, MenuScreen 21, models 16, navigationFlows 16,
  repositoryModels 11, RestaurantMap 17, useAsyncData 5, useBrowseRestaurantsViewModel 53, useHomeViewModel 21,
  useMapLoadState 6, useMenuViewModel 23, useRestaurantDetailsViewModel 21.
- **Stability:** full suite 3 times (319/319 each); `navigationFlows` and `architecture` each run alone 6 times (all green).
- **Architecture guard:** imports are read from the syntax tree (Babel parser), so comments, strings and template literals
  never cause false alarms, while `import`, `export ... from`, `require`, dynamic `import()`, relative paths and the `@/`,
  `~/`, `src/` aliases are all detected; an import that cannot be analysed statically is itself a violation.
  The real project passes all six rule groups (screens, pure View components, ViewModels, models, repositories, components).
- **Architecture mutation checks on the REAL files (16 violations injected, 1 harmless mention; all files restored
  byte-identical, 13 files compared):** View imports a repository / a service / a util / a data source -> caught (4);
  pure View `RestaurantMap` imports a service -> caught; ViewModel imports the theme / react-native / a UI component /
  visual assets / `require`s a screen -> caught (5); Model imports React / a util -> caught (2); Repository imports a screen /
  a ViewModel -> caught (2); an `@/repositories/...` alias import in a View -> caught; a source file importing `App` -> caught.
  A repository import that only appears inside a **comment and a string** in `HomeScreen.jsx` was correctly **not** flagged.
  (`groupRepository` is Student 2's file, so the repository mutation was applied to `restaurantRepository` instead.)
- **Real App journeys:** `navigationFlows.test.jsx` drives the actual `App.jsx` (login with the demo account, then Home ->
  Browse -> Details -> Menu -> food details -> Add to Cart -> cart badge/cart screen, Back at every step, Home entry points,
  unavailable restaurants/items, Home -> group provider list (Student 2) -> my Details screen, Notifications and My Profile
  (Student 4), a long wandering journey ending cleanly on Home). Only GPS and maps are mocked; the data comes from the real
  mock data source with no delay.
- **Navigation mutation checks (9; each broken on purpose, files restored byte-identical):** Menu Back does nothing -> 5 failed;
  Add to Cart never reaches the callback -> 5; Details opens the wrong menu -> 10; Browse opens the wrong restaurant -> 10;
  Home "Browse All" does nothing -> 6; Home cuisine tile opens the wrong cuisine -> 1; Home cart badge ignores the count -> 2;
  food details never offers Add to cart -> 5; Details "View menu" does nothing -> 10. All 9 caught.
- **Test assumptions I got wrong and fixed (not app bugs):** `SectionList` only renders the first rows initially, so the
  third menu section is not on screen at first; the same description text is on screen twice while the details sheet is
  open; "unavailable right now" and "Food providers" each match two elements.
- **FINDING in protected code (reported, NOT fixed): the cart's "Different restaurant" guard never fires.** In `App.jsx`,
  `onViewMenu` calls `setActiveRestaurant(<new restaurant>)` before the menu opens, so `addToCart` compares the new
  restaurant with itself. A probe run showed: no alert, badge 2, and a cart containing items from both Nile Grill and
  Cairo Koshary House. This belongs to the owner of `App.jsx` / the cart. `navigationFlows.test.jsx` records the intended rule as
  `test.failing` (passes while the defect exists, turns red when it is fixed) plus a test that documents the current behaviour.
- **Protected files:** `App.jsx`, `groupRepository.js` and all Student 2, 3, 4 screens/modules keep the original extraction
  timestamp. Student 1 source files show newer timestamps only because mutation checks rewrote them with byte-identical content.

### Final verification of Stage 6 (post-stage review; verification and documentation only, no application code changed)
- **Full regression, 3 consecutive runs:** 20 suites / 319 tests, 319 passed, 0 failed, 0 skipped, 0 todo, identical per-test
  results in all three runs. The expected-failure test is reported by Jest as `passed`.
- **The cart-defect tests, exactly:** `navigationFlows.test.jsx` has one `test.failing` ("KNOWN DEFECT: ordering from a second
  restaurant should be refused with an alert") that states the INTENDED rule, and one normal test ("current behaviour of that
  path (documented)") that asserts the CURRENT behaviour (no alert, badge 2). They are exact opposites on the same steps.
  - Jest semantics, checked with a throw-away probe: a `test.failing` whose body throws is reported as passed; one whose body
    passes FAILS with "Failing test passed even though it was supposed to fail. Remove `.failing` to remove error." So after the
    defect is fixed the test does not become a normal passing test by itself: both tests go red, then `.failing` must be removed
    and the companion test deleted.
  - Checked on the real code (the same test run as a normal test): it fails at the intended assertion
    `expect(alertSpy).toHaveBeenCalledWith('Different restaurant', ...)` ("Number of calls: 0"), after every navigation step
    succeeded, so it is not "failing" for an unrelated reason.
  - Known limitation of `test.failing`: it passes on any thrown error. The companion test runs the same steps as a normal test,
    so a broken navigation step would turn it red. Only the comments were improved (assertions byte-for-byte unchanged).
- **Architecture guard re-verified:** imports come from the Babel syntax tree; comments/strings are ignored; static imports,
  re-exports, `require`, dynamic `import()` and the `@/`, `~/`, `src/` aliases are checked; new files in `src/viewmodels`,
  `src/models`, `src/repositories`, `src/components` are picked up with no configuration change (shown with throw-away probe
  files that were deleted); the `constants/images` exception is limited to `restaurantRepository` (a new repository importing
  it is flagged). Representative mutations on real files (View imports a repository, ViewModel imports a UI component, Model
  imports React, Repository imports a screen) were all caught, a comment/string-only mention was not flagged, and every
  mutated file was restored with an equal SHA-256.
- **Protected files, proven by content (not timestamps):** the working copy was compared by SHA-256 with the ORIGINAL delivered
  archive (`Akeela-app (1).zip`, read in memory). 28 protected files (App.jsx, index.js, groupRepository.js, mockAuth.js,
  theme.js, utils/format.js, constants/images.js, all Student 2/3/4 screens, TabBar, TextField, AuthLayout, ProviderCard,
  ProviderThumb, MenuItemRow) are byte-identical. Of 80 files in the delivered project, 68 are identical and 12 differ:
  `app.json`, `package.json`, `FoodDetailsModal.jsx`, `RestaurantCard.jsx`, `SearchBar.jsx`, `mockData.js`,
  `restaurantRepository.js`, `validation.js` and the four Student 1 screens. 24 files were added (models, ViewModels, hooks,
  services, utils, components). Nothing was removed.
  - The shared-file changes are additive: `package.json` (no existing dependency, script or field changed; only additions),
    `app.json` (only `android` and `plugins` added), `mockData.js` (equal to the original once the added coordinate fields and
    their comment are removed), `validation.js` (all of Student 4's validators and constants are textually identical).
  - Hash snapshot of all application and configuration files (83 files) taken before this verification and compared after it:
    no difference.
- **CORRECTION about the synchronous repository API:** earlier reports said "8 of 8 synchronous functions identical". That was
  measured against my own Stage 1 copy, which was taken after the first Phase 2 repository step. Against the ORIGINAL delivered
  file, **7 of 8 are textually identical**; `getMenuSections` now calls the shared `groupMenuItemsIntoSections` helper (disclosed
  in the first repository step). Its output is identical to the original for every restaurant in the data and for unknown or
  missing ids (checked with a throw-away test). The only difference: an item with NO category used to create a section whose
  title was `undefined`, and now gets the title `"Other"`; no item in the delivered data lacks a category, and nothing outside
  the tests calls this function. It was not reverted (a protected API, and this was a verification-only task); the owner of the
  repository should decide whether to keep or restore the original body.
- **Android bundle:** no source or configuration file changed during this verification (hash snapshot), so the successful
  Stage 6 export remains applicable.
- **Open items:** `@babel/parser`, used by the guard, is available only as a transitive dependency of the Expo/Jest tooling
  (it is not listed in `package.json`); GPS and Google Maps are still not verified on a physical device; the 17 `TEMP-DIAG`
  lines and `diag.js` remain; the Git repository/branch is still to be confirmed.
