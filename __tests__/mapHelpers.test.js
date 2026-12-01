// Step 5 verification: pure helpers for the map and the geocoding review tool.
// No network access and no Google API is used here.
import { providers } from '../src/data/mockData';
import { getDistanceLabel, groupByLocation } from '../src/utils/geo';
import { summarizeGeocodeResponse } from '../src/utils/geocoding';

describe('groupByLocation', () => {
  test('groups restaurants that share a point and separates ones without coordinates', () => {
    const { groups, withoutCoordinates } = groupByLocation(providers);

    expect(withoutCoordinates).toEqual([]);
    expect(groups).toHaveLength(4); // New Cairo, Madinaty, El Sherouk, Lotus area
    const madinaty = groups.find((g) => g.providers.some((p) => p.providerId === 'p2'));
    expect(madinaty.providers.map((p) => p.providerId)).toEqual(['p2', 'p5']);
    expect(madinaty.coordinate).toEqual({ latitude: 30.1, longitude: 31.64 });
  });

  test('restaurants with missing or invalid coordinates never reach the map', () => {
    const { groups, withoutCoordinates } = groupByLocation([
      { providerId: 'a' },
      { providerId: 'b', latitude: NaN, longitude: 31 },
      { providerId: 'c', latitude: 95, longitude: 31 },
      { providerId: 'd', latitude: 30, longitude: 31 },
    ]);
    expect(groups.map((g) => g.providers[0].providerId)).toEqual(['d']);
    expect(withoutCoordinates.map((p) => p.providerId)).toEqual(['a', 'b', 'c']);
  });

  test('demo data is labelled as approximate', () => {
    expect(providers.every((p) => p.locationSource === 'demo-district')).toBe(true);
  });
});

describe('getDistanceLabel', () => {
  test('undefined when no distance was calculated, flagged when unavailable, "~" for demo data', () => {
    expect(getDistanceLabel({ providerId: 'x' })).toBeUndefined();
    expect(getDistanceLabel({ distanceKm: null })).toBe('Distance unavailable');
    expect(getDistanceLabel({ distanceKm: 3.24, locationSource: 'demo-district' })).toBe('~3.2 km');
    expect(getDistanceLabel({ distanceKm: 3.24 })).toBe('3.2 km');
    expect(getDistanceLabel(null)).toBeUndefined();
  });
});

describe('summarizeGeocodeResponse (geocoding investigation tool)', () => {
  const provider = providers[0]; // Cairo Koshary House, demo point 30.01, 31.49
  const okResponse = (type, partial = false) => ({
    status: 'OK',
    results: [
      {
        formatted_address: 'Street 90, New Cairo',
        partial_match: partial,
        geometry: { location: { lat: 30.02, lng: 31.5 }, location_type: type },
      },
    ],
  });

  test('address-level result is marked reliable and distance from the demo point is reported', () => {
    const s = summarizeGeocodeResponse(provider, okResponse('ROOFTOP'));
    expect(s.ok).toBe(true);
    expect(s.reliable).toBe(true);
    expect(s.candidate).toEqual({ latitude: 30.02, longitude: 31.5 });
    expect(s.kmFromCurrentDemoPoint).toBeGreaterThan(0);
    expect(s.kmFromCurrentDemoPoint).toBeLessThan(3);
  });

  test('area-level or partial results are not marked reliable', () => {
    expect(summarizeGeocodeResponse(provider, okResponse('GEOMETRIC_CENTER')).reliable).toBe(false);
    expect(summarizeGeocodeResponse(provider, okResponse('APPROXIMATE')).reliable).toBe(false);
    expect(summarizeGeocodeResponse(provider, okResponse('ROOFTOP', true)).reliable).toBe(false);
  });

  test('errors and empty answers are handled without throwing', () => {
    expect(summarizeGeocodeResponse(provider, { status: 'ZERO_RESULTS', results: [] })).toMatchObject({
      ok: false,
      status: 'ZERO_RESULTS',
    });
    expect(summarizeGeocodeResponse(provider, { status: 'REQUEST_DENIED', error_message: 'bad key' }).ok).toBe(false);
    expect(summarizeGeocodeResponse(provider, null)).toMatchObject({ ok: false, status: 'NO_RESPONSE' });
    expect(summarizeGeocodeResponse(provider, { status: 'OK', results: [{ geometry: {} }] }).ok).toBe(false);
  });

  test('error text from Google is never copied into the report', () => {
    const s = summarizeGeocodeResponse(provider, { status: 'REQUEST_DENIED', error_message: 'key=SECRET123 invalid' });
    expect(JSON.stringify(s)).not.toMatch(/SECRET123/);
  });
});
