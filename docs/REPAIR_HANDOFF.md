# Akeela repair handoff

This update keeps the existing application structure, Supabase authentication, complaint image upload/sync, and screen design in place.

## Code fixes included

- Supabase restaurant rows now retain stored coordinates when present. For the seven seeded demo restaurants, missing coordinates and delivery metadata fall back to the project's existing district-level demo data. The map continues to label these as approximate rather than presenting them as exact venue pins. The new `supabase/migrations/20261204_restaurant_map_and_fees.sql` adds the location, display, and optional fee columns for an existing database.
- Restaurant cards no longer render missing delivery metadata as `undefined`.
- Current-location lookup first checks for a recent last-known device position, then requests a fresh high-accuracy position. Location permission remains foreground-only.
- The nearby-search screen now uses customer-friendly wording and does not expose Supabase/Google configuration details in the error message.
- The phone field is labelled **Mobile number**. Validation distinguishes a supported prefix with fewer than 11 digits from an unsupported prefix, and still normalizes valid local numbers to `+20`.
- Checkout now includes a **delivery fee of EGP 25.00** and a **service fee of 5% of the food subtotal**. The amounts are provisional defaults because no final fee schedule was supplied. They are centralized in `src/config/orderFees.js`; replace them with the agreed business amounts before launch. Optional restaurant-specific `delivery_fee` and `service_fee` database values can override the defaults, stored as integer piasters (100 piasters = EGP 1).
- The order total saved locally and synced to the database includes both fees.
- When an order is successfully saved, its cart is cleared immediately.
- Adding an item from another restaurant now asks whether to replace the existing solo cart. Group orders remain tied to their selected restaurant.
- Delivered orders show all four progress checkpoints as complete and do not show a current-step label.
- Customer-facing database and connectivity errors no longer mention Supabase configuration or database permission codes.

## Google Maps and Nearby Restaurants: device/cloud steps still required

Before testing the database-backed restaurant map, run `supabase/migrations/20261204_restaurant_map_and_fees.sql` in the Supabase SQL Editor. It adds latitude/longitude columns and fills the seven seeded demo rows with clearly labelled approximate district coordinates. Real venue pins should replace these approximate coordinates before production.

The delivered `.env.local` contains a non-empty `GOOGLE_MAPS_ANDROID_API_KEY`. The source config passes it to the `react-native-maps` Android config plugin. However, a key is embedded in the native Android binary at build time, so the installed app must be rebuilt after this project update:

```powershell
npm install
npx expo run:android
```

For a gray/blank Google map after rebuilding, verify in Google Cloud that **Maps SDK for Android** is enabled, billing is active, and the Android-restricted key allows package `com.sharedfoodorder.app` plus the SHA-1 fingerprint of the certificate that signed the installed APK.

Nearby restaurant discovery uses a separate server-side key. It is intentionally not placed in `.env.local` or the mobile bundle. In the Supabase project, set `GOOGLE_PLACES_API_KEY` as a function secret and deploy the function:

```sh
supabase secrets set GOOGLE_PLACES_API_KEY=YOUR_PLACES_API_KEY
supabase functions deploy nearby-restaurants
```

The key must have Places API (New) enabled and should be restricted to that API. The app can call nearby search only after the function is deployed and the secret is set. The mobile `.env.local` does not contain a `GOOGLE_PLACES_API_KEY`; it may already be configured remotely, which cannot be confirmed from this ZIP alone.

## Verification notes

- The focused Node validation and fee tests pass.
- The full `npm run test:group` suite could not fully execute in this environment because `npm ci` timed out before dependencies were installed. Tests that do not need the missing packages ran, but tests importing `react-native-url-polyfill` or `jsqr` could not load.
- Google Maps rendering, live GPS, Google Places billing/key permissions, and Supabase Edge Function deployment require testing against the user's Android device and Supabase/Google Cloud projects. They cannot be truthfully marked as device-verified from source edits alone.
