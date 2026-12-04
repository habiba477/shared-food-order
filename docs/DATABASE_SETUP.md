# Akeela database setup

Akeela uses the same storage split practised in Mobile Development Lab 06:

- AsyncStorage: small, non-sensitive preferences.
- SQLite (`expo-sqlite`): local group orders, cart rows, orders and pending sync work.
- SecureStore + AsyncStorage: encrypted Supabase Auth session storage.
- Supabase Postgres: shared profiles, restaurants, menus, group orders, participants, carts and orders.
- Supabase Storage: profile images, restaurant images, and private complaint attachments.
- NetInfo: retries pending changes when the device reconnects.

## 1. Install dependencies

Run `npm install` in the project folder. This installs the added `expo-image-picker` package and its Expo SDK 57 dependencies. Then restart Expo after setting environment variables.

## 2. Configure the app

Copy `.env.example` to `.env.local` and set:

```env
EXPO_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_your_key
GOOGLE_MAPS_ANDROID_API_KEY=your-google-maps-android-key
```

The Google Maps Android key is read by the native config plugin during an Android build. Expo Go cannot use Akeela’s app-specific key; install the Akeela development build to test Maps. The Supabase publishable key is read by the mobile client.

## 3. Create the cloud tables and policies

In Supabase Dashboard, open SQL Editor and run `supabase/schema.sql`.

Then run `supabase/seed.sql` to add the restaurant and menu data currently shipped with Akeela. The seed can be run again safely.

After the original schema and seed, run `supabase/migrations/20261203_phase2_enhancements.sql`, then `supabase/migrations/20261203_saved_addresses.sql`, then `supabase/migrations/20261203_complaint_image_attachments.sql`. The Phase 2 migration adds profile contact fields, group-scoped cart rows, complaints and private complaint attachments. The saved-address migration adds an account-linked address book, preserves each existing default address, and ensures signed-in users can manage only their own profile row. The complaint-image migration adds multi-image attachment paths while preserving the first-image compatibility column. Existing local SQLite databases add the new `group_id` column when the app starts.

The schema enables Row Level Security. Restaurant and menu rows are readable by app users; profiles, group orders, participants, carts and orders have user/member policies.

## 4. Authentication

Email/password sign-up and sign-in use Supabase Auth. Keep email confirmation enabled for a real deployment. A new account may need to confirm its email before it can sign in.

## 5. Local and cloud behaviour

Profile, group, solo-cart, group-cart, complaint, and order changes are written to SQLite and queued in `pending_sync`. Solo carts and each group cart use separate scopes. When NetInfo reports a working connection, `syncPending()` sends queued rows with `upsert` and a stable id. A queue row is removed only after Supabase confirms the write. This makes retrying safe if a response is lost. Orders and order items use the same queue.

The local SQLite database is private to the installed app. Removing the app removes its local copy; cloud rows remain in Supabase.

## 6. Storage buckets

The schema creates `avatars` and `restaurant-images`; the Phase 2 migration creates the private `complaint-attachments` bucket. Avatar and complaint uploads must use a folder named with the signed-in user's id. Restaurant images are public read-only files; upload them from a trusted dashboard/admin workflow.

## 7. Run and test

```bash
npm install
npm test
npm run test:group
npx expo start
```

Test sign-up, sign-in, profile edits, group creation and joining with two accounts, separate solo and group carts, adding/editing/deleting multiple saved addresses, choosing a saved address at checkout, image-only complaint attachments, nearby search and order history. Then turn off Wi-Fi, add or change cart items, close and reopen the app, turn Wi-Fi back on, and check the `group_orders`, `group_members`, `cart_items`, `orders` and `order_items` tables in Supabase.

A device/emulator test is still required for the final offline/reconnect check; a static source review cannot prove the device's network and native SQLite behaviour.


## Phase 2 database update

After running `supabase/schema.sql` on a fresh project, run `supabase/PHASE2_DATABASE_UPDATE.sql` once in Supabase Dashboard → SQL Editor. It creates the Phase 2 profile address fields, complaint table and attachment bucket, adds the demo tracking flag, and grants the authenticated role the table privileges required by the RLS policies. The policies continue to scope profile, cart, order, complaint, and attachment access to the signed-in user or their group membership.

Saved delivery addresses are stored in `profiles.saved_addresses` (JSONB), with `profiles.default_address_id` identifying the default. `profiles.address` stores the default address as a simple text field for compatibility with profile views. Order delivery demo status is stored in `orders.demo_tracking` and `orders.status`.
