
import { isValidCoordinates as isValidCoordinate } from '../models/Coordinates';

const EARTH_RADIUS_KM = 6371;

export const MAX_NEAREST_DISTANCE_KM = 15;

export { isValidCoordinate };

const toRadians = (degrees) => (degrees * Math.PI) / 180;

export function haversineKm(from, to) {
  if (!isValidCoordinate(from) || !isValidCoordinate(to)) return null;

  const dLat = toRadians(to.latitude - from.latitude);
  const dLon = toRadians(to.longitude - from.longitude);

  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(from.latitude)) *
      Math.cos(toRadians(to.latitude)) *
      Math.sin(dLon / 2) ** 2;

  return (
    2 *
    EARTH_RADIUS_KM *
    Math.asin(Math.min(1, Math.sqrt(a)))
  );
}

export function withDistances(providers, origin) {
  return providers
    .map((provider, index) => ({
      provider: {
        ...provider,
        distanceKm: haversineKm(origin, provider),
      },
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

// Filters already-calculated distances without recalculating them.
// Invalid or unavailable distances are excluded from nearby results.
export function filterWithinDistance(
  providers,
  maxDistanceKm = MAX_NEAREST_DISTANCE_KM,
) {
  if (
    !Number.isFinite(maxDistanceKm) ||
    maxDistanceKm < 0 ||
    !Array.isArray(providers)
  ) {
    return [];
  }

  return providers.filter(
    (provider) =>
      Number.isFinite(provider?.distanceKm) &&
      provider.distanceKm >= 0 &&
      provider.distanceKm <= maxDistanceKm,
  );
}

export function formatDistance(km) {
  if (typeof km !== 'number' || !Number.isFinite(km) || km < 0) {
    return null;
  }

  if (km < 1) return `${Math.round(km * 1000)} m`;
  if (km < 10) return `${km.toFixed(1)} km`;

  return `${Math.round(km).toLocaleString('en-US')} km`;
}

export function getDistanceLabel(provider) {
  if (!provider || !('distanceKm' in provider)) return undefined;

  const distance = formatDistance(provider.distanceKm);

  if (!distance) return 'Distance unavailable';

  // Demo-district coordinates are approximate, not verified venue pins.
  return provider.locationSource === 'demo-district'
    ? `~${distance}`
    : distance;
}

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
        coordinate: {
          latitude: provider.latitude,
          longitude: provider.longitude,
        },
        providers: [],
      });
    }

    groups.get(key).providers.push(provider);
  });

  return {
    groups: [...groups.values()],
    withoutCoordinates,
  };
}
