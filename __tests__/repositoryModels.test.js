// MVVM Stage 1: repository integration. The async API returns Models; the sync API
// (used by other students' code) is guarded to be completely unchanged.
import { menuItems, providers } from '../src/data/mockData';
import { createMockDataSource } from '../src/data/mockDataSource';
import {
  fetchCuisines,
  fetchFeaturedRestaurants,
  fetchMenu,
  fetchRestaurantById,
  fetchRestaurants,
  getCuisines,
  getFeaturedProviders,
  getMenuItems,
  getMenuSections,
  getProviderById,
  getProviders,
  isMenuItemOrderable,
  resetDataSource,
  searchProviders,
  setDataSource,
} from '../src/repositories/restaurantRepository';
import { ERROR_CODES, sourceError } from '../src/utils/errors';

beforeEach(() => setDataSource(createMockDataSource({ latencyMs: 0 })));
afterAll(() => resetDataSource());

describe('synchronous API used by other students is unchanged', () => {
  test('returns the very same mock objects, not copies or models', () => {
    expect(getProviders()).toBe(providers);
    expect(getProviderById('p1')).toBe(providers[0]);
    expect(getProviderById('nope')).toBeNull();
    expect(getMenuItems('p1')).toEqual(menuItems.filter((i) => i.providerId === 'p1'));
    expect(getMenuItems('p1')[0].price).toBe(4500);
  });

  test('featured, cuisines, search and sections behave as before', () => {
    expect(getFeaturedProviders().map((p) => p.providerId)).toEqual(['p1', 'p2', 'p3', 'p5']);
    expect(getFeaturedProviders(2).map((p) => p.providerId)).toEqual(['p1', 'p2']);
    expect(getCuisines().map((c) => c.name)).toEqual([
      'Egyptian', 'Grill', 'Street Food', 'Japanese', 'Burgers', 'Healthy', 'Italian',
    ]);
    expect(getCuisines().every((c) => c.image !== undefined)).toBe(true);
    expect(searchProviders({ query: 'grill' }).map((p) => p.providerId)).toEqual(['p2']);
    expect(getMenuSections('p1').map((s) => s.title)).toEqual(['Mains', 'Desserts', 'Drinks']);
    expect(isMenuItemOrderable(menuItems.find((i) => i.menuItemId === 'm101'))).toBe(true);
    expect(isMenuItemOrderable(menuItems.find((i) => i.menuItemId === 'm104'))).toBe(false);
  });
});

describe('async API returns models', () => {
  test('restaurants are clean copies with the same data, and the source is not mutated', async () => {
    const before = JSON.stringify(providers);
    const { data } = await fetchRestaurants();

    expect(data).toHaveLength(7);
    expect(data[0]).toEqual(providers[0]);
    expect(data[0]).not.toBe(providers[0]);
    expect(JSON.stringify(providers)).toBe(before);
  });

  test('invalid coordinates from the data source are dropped by the model', async () => {
    setDataSource({
      fetchProviders: async () => [
        { providerId: 'a', name: 'Good', latitude: 30, longitude: 31, locationSource: 'demo-district' },
        { providerId: 'b', name: 'Bad point', latitude: NaN, longitude: 31, locationSource: 'demo-district' },
        { providerId: 'c', name: 'No point' },
      ],
    });
    const { data } = await fetchRestaurants();

    expect(data[0]).toMatchObject({ latitude: 30, longitude: 31 });
    expect(data[1]).not.toHaveProperty('latitude');
    expect(data[1]).not.toHaveProperty('locationSource');
    expect(data[2]).not.toHaveProperty('latitude');
  });

  test('fetchRestaurantById returns a model and separates not-found from bad data', async () => {
    expect((await fetchRestaurantById('p2')).data).toEqual(providers[1]);
    expect((await fetchRestaurantById('p999')).error.code).toBe(ERROR_CODES.RESTAURANT_NOT_FOUND);

    setDataSource({ fetchProviderById: async () => ({ providerId: 'x' }) });
    expect((await fetchRestaurantById('x')).error.code).toBe(ERROR_CODES.INVALID_DATA);
  });

  test('fetchMenu keeps prices in piasters, groups by category and defaults missing fields', async () => {
    const { data } = await fetchMenu('p1');
    expect(data.items.find((i) => i.menuItemId === 'm101').price).toBe(4500);
    expect(data.sections.map((s) => s.title)).toEqual(['Mains', 'Desserts', 'Drinks']);

    setDataSource({
      fetchProviderById: async () => ({ providerId: 'e1', name: 'Plain Place' }),
      fetchMenuItems: async () => [{ menuItemId: 'z', providerId: 'e1', name: 'No category', price: 100 }],
    });
    const plain = (await fetchMenu('e1')).data;
    expect(plain.items[0]).toMatchObject({ category: 'Other', description: '', isAvailable: false });
    expect(plain.sections.map((s) => s.title)).toEqual(['Other']);
  });

  test('fetchCuisines derives unique cuisines from the restaurants', async () => {
    const names = (await fetchCuisines()).data.map((c) => c.name);
    expect(names).toEqual(getCuisines().map((c) => c.name));
  });

  test('async cuisines carry only their name: no UI artwork in the data layer (the sync getCuisines still has images)', async () => {
    const { data } = await fetchCuisines();
    data.forEach((cuisine) => expect(Object.keys(cuisine)).toEqual(['name']));
    expect(getCuisines().every((cuisine) => cuisine.image !== undefined)).toBe(true); // legacy sync API unchanged
  });
});

describe('data integrity: the source must return the restaurant that was asked for', () => {
  test('a source answering with a different restaurant is reported as bad data, never shown', async () => {
    setDataSource({
      fetchProviderById: async () => providers[1], // always Nile Grill (p2)
      fetchMenuItems: async () => [],
    });

    expect((await fetchRestaurantById('p1')).error.code).toBe(ERROR_CODES.INVALID_DATA);
    expect((await fetchMenu('p1')).error.code).toBe(ERROR_CODES.INVALID_DATA);
    expect((await fetchRestaurantById('p2')).data.name).toBe('Nile Grill'); // the matching request still works
    expect((await fetchMenu('  p2  ')).data.provider.providerId).toBe('p2'); // ids are trimmed before comparing
  });
});

describe('fetchFeaturedRestaurants (new, for the Home ViewModel)', () => {
  test('matches the sync getFeaturedProviders: available restaurants only, limited', async () => {
    const ids = (await fetchFeaturedRestaurants()).data.map((r) => r.providerId);
    expect(ids).toEqual(getFeaturedProviders().map((p) => p.providerId));
    expect(ids).not.toContain('p4'); // Sushi Garden is unavailable

    expect((await fetchFeaturedRestaurants({ limit: 2 })).data.map((r) => r.providerId)).toEqual(['p1', 'p2']);
  });

  test('rejects an invalid limit and maps source failures to friendly errors', async () => {
    for (const limit of [0, -1, 1.5, '3', NaN]) {
      expect((await fetchFeaturedRestaurants({ limit })).error.code).toBe(ERROR_CODES.INVALID_INPUT);
    }

    setDataSource({ fetchProviders: async () => { throw sourceError(ERROR_CODES.SERVER); } });
    const failed = await fetchFeaturedRestaurants();
    expect(failed.data).toBeNull();
    expect(failed.error.code).toBe(ERROR_CODES.SERVER);

    setDataSource({ fetchProviders: async () => 'not an array' });
    expect((await fetchFeaturedRestaurants()).error.code).toBe(ERROR_CODES.INVALID_DATA);
  });
});
