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

## OpenStreetMap and Nearby Restaurants: device/cloud steps still required

The restaurant map display now uses Leaflet in `react-native-webview` with OpenStreetMap tiles. Google Maps Android key configuration is no longer needed for map rendering. Keep `.env.local` intact as supplied; Supabase and other project credentials were not edited. Rebuild the Android development app after installing the WebView dependency:

```powershell
npx expo install react-native-webview
npm install
npx expo run:android
```

The OpenStreetMap public tile service requires visible attribution and follows its usage policy. For production scale, use a suitable tile provider or self-hosted tiles. Delivery map visualization currently draws a straight-line connection, not turn-by-turn directions. Restaurant seed coordinates are approximate district points and must be replaced with verified venue coordinates before launch.

Nearby restaurant discovery now queries OpenStreetMap data through the Overpass API from the Supabase Edge Function. No Google Places key is needed. Deploy the updated function:

```powershell
supabase functions deploy nearby-restaurants
```

If the old `GOOGLE_PLACES_API_KEY` secret is not used by any other Edge Function, it can be removed after verifying the target project:

```powershell
supabase secrets unset GOOGLE_PLACES_API_KEY
```

The public Overpass service is shared infrastructure; nearby search is user-triggered and capped to a 10 km radius. Production use should add caching and/or use a managed endpoint.
## Verification notes

- Earlier project validation notes are retained in the engineering log; this OpenStreetMap source update itself has not been run in a native build because `node_modules` and `android/` are omitted from the supplied ZIP.
- OpenStreetMap tile rendering, live GPS, Overpass API availability and usage policy, and Supabase Edge Function deployment require testing against the Android device and Supabase/Google Cloud projects. They cannot be truthfully marked as device-verified from source edits alone.
