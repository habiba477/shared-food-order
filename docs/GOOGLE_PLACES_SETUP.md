# Nearby restaurant search

Akeela uses the device's foreground location and Google Places API (New) Nearby Search to show real restaurant listings around the user. These listings are for discovery and map navigation only. They are not connected to Akeela's seeded restaurant menus, so the app does not allow checkout from a Google Places listing.

## Supabase function

The app calls the `nearby-restaurants` Supabase Edge Function. The Google API key stays in the function's server environment and is not included in the JavaScript bundle.

1. In Google Cloud, enable Places API (New) on the same project used for Maps Platform billing.
2. Create a dedicated key for this function. Restrict it to Places API (New), set usage quotas, and monitor billing.
3. Set the key as a Supabase function secret:

   ```sh
   supabase secrets set GOOGLE_PLACES_API_KEY=your_key
   ```

4. Deploy the function:

   ```sh
   supabase functions deploy nearby-restaurants
   ```

5. Sign in to Akeela, open Restaurants, then choose **Find nearby restaurants**. Allow location access when the phone asks.

The function searches within a 5 km radius by default, capped at 10 km, and requests only the fields used by the list. Google requires a field mask for Nearby Search; requesting fewer fields avoids unnecessary data and helps control billing. See [Nearby Search (New)](https://developers.google.com/maps/documentation/places/web-service/nearby-search) and [Google Maps Platform API key security](https://developers.google.com/maps/api-security-best-practices).

The search uses the signed-in Supabase client. Keep the function JWT verification enabled. Never put the Google key in `EXPO_PUBLIC_*` variables or commit it to the repository.
