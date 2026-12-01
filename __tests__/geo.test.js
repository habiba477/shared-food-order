// Step 4 verification: distance calculation, sorting and formatting (pure functions).
import { formatDistance, haversineKm, isValidCoordinate, withDistances } from '../src/utils/geo';

const cairo = { latitude: 30.0444, longitude: 31.2357 };
const alexandria = { latitude: 31.2001, longitude: 29.9187 };
const london = { latitude: 51.5074, longitude: -0.1278 };
const paris = { latitude: 48.8566, longitude: 2.3522 };

describe('haversineKm', () => {
  test('matches known real-world distances', () => {
    expect(haversineKm(london, paris)).toBeGreaterThan(342);
    expect(haversineKm(london, paris)).toBeLessThan(346); // about 343.6 km
    expect(haversineKm(cairo, alexandria)).toBeGreaterThan(176);
    expect(haversineKm(cairo, alexandria)).toBeLessThan(184); // about 180 km
  });

  test('is zero for the same point and symmetric', () => {
    expect(haversineKm(cairo, cairo)).toBe(0);
    expect(haversineKm(cairo, alexandria)).toBeCloseTo(haversineKm(alexandria, cairo), 9);
  });

  test('returns null for invalid or missing coordinates', () => {
    expect(haversineKm(cairo, undefined)).toBeNull();
    expect(haversineKm(null, cairo)).toBeNull();
    expect(haversineKm(cairo, { latitude: NaN, longitude: 1 })).toBeNull();
    expect(haversineKm(cairo, { latitude: 91, longitude: 0 })).toBeNull();
    expect(haversineKm(cairo, { latitude: '30', longitude: '31' })).toBeNull();
  });
});

describe('isValidCoordinate', () => {
  test('accepts real ranges, rejects bad values', () => {
    expect(isValidCoordinate({ latitude: 0, longitude: 0 })).toBe(true);
    expect(isValidCoordinate({ latitude: -90, longitude: 180 })).toBe(true);
    expect(isValidCoordinate({ latitude: 0, longitude: 181 })).toBe(false);
    expect(isValidCoordinate({ latitude: Infinity, longitude: 0 })).toBe(false);
    expect(isValidCoordinate({})).toBe(false);
  });
});

describe('withDistances', () => {
  const near = { providerId: 'near', ...paris };
  const far = { providerId: 'far', ...alexandria };
  const middle = { providerId: 'mid', latitude: 50.1, longitude: 8.68 }; // Frankfurt

  test('sorts nearest first from the origin and adds distanceKm', () => {
    const result = withDistances([far, middle, near], london);
    expect(result.map((p) => p.providerId)).toEqual(['near', 'mid', 'far']);
    expect(result[0].distanceKm).toBeCloseTo(343.6, 0);
    expect(result[0].distanceKm).toBeLessThan(result[1].distanceKm);
  });

  test('puts restaurants without valid coordinates last, keeping their order, without crashing', () => {
    const noCoords = { providerId: 'none1' };
    const badCoords = { providerId: 'none2', latitude: NaN, longitude: 10 };
    const result = withDistances([noCoords, far, badCoords, near], london);
    expect(result.map((p) => p.providerId)).toEqual(['near', 'far', 'none1', 'none2']);
    expect(result[2].distanceKm).toBeNull();
    expect(result[3].distanceKm).toBeNull();
  });

  test('does not mutate its input and keeps original order for ties', () => {
    const a = { providerId: 'a', ...paris };
    const b = { providerId: 'b', ...paris };
    const input = [b, a];
    const result = withDistances(input, london);
    expect(result.map((p) => p.providerId)).toEqual(['b', 'a']);
    expect(input[0]).not.toHaveProperty('distanceKm');
  });

  test('with an invalid origin every restaurant has no distance but nothing crashes', () => {
    const result = withDistances([near, far], null);
    expect(result.map((p) => p.providerId)).toEqual(['near', 'far']);
    expect(result.every((p) => p.distanceKm === null)).toBe(true);
  });
});

describe('formatDistance', () => {
  test('formats metres, short and long kilometres, and rejects bad input', () => {
    expect(formatDistance(0.85)).toBe('850 m');
    expect(formatDistance(3.24)).toBe('3.2 km');
    expect(formatDistance(42.4)).toBe('42 km');
    expect(formatDistance(1234.5)).toBe('1,235 km');
    expect(formatDistance(null)).toBeNull();
    expect(formatDistance(NaN)).toBeNull();
    expect(formatDistance(-1)).toBeNull();
  });
});
