# OpenStreetMap setup (Akeela map views)

Akeela renders its map screens using Leaflet in `react-native-webview` and OpenStreetMap tiles.
The implementation is a presentational component: coordinates, marker metadata, and route points
are supplied by the screens/ViewModels, in line with the course labs' component-props and
feature architecture patterns.

## Dependency and native build

Install the SDK-matched WebView package with:

```powershell
npx expo install react-native-webview
```

Because WebView includes native code, rebuild the Android development client after installing
or changing this dependency:

```powershell
npx expo run:android
```

## Map data and attribution

The map tiles are provided by `https://tile.openstreetmap.org` and rendered with Leaflet 1.9.4.
Keep the visible OpenStreetMap attribution. The public tile service is subject to its usage policy;
for production traffic, choose a tile provider or self-host tiles as appropriate.

## Map components

- `RestaurantMap.jsx`: interactive browse map, marker selection, user location and selected group.
- `RestaurantLocationMap.jsx`: read-only restaurant detail map.
- `DeliveryRouteMap.jsx`: restaurant and destination pins with a straight-line visual connection.

The delivery connection is not turn-by-turn routing. GPS permission and coordinate acquisition remain
handled by the existing location service. Supabase configuration and storage flows are unchanged.
