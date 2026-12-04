# Akeela application architecture

Akeela uses Model-View-ViewModel across its screen flows. `App.jsx` is the composition root: it owns navigation, signed-in session coordination and top-level cart/order state. It should not contain field validation or screen-specific presentation decisions.

## Layers

| Layer | Responsibility | Examples |
|---|---|---|
| View | Renders state, styles the screen and forwards actions | `src/screens`, `src/components` |
| ViewModel | Owns form state, validation, loading/error states and user actions | `src/viewmodels` |
| Repository | Loads and saves app data, maps remote/local records into app models | `src/repositories` |
| Model | Defines plain domain data and business rules | `src/models` |
| Service | Wraps device and platform capabilities | `src/services` |
| Local data | Persists account, group, cart, order and pending changes | `src/services/database.js` |
| Cloud data | Stores shared user, restaurant, group, cart and order data | Supabase Postgres and Storage |

The screen-to-ViewModel mapping is maintained in `__tests__/support/architectureRules.js` and covers all 22 application screens. The architecture test checks screen, ViewModel, repository, model and component import boundaries. Repositories can call lower-level services, but screens cannot bypass their ViewModels to fetch data. `App.jsx` remains the composition root for navigation and session-level state.

## Screen ownership

Every application screen has a corresponding ViewModel, including authentication, restaurant discovery, nearby discovery, group creation and joining, group details, participants, solo and group carts, delivery addresses, tracking, order history, profile, settings, notifications and complaints. UI elements such as `RestaurantMap` remain presentation-only components.

## Local-first storage and sync

SQLite stores the signed-in user's profile, saved address, solo cart, a separate cart for every group, cached groups, order history and complaints. Pending writes are stored in `pending_sync`. NetInfo triggers retries when connectivity returns. The Supabase session uses encrypted storage backed by Expo SecureStore and AsyncStorage. The Supabase publishable key is the only Supabase key used by the mobile app. Group and order tracking screens subscribe to realtime changes while online.

## Google and device features

- Google Maps remains the map display for Akeela's known menu providers.
- Nearby discovery requests foreground device location and calls the `nearby-restaurants` Supabase Edge Function. The function calls Google Places API (New) with a server-side key. Those Google listings are discovery-only and cannot be checked out through Akeela because they do not have Akeela menu data.
- The camera is used for group invitation QR scanning. Complaint attachments come from the phone's image library and accept JPG, PNG and WEBP files.

## Testing and verification

Run `npm test` for the Jest and React Native Testing Library suite, and `npm run test:group` for the Node test suite. `tests/phase2Validation.test.mjs` covers Egyptian phone validation, address validation and the 24-hour group deadline rule. Device tests are still required for location permissions, camera capture, SQLite persistence, reconnect sync and Supabase RLS behaviour.

## External setup still required

1. Run `supabase/migrations/20261203_phase2_enhancements.sql`, `supabase/migrations/20261203_saved_addresses.sql`, and `supabase/migrations/20261203_complaint_image_attachments.sql` after the original schema and seed.
2. Set `GOOGLE_PLACES_API_KEY` as a Supabase Edge Function secret and deploy `supabase/functions/nearby-restaurants` as described in `docs/GOOGLE_PLACES_SETUP.md`.
3. Configure the app's Supabase URL and publishable key. Configure the Android Maps key separately for native map tiles.

Remote push notifications, live courier GPS and Google Calendar event creation are not implemented. The labs cover in-app data, Camera, GPS, local storage and testing but do not teach a remote push-notification implementation. The activity feed therefore displays saved order/group activity only.
