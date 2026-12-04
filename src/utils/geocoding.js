import { haversineKm } from './geo.js';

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

    reliable: Boolean(point) && PRECISE_TYPES.includes(locationType) && !partialMatch,
    kmFromCurrentDemoPoint: point ? haversineKm(provider, point) : null,
  };
}
