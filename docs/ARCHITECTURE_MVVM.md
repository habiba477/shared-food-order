# MVVM architecture of Student 1's screens

> **Update (Student 2 integration):** the group-ordering screens (Create, Join, Group Details, Participants & Invitations) now also follow MVVM, each with its own ViewModel in `src/viewmodels` and guarded by the architecture test. Camera permission, app-foreground and share behaviour live in `src/hooks` (`useCameraPermission`, `useOnAppActive`, `useShareInvitation`, `useLoadedGroup`). `GroupOrderSummaryScreen` and the other modules below remain Phase 1 code. The Node group tests run with `npm run test:group`.

Scope: **Home, Browse Restaurants (with GPS "Nearest to you" and the Google map), Restaurant Details, Menu and Food Details.**

**Only these four screens (and `RestaurantMap`) follow MVVM.** The other students' modules (group ordering, cart and orders,
accounts, notifications, settings) and `App.jsx` are the unchanged Phase 1 code and are **not** MVVM: for example `LoginScreen`
imports `mockAuth` and `data/mockData` directly, `ShoppingCartScreen` imports `data/mockData`, and `JoinGroupOrderScreen`
imports `groupRepository`. The architecture guard enforces the MVVM rules only on Student 1's screens and View components;
its layer-wide rules (ViewModels, models, repositories, components) also scan files other students may add or use, and they
currently pass. Comparing every file with the originally delivered archive by SHA-256 confirmed that those other modules are
byte-identical to what was delivered.

Status: implemented and verified by **automated tests only** (mocked GPS, a fake map module). GPS and Google Maps
have **not** been verified on a physical device (see "Limits and open items").

## 1. The layers

```
  ┌─────────────────────────────────────────────────────────────────────────────┐
  │ VIEW        screens/*Screen.jsx, components/RestaurantMap.jsx, components/*    │
  │             renders state, forwards taps. No data access, no business rules.   │
  └───────────────▲──────────────────────────────┬──────────────────────────────┘
        state     │                              │  actions
  ┌───────────────┴──────────────────────────────▼──────────────────────────────┐
  │ VIEWMODEL   viewmodels/use*ViewModel.js  →  { state, actions }                │
  │             screen state, validation, orchestration, rules. No UI imports.     │
  └──────┬───────────────────────────┬─────────────────────────────┬────────────┘
         │                           │                             │
  ┌──────▼───────────┐   ┌───────────▼───────────┐    ┌────────────▼────────────┐
  │ REPOSITORY       │   │ SERVICES              │    │ SHARED HOOKS / UTILS    │
  │ restaurant-      │   │ locationService (GPS) │    │ useAsyncData            │
  │ Repository       │   │ mapsConfig (Maps)     │    │ useDebouncedValue       │
  │ → Result         │   │ deviceSettings        │    │ useUserLocation, geo,   │
  │ { data, error }  │   └───────────────────────┘    │ validation, errors      │
  └──────┬───────────┘                                 └─────────────────────────┘
         │
  ┌──────▼───────────┐        MODELS  models/*.js — Restaurant, MenuItem, Cuisine,
  │ DATA SOURCE      │        Coordinates: plain data, validation and the ordering
  │ mockDataSource → │        rules. Leaf modules (import only each other); used by
  │ mockData         │        the repository and the ViewModels.
  └──────────────────┘
```

Rule of thumb: **a View never decides, a ViewModel never draws.**

## 2. Responsibilities

| Layer | Owns | Must not |
|---|---|---|
| **View** | layout, styling (`theme.js`), artwork lookup, text formatting such as "1 restaurant / 2 restaurants", forwarding taps to `actions.*` | import repositories, data, services, utils, models; hold business rules |
| **ViewModel** | loading/ready/error/empty status, search + validation + debounce, filters, selection, GPS flow and its errors, distance sorting, map grouping and availability, orderability checks, stale-result protection, calling the app's navigation callbacks | import `react-native`, components, screens, theme, images |
| **Repository** | fetching through a swappable data source, mapping raw records to Models, input validation, friendly errors as `{ data, error }` | know about screens, ViewModels, components |
| **Model** | shape + validation of Restaurant, MenuItem, Cuisine, Coordinates; the single orderability rule (`isRestaurantOrderable`, `isItemOrderable`); `summarizeMenu` | import React or any upper layer |
| **Service** | one device/platform capability each (GPS, map availability, opening Settings) | hold screen state |

### The View ↔ ViewModel contract
```jsx
export default function MenuScreen({ providerId, onBack, cartCount, onAddToCart, onViewCart }) {
  const { state, actions } = useMenuViewModel({ providerId, navigation: { onBack, onAddToCart, onViewCart } });
  // render state.*, call actions.* — screen props and callbacks are exactly what App.jsx already passes
}
```

## 3. Traceability: screen → ViewModel → repository/services → data

| View | ViewModel | Repository / services | Models | Data |
|---|---|---|---|---|
| `HomeScreen` | `useHomeViewModel` | `fetchCuisines`, `fetchFeaturedRestaurants` | Cuisine, Restaurant | `mockDataSource` → `mockData` |
| `BrowseRestaurantsScreen` + `RestaurantMap` | `useBrowseRestaurantsViewModel` | `fetchRestaurants`, `fetchCuisines`; services `locationService` (via `useUserLocation`), `mapsConfig`, `deviceSettings`; utils `geo`, `validation` | Restaurant, Cuisine, Coordinates | same |
| `RestaurantDetailsScreen` | `useRestaurantDetailsViewModel` | `fetchMenu` | Restaurant, MenuItem | same |
| `MenuScreen` (+ `FoodDetailsModal`) | `useMenuViewModel` | `fetchMenu` | Restaurant, MenuItem | same |

Swapping the mock data for a real backend means calling `setDataSource(...)` with an object that has
`fetchProviders`, `fetchProviderById`, `fetchMenuItems`. No screen or ViewModel changes
(see `__tests__/dataLayer.verify.test.js` and `repositoryModels.test.js`).

## 4. GPS and Google Maps in the architecture

- **GPS:** `locationService` (device API: permission, services check, timeout) → `useUserLocation` (state) →
  `useBrowseRestaurantsViewModel` (decides when to read the location, sorts with `utils/geo`, maps errors to an action:
  retry / open settings) → View shows the chip, the message and the buttons. Location is read **only** after a user tap.
- **Maps:** `mapsConfig` (is a key configured, can the native module load) → ViewModel (availability, marker groups,
  selection, approximate-location flag, blue-dot decision) → `RestaurantMap` is a **pure View**: everything arrives
  as props, its only own state is the widget's load lifecycle (`useMapLoadState`: loading → ready, or error after 15 s).
- **Demo coordinates** are district-level approximations tagged `locationSource: 'demo-district'`; the UI says
  "approximate" and never presents them as exact restaurant addresses.

## 5. How the architecture is enforced and tested

| Evidence | Where | What it proves |
|---|---|---|
| **Architecture guard** | `__tests__/architecture.test.js` (+ `support/architectureRules.js`) | Reads the real files (syntax tree, not text search) and fails if a View imports a repository/service/data/util/model, a ViewModel imports UI, a Model imports React or an upper layer, or a Repository imports a screen/ViewModel/component. 31 tests, including proof that it catches every import form and raises no false alarms. |
| **ViewModel tests** | `use*ViewModel.test.jsx` | The logic runs and is tested **without rendering any screen**. |
| **View tests** | `HomeScreen.test.jsx`, `MenuScreen.test.jsx`, `Browse*.test.jsx`, `RestaurantMap.test.jsx` | The screens render the ViewModel's state and forward taps with the same callbacks as before. |
| **Real-app journeys** | `__tests__/navigationFlows.test.jsx` | Drives the real, unmodified `App.jsx`: Login → Home → Browse → Details → Menu → food details → Add to Cart → cart, Back at every step, and links into other students' screens. |
| **Mutation checks** | recorded in `docs/TEST_BASELINE.md` | Each stage's tests were shown to fail when the behaviour was deliberately broken. |

**Adding a new screen:** create `src/viewmodels/useXViewModel.js` (picked up automatically by the guard), build the
View, and add the screen file to `SCREEN_VIEWMODELS` in `__tests__/support/architectureRules.js`.

Run: `npm test` (everything) or `npx jest architecture` / `npx jest navigationFlows`.

## 6. Live demonstration script for the professor

1. Show this file's diagram and the traceability table.
2. `npx jest architecture` → the layering is checked automatically against the real code.
3. Open `src/screens/MenuScreen.jsx` (imports only UI + its ViewModel) next to `src/viewmodels/useMenuViewModel.js`
   (no UI imports) and `src/models/MenuItem.js` (no React).
4. `npx jest useMenuViewModel` → the menu logic is tested with no screen at all.
5. `npx jest navigationFlows` → real user journeys through the existing `App.jsx`.
6. Change the data source in a test (`setDataSource`) → data changes, no screen changes.
7. On the phone (Expo Go): Login → Home → Browse → Details → Menu → Add to Cart.

## 7. Limits and open items (honest status)

- **Not device-verified:** GPS "Nearest to you" (earlier diagnostics reportedly showed Android Location Services were
  off; to be re-tested with them on) and the Google map (needs a development build and your key). All related tests use
  mocks.
- **Temporary diagnostics:** 17 `TEMP-DIAG` lines (in `useBrowseRestaurantsViewModel`, `useUserLocation`,
  `locationService`) plus `src/utils/diag.js` stay until GPS is verified on the phone, then must be removed.
- **One documented exception** in the guard: `restaurantRepository` imports `constants/images` for the legacy synchronous
  `getCuisines()`, which other modules may rely on and which must not change.
- **Known defect outside Student 1's code (reported, not fixed):** in `App.jsx` the "Different restaurant" cart rule never
  fires through the normal Details → Menu path, so one cart can hold items from two restaurants. In
  `navigationFlows.test.jsx` it is recorded by two opposite tests: a `test.failing` that states the intended rule (Jest reports
  it as passed while the defect exists, and FAILS it once the defect is fixed, "Failing test passed even though it was
  supposed to fail", so `.failing` must then be removed by hand) and a normal test that documents today's behaviour (delete it
  after the fix). The defect belongs to the owner of the cart/`App.jsx`.
- **Synchronous repository API:** 7 of its 8 functions are byte-identical to the delivered original. `getMenuSections` now
  delegates to a shared helper; its output is identical for all delivered data, and the only difference is that an item with no
  category is grouped under "Other" instead of `undefined`. Nothing outside the tests calls it.
- **`@babel/parser`** (used by the architecture guard) is a transitive dependency of the Expo/Jest tooling and is not listed in
  `package.json`.
- **`App.jsx` is still the shared monolith** (navigation + cart + group + user state). Extracting navigation would need
  the whole team's agreement, so it was not touched.
- **Git:** this folder is not a repository and the official repository/branch is still to be confirmed with the team;
  no Git operation has been performed.
