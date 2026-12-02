# Akeela database setup

Akeela uses the same storage split practised in Mobile Development Lab 06:

- AsyncStorage: small, non-sensitive preferences.
- SQLite (`expo-sqlite`): local group orders, cart rows, orders and pending sync work.
- SecureStore + AsyncStorage: encrypted Supabase Auth session storage.
- Supabase Postgres: shared profiles, restaurants, menus, group orders, participants, carts and orders.
- Supabase Storage: profile images and restaurant image files.
- NetInfo: retries pending changes when the device reconnects.

## 1. Install dependencies

Run `npm install` in the project folder. This resolves the added Expo/Supabase packages and refreshes the lockfile to match `package.json`. Then restart Expo after setting environment variables.

## 2. Configure the app

Copy `.env.example` to `.env` and set:

```env
EXPO_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_your_key
```

Only the publishable key belongs in the mobile app. Never add a Supabase secret/service-role key or the database password to an `EXPO_PUBLIC_` variable.

## 3. Create the cloud tables and policies

In Supabase Dashboard, open SQL Editor and run `supabase/schema.sql`.

Then run `supabase/seed.sql` to add the restaurant and menu data currently shipped with Akeela. The seed can be run again safely.

The schema enables Row Level Security. Restaurant and menu rows are readable by app users; profiles, group orders, participants, carts and orders have user/member policies.

## 4. Authentication

Email/password sign-up and sign-in use Supabase Auth. Keep email confirmation enabled for a real deployment. A new account may need to confirm its email before it can sign in.

## 5. Local and cloud behaviour

Group and cart changes are written to SQLite and queued in `pending_sync`. When NetInfo reports a working connection, `syncPending()` sends queued rows with `upsert` and a stable id. A queue row is removed only after Supabase confirms the write. This makes retrying safe if a response is lost. Orders and order items use the same queue.

The local SQLite database is private to the installed app. Removing the app removes its local copy; cloud rows remain in Supabase.

## 6. Storage buckets

The schema creates `avatars` and `restaurant-images`. Avatar uploads must be stored under a folder named with the signed-in user's id. Restaurant images are public read-only files; upload them from a trusted dashboard/admin workflow.

## 7. Run and test

```bash
npm install
npm test
npm run test:group
npx expo start
```

Test sign-up, sign-in, group creation and joining with two accounts. Then turn off Wi-Fi, add or change cart items, close and reopen the app, turn Wi-Fi back on, and check the `group_orders`, `group_members`, `cart_items`, `orders` and `order_items` tables in Supabase.

A device/emulator test is still required for the final offline/reconnect check; a static source review cannot prove the device's network and native SQLite behaviour.
