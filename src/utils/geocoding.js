import { haversineKm } from './geo.js';

// Pure helpers for reviewing Google Geocoding API responses. Used by
// scripts/geocodeAddresses.js (run on a developer PC, not part of the app).

// ROOFTOP and RANGE_INTERPOLATED are address-level results. GEOMETRIC_CENTER
// (e.g. a street or area centre) and APPROXIMATE are not precise enough to be
// called a restaurant location.
const PRECISE_TYPES = ['ROOFTOP', 'RANGE_INTERPOLATED'];

export function summarizeGeocodeResponse(provider, response) {
  const base = { providerId: provider.providerId, name: provider.name, address: provider.address };

  if (!response || response.status !== 'OK' || !Array.isArray(response.results) || !response.results[0]) {
    return {
      ...base,
      ok: false,
      status: response?.status ?? 'NO_RESPONSE',
      note: response?.error_message ? 'Google returned an error message (see console).' : undefined,
    };
  }

  const best = response.results[0];
  const location = best.geometry?.location;
  const point = location ? { latitude: location.lat, longitude: location.lng } : null;
  const locationType = best.geometry?.location_type ?? 'UNKNOWN';
  const partialMatch = Boolean(best.partial_match);

  return {
    ...base,
    ok: Boolean(point),
    status: response.status,
    formattedAddress: best.formatted_address ?? null,
    candidate: point,
    locationType,
    partialMatch,
    // "reliable" is only a hint for a human reviewer; it is NOT proof that a restaurant exists there.
    reliable: Boolean(point) && PRECISE_TYPES.includes(locationType) && !partialMatch,
    kmFromCurrentDemoPoint: point ? haversineKm(provider, point) : null,
  };
}
