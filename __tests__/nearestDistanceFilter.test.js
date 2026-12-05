
import {
  filterWithinDistance,
  MAX_NEAREST_DISTANCE_KM,
} from '../src/utils/geo';

describe('Nearest to you distance filter', () => {
  test('uses a 15 km maximum distance', () => {
    expect(MAX_NEAREST_DISTANCE_KM).toBe(15);
  });

  test('includes restaurants at or inside 15 km', () => {
    const restaurants = [
      { providerId: 'near', distanceKm: 2 },
      { providerId: 'at-limit', distanceKm: 15 },
      { providerId: 'outside', distanceKm: 15.01 },
      { providerId: 'missing', distanceKm: null },
      { providerId: 'invalid', distanceKm: NaN },
    ];

    const result = filterWithinDistance(restaurants);

    expect(result.map((restaurant) => restaurant.providerId)).toEqual([
      'near',
      'at-limit',
    ]);
  });

  test('supports a custom radius and preserves distance order', () => {
    const restaurants = [
      { providerId: 'first', distanceKm: 3 },
      { providerId: 'second', distanceKm: 8 },
      { providerId: 'third', distanceKm: 12 },
    ];

    const result = filterWithinDistance(restaurants, 10);

    expect(result.map((restaurant) => restaurant.providerId)).toEqual([
      'first',
      'second',
    ]);
  });

  test('returns an empty list for an invalid maximum distance', () => {
    expect(
      filterWithinDistance(
        [{ providerId: 'restaurant', distanceKm: 2 }],
        -1,
      ),
    ).toEqual([]);
  });
});
