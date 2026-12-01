import { isValidCoordinates as isValidCoordinate } from '../models/Coordinates';

// Pure geographic helpers (no device access), used for "Nearest to you".

const EARTH_RADIUS_KM = 6371;

export { isValidCoordinate };

const toRadians = (degrees) => (degrees * Math.PI) / 180;

// Great-circle distance in kilometres between two { latitude, longitude } points.
// Returns null if either point is not a valid coordinate.
export function haversineKm(from, to) {
  if (!isValidCoordinate(from) || !isValidCoordinate(to)) return null;

  const dLat = toRadians(to.latitude - from.latitude);
  const dLon = toRadians(to.longitude - from.longitude);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(from.latitude)) * Math.cos(toRadians(to.latitude)) * Math.sin(dLon / 2) ** 2;

  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(a)));
}

// Adds `distanceKm` to each provider (null when the provider has no valid
// coordinates) and returns them sorted nearest first. Providers without
// coordinates go last, keeping their original relative order. Input is not mutated.
export function withDistances(providers, origin) {
  return providers
    .map((provider, index) => ({
      provider: { ...provider, distanceKm: haversineKm(origin, provider) },
      index,
    }))
    .sort((a, b) => {
      const da = a.provider.distanceKm;
      const db = b.provider.distanceKm;
      if (da === null && db === null) return a.index - b.index;
      if (da === null) return 1;
      if (db === null) return -1;
      return da - db || a.index - b.index;
    })
    .map((entry) => entry.provider);
}

// "850 m", "3.2 km", "42 km", "1,234 km"
export function formatDistance(km) {
  if (typeof km !== 'number' || !Number.isFinite(km) || km < 0) return null;
  if (km < 1) return `${Math.round(km * 1000)} m`;
  if (km < 10) return `${km.toFixed(1)} km`;
  return `${Math.round(km).toLocaleString('en-US')} km`;
}

// Label for a restaurant card, e.g. "~3.2 km". Returns undefined when no distance
// was calculated (the provider has no `distanceKm` property at all), and
// "Distance unavailable" when it was calculated but the provider has no usable
// coordinates. Demo coordinates are marked with "~" because they are approximate.
export function getDistanceLabel(provider) {
  if (!provider || !('distanceKm' in provider)) return undefined;
  const distance = formatDistance(provider.distanceKm);
  if (!distance) return 'Distance unavailable';
  return provider.locationSource === 'demo-district' ? `~${distance}` : distance;
}

// Groups restaurants for the map. Restaurants with the same coordinates share one
// marker (demo data places several restaurants at the same district centre).
// Restaurants without valid coordinates are returned separately.
export function groupByLocation(providers) {
  const groups = new Map();
  const withoutCoordinates = [];

  providers.forEach((provider) => {
    if (!isValidCoordinate(provider)) {
      withoutCoordinates.push(provider);
      return;
    }
    const key = `${provider.latitude},${provider.longitude}`;
    if (!groups.has(key)) {
      groups.set(key, {
        key,
        coordinate: { latitude: provider.latitude, longitude: provider.longitude },
        providers: [],
      });
    }
    groups.get(key).providers.push(provider);
  });

  return { groups: [...groups.values()], withoutCoordinates };
}
