// Step 1 verification of the async repository, validation and error utilities.
// (Not one of the three official Phase 2 unit tests; those come in Step 6.)
import { createMockDataSource } from '../src/data/mockDataSource';
import {
  fetchCuisines,
  fetchMenu,
  fetchRestaurantById,
  fetchRestaurants,
  getMenuSections,
  getProviderById,
  mapSupabaseRestaurantRow,
  getProviders,
  resetDataSource,
  searchProviders,
  setDataSource,
} from '../src/repositories/restaurantRepository';
import { ERROR_CODES, isRetryable, sourceError } from '../src/utils/errors';
import {
  normalizeSearchQuery,
  validateProviderId,
  validateSearchQuery,
} from '../src/utils/validation';

beforeEach(() => setDataSource(createMockDataSource({ latencyMs: 0 })));
afterAll(() => resetDataSource());

describe('existing sync exports are unchanged', () => {
  test('sync API still works for other modules', () => {
    expect(getProviders()).toHaveLength(7);
    expect(getProviderById('p1').name).toBe('Cairo Koshary House');
    expect(getProviderById('nope')).toBeNull();
    expect(searchProviders({ query: 'grill' }).map((p) => p.providerId)).toEqual(['p2']);
    expect(getMenuSections('p1').map((s) => s.title)).toEqual(['Mains', 'Desserts', 'Drinks']);
  });
});

describe('Supabase restaurant row mapping', () => {
  test('uses labelled demo coordinates and delivery metadata for seeded rows without those columns', () => {
    const restaurant = mapSupabaseRestaurantRow({
      id: 'p1',
      name: 'Cairo Koshary House',
      cuisine: 'Egyptian',
      address: 'Street 90, Fifth Settlement, New Cairo',
      is_available: true,
    });
    expect(restaurant.latitude).toBe(30.01);
    expect(restaurant.longitude).toBe(31.49);
    expect(restaurant.locationSource).toBe('demo-district');
    expect(restaurant.deliveryTime).toBeTruthy();
  });

  test('prefers valid stored coordinates and does not treat null as zero', () => {
    const stored = mapSupabaseRestaurantRow({ id: 'new-1', name: 'New Place', latitude: '31.2', longitude: '29.9', is_available: true });
    expect(stored.latitude).toBe(31.2);
    expect(stored.longitude).toBe(29.9);
    expect(stored.locationSource).toBe('restaurant-record');

    const missing = mapSupabaseRestaurantRow({ id: 'new-2', name: 'Unmapped Place', latitude: null, longitude: null, is_available: true });
    expect(missing.latitude).toBeUndefined();
    expect(missing.longitude).toBeUndefined();
  });
});

describe('fetchRestaurants', () => {
  test('returns all, filters by query and cuisine, tolerates extra whitespace', async () => {
    expect((await fetchRestaurants()).data).toHaveLength(7);
    expect((await fetchRestaurants({ query: '  nile   grill ' })).data.map((p) => p.providerId)).toEqual(['p2']);
    expect((await fetchRestaurants({ cuisine: 'Italian' })).data.map((p) => p.providerId)).toEqual(['p7']);
    const none = await fetchRestaurants({ query: 'zzzz' });
    expect(none.error).toBeNull();
    expect(none.data).toEqual([]);
  });

  test('rejects an over-long query without calling the source', async () => {
    const result = await fetchRestaurants({ query: 'a'.repeat(51) });
    expect(result.data).toBeNull();
    expect(result.error.code).toBe(ERROR_CODES.INVALID_INPUT);
  });

  test('maps source failures to user-friendly errors (never throws)', async () => {
    setDataSource({ fetchProviders: async () => { throw sourceError(ERROR_CODES.SERVER); } });
    const server = await fetchRestaurants();
    expect(server.error.code).toBe(ERROR_CODES.SERVER);
    expect(isRetryable(server.error)).toBe(true);

    setDataSource({ fetchProviders: async () => { throw new Error('Network request failed'); } });
    expect((await fetchRestaurants()).error.code).toBe(ERROR_CODES.NETWORK);

    setDataSource({ fetchProviders: async () => { throw new Error('boom: secret stack'); } });
    const unknown = await fetchRestaurants();
    expect(unknown.error.code).toBe(ERROR_CODES.UNKNOWN);
    expect(unknown.error.message).not.toMatch(/secret/);
  });

  test('invalid response data: non-array fails, bad records are dropped', async () => {
    setDataSource({ fetchProviders: async () => ({ not: 'an array' }) });
    expect((await fetchRestaurants()).error.code).toBe(ERROR_CODES.INVALID_DATA);

    setDataSource({ fetchProviders: async () => [null, { providerId: 'x' }, { providerId: 'ok', name: 'Fine' }] });
    expect((await fetchRestaurants()).data.map((p) => p.providerId)).toEqual(['ok']);
  });
});

describe('fetchRestaurantById / fetchMenu', () => {
  test('valid id returns provider and its own menu only', async () => {
    expect((await fetchRestaurantById('p2')).data.name).toBe('Nile Grill');
    const menu = (await fetchMenu('p2')).data;
    expect(menu.provider.providerId).toBe('p2');
    expect(menu.items.length).toBe(7);
    expect(menu.items.every((i) => i.providerId === 'p2')).toBe(true);
    expect(menu.sections.map((s) => s.title)).toEqual(['Mains', 'Sides', 'Drinks']);
  });

  test('invalid or unknown ids give distinct, non-retryable errors', async () => {
    for (const bad of [undefined, null, '', '   ', 42]) {
      expect((await fetchMenu(bad)).error.code).toBe(ERROR_CODES.INVALID_ID);
      expect((await fetchRestaurantById(bad)).error.code).toBe(ERROR_CODES.INVALID_ID);
    }
    const missing = await fetchMenu('p999');
    expect(missing.error.code).toBe(ERROR_CODES.RESTAURANT_NOT_FOUND);
    expect(isRetryable(missing.error)).toBe(false);
  });

  test('empty menu is a success; invalid items and foreign items are filtered', async () => {
    const provider = { providerId: 'e1', name: 'Empty Place' };
    setDataSource({ fetchProviderById: async () => provider, fetchMenuItems: async () => [] });
    const empty = await fetchMenu('e1');
    expect(empty.error).toBeNull();
    expect(empty.data.items).toEqual([]);

    setDataSource({
      fetchProviderById: async () => provider,
      fetchMenuItems: async () => [
        { menuItemId: 'a', providerId: 'e1', name: 'Good', price: 100, category: 'Mains' },
        { menuItemId: 'b', providerId: 'e1', name: 'Negative', price: -5 },
        { menuItemId: 'c', providerId: 'e1', name: 'NaN', price: NaN },
        { menuItemId: 'd', providerId: 'other', name: 'Foreign', price: 100 },
      ],
    });
    expect((await fetchMenu('e1')).data.items.map((i) => i.menuItemId)).toEqual(['a']);
  });
});

describe('fetchCuisines', () => {
  test('returns unique cuisines with images', async () => {
    const { data } = await fetchCuisines();
    expect(data).toHaveLength(7);
    expect(data[0]).toHaveProperty('name', 'Egyptian');
  });
});

describe('validation helpers', () => {
  test('validateSearchQuery / normalizeSearchQuery / validateProviderId', () => {
    expect(validateSearchQuery('')).toBeNull();
    expect(validateSearchQuery('   ')).toBeNull();
    expect(validateSearchQuery(undefined)).toBeNull();
    expect(validateSearchQuery(5)).not.toBeNull();
    expect(validateSearchQuery('a'.repeat(51))).not.toBeNull();
    expect(normalizeSearchQuery('  a   b ')).toBe('a b');
    expect(validateProviderId('p1')).toBeNull();
    expect(validateProviderId(' ')).not.toBeNull();
  });
});
