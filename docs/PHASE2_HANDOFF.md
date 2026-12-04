# Akeela Phase 2 implementation handoff

This file describes the implementation changes in this working copy. The submitted Phase 1 PDF was used as a reference and was not edited.

## Implemented in the application

- Added a ViewModel for each of the 23 screens and updated the architecture guard's screen-to-ViewModel map.
- Kept `App.jsx` as the application composition root for navigation and session-level state. Screen-specific form validation and presentation state belong in ViewModels; data access belongs in repositories and services.
- Kept the existing Akeela theme and component structure. NativeWind is configured with the Akeela colour tokens and is used for screen layouts and new screen UI. Existing `StyleSheet` rules remain where they preserve the Phase 1 design.
- Connected authentication to Supabase Auth. The unused demo-login service and sample demo-account record were removed.
- Added Egyptian mobile validation and normalization to the `+20` format. Profile phone and saved delivery address are stored locally and synchronized to the profile row.
- Added a My Groups screen with All, Active and Closed filters. It lists groups created by or joined by the signed-in user, with restaurant, role, participants, code and deadline.
- Added group-cart review from a saved group. Solo cart and each group cart use separate SQLite and cloud scopes. Closed or expired groups are read-only and cannot accept new menu selections.
- Added account-specific order history, reorder support, order status display and a realtime subscription for order status updates.
- Replaced sample activity rows with an in-app feed derived from the user's stored orders and groups.
- Added a complaint form with validation and image-library attachments, restricted to JPG, PNG and WEBP files. Complaints with up to five gallery images are uploaded to Supabase Storage and recorded in Supabase only when the online submission succeeds; offline submissions receive an explicit reconnect message.
- Added real nearby restaurant discovery using foreground device location and Google Places API (New) through a Supabase Edge Function.
- Added a multi-address account address book, checkout address selection, and a timed delivery-progress demo for newly placed orders. Google listings are discovery-only because they do not have Akeela menu data.
- Kept the existing QR-camera group invitation flow and Google Maps map display.
- Added tests for Egyptian phone validation, saved-address validation, and the 24-hour deadline rule.

## Requires configuration before live use

1. The delivered `.env.local` is already populated for this local setup. Keep it when extracting the ZIP. For another machine, copy `.env.example` to `.env.local` and enter that machine's Supabase URL, publishable key and Google Maps Android key.
2. If the original database schema and seed were already applied, run `supabase/PHASE2_DATABASE_UPDATE.sql` once in the Supabase SQL Editor. This consolidated, repeatable script includes the Phase 2 changes, address/complaint storage, required grants and RLS policies, and order tracking persistence.
3. Configure `GOOGLE_PLACES_API_KEY` as a Supabase Function secret and deploy `supabase/functions/nearby-restaurants` before using nearby search. The function keeps the Google Places key server-side.
4. Run `npm install`, then `npm test` and `npm run test:group`. Build and test on a real Android device because camera, GPS, native Maps, SQLite and network permissions cannot be verified by static source inspection.

## Intentionally not included

- Google Calendar event creation was optional, so the group deadline remains a validated date/time text field. It rejects past times and any deadline more than 24 hours ahead.
- Remote push notifications were not added because the supplied coursework labs cover in-app state and local notifications were not demonstrated as a supported push workflow. The Activity screen is an in-app feed only.
- Courier GPS is not part of the supplied backend. Newly placed orders use a local timed delivery-progress demo; live backend status updates take over when received.
- No app deployment, EAS build submission, or production release was performed.

## Verification performed for this handoff

- 8 focused Node tests passed for the new group-sync ownership rule, demo order progression, cancellation status, Egyptian phone validation, delivery-address validation and group deadline rules. The complete group suite could not load because project dependencies are not installed in this build environment (`react-native-url-polyfill` and `jsqr` were missing).
- A TypeScript parser scan checked the app JavaScript, JSX and TypeScript sources and reported no syntax errors or missing relative imports. A screen import-boundary scan found no screen-to-data/service/utility-layer violations.
- `package.json`, `package-lock.json`, `app.json` and `tsconfig.json` passed JSON parsing.
- The complete Jest and group test suites still need to be run after `npm install` on the development machine.
- Run the consolidated `supabase/PHASE2_DATABASE_UPDATE.sql` after the base schema before testing remote saved addresses and complaints with image attachments.
- Google Maps can be previewed in Expo Go using Expo Go's embedded key. Build Akeela (`npm run android:dev`) to test the app-specific Google Maps key from `.env.local` in Akeela's own native binary.
- Confirm the Maps SDK for Android is enabled for the Google Cloud project and that the key's Android package/SHA-1 restrictions match the installed build.


## Follow-up fixes

- `src/viewmodels/useOrderTrackingViewModel.js` publishes order updates from an effect, not from inside a state updater, avoiding the React cross-component update warning.
- Demo order progress is elapsed-time based and persisted locally/cloud-side. It resumes at the correct step after app restarts.
- The delivery tracking screen renders a Google Map during the “Out for delivery” step. Restaurant pins remain approximate for the fictional sample restaurants; saved addresses can store a current-location map pin from the address form.
- Cancellation is available only while the order is still “Order placed”; it disappears when preparation starts.
- Order history filters use compact chips and the Reorder action is no longer nested inside the order-opening touch target.
- Profile and complaint submissions now show success only after cloud sync succeeds, and ask the user to reconnect when offline. Supabase `42501` errors are surfaced as database-permission issues rather than being mislabeled as offline.
- Apply `supabase/PHASE2_DATABASE_UPDATE.sql` after the base schema to install the required table grants, RLS policies, profile address compatibility column, and `orders.demo_tracking`.

- Group sync now inserts only the signed-in user’s own `group_members` row, matching the database RLS policy. A rejected pending item no longer blocks unrelated profile, complaint, order or cart records from syncing.
