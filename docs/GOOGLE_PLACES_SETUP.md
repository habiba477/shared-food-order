# Nearby restaurant search (OpenStreetMap)

Akeela uses the device's foreground location and OpenStreetMap data to show nearby restaurant listings. Search is served by the `nearby-restaurants` Supabase Edge Function, which queries the Overpass API. No Google Places API key is required. These listings are for discovery and map navigation only; they are not connected to Akeela's seeded restaurant menus, so checkout is not available from an external OSM listing.

## Supabase function

Deploy the function after pulling the updated project files:

```sh
supabase functions deploy nearby-restaurants
```

No `GOOGLE_PLACES_API_KEY` function secret is needed. If the old secret is no longer used by any other Edge Function, you may remove it from the linked Supabase project:

```sh
supabase secrets unset GOOGLE_PLACES_API_KEY
```

Confirm the target project before approving the CLI prompt. Do not unset it if another function still depends on it.

## App usage

Sign in to Akeela, open Restaurants, choose **Find nearby restaurants**, and allow foreground location access. The function searches around the submitted coordinates, with a 5 km default radius and a 10 km maximum. It returns OSM nodes, ways, and relations tagged `amenity=restaurant`.

## Usage considerations

The public Overpass API is shared infrastructure. Nearby search is user-triggered, not called on every pan/zoom. Avoid rapid repeated requests; for production traffic, implement caching and consider a managed Overpass provider or self-hosting. OSM data coverage varies by area. Listings may have missing names, addresses, or coordinates, and they remain external discovery-only listings.

OpenStreetMap attribution must remain visible on the map. The public tile service and Overpass API have usage policies; review them before production deployment.
