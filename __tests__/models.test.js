// MVVM Stage 1: the Model layer (pure data + validation, no React, no device access).
import { createCoordinates, isValidCoordinates } from '../src/models/Coordinates';
import { createCuisine, cuisinesFromRestaurants } from '../src/models/Cuisine';
import {
  createMenuItem,
  groupMenuItemsIntoSections,
  isItemOrderable,
  isValidMenuItem,
} from '../src/models/MenuItem';
import {
  createRestaurant,
  hasCoordinates,
  isRestaurantOrderable,
  isValidRestaurant,
} from '../src/models/Restaurant';
import { isValidCoordinate } from '../src/utils/geo';
import { isValidMenuItem as validationIsValidMenuItem, isValidProvider } from '../src/utils/validation';

describe('Coordinates', () => {
  test('accepts real ranges and rejects everything else', () => {
    expect(isValidCoordinates({ latitude: 30.01, longitude: 31.49 })).toBe(true);
    expect(isValidCoordinates({ latitude: -90, longitude: 180 })).toBe(true);
    [null, undefined, {}, { latitude: '30', longitude: '31' }, { latitude: NaN, longitude: 1 },
      { latitude: Infinity, longitude: 1 }, { latitude: 91, longitude: 0 }, { latitude: 0, longitude: -181 },
    ].forEach((bad) => expect(isValidCoordinates(bad)).toBe(false));
  });

  test('createCoordinates returns a clean point or null', () => {
    expect(createCoordinates(30, 31)).toEqual({ latitude: 30, longitude: 31 });
    expect(createCoordinates(NaN, 31)).toBeNull();
  });
});

describe('Restaurant', () => {
  const raw = {
    providerId: 'p1', name: 'Cairo Koshary House', cuisine: 'Egyptian', isAvailable: true,
    latitude: 30.01, longitude: 31.49, locationSource: 'demo-district', extraField: 'kept',
  };

  test('builds a restaurant from valid data and keeps extra fields', () => {
    const restaurant = createRestaurant(raw);
    expect(restaurant).toEqual(raw);
    expect(hasCoordinates(restaurant)).toBe(true);
  });

  test('does not mutate its input', () => {
    const copy = JSON.parse(JSON.stringify(raw));
    createRestaurant({ ...raw, latitude: NaN });
    createRestaurant(raw);
    expect(raw).toEqual(copy);
  });

  test('rejects records without a usable id or name', () => {
    [null, undefined, {}, { providerId: 'x' }, { providerId: '', name: 'A' }, { providerId: 5, name: 'A' },
      { providerId: 'x', name: '   ' }, { providerId: 'x', name: 42 },
    ].forEach((bad) => {
      expect(createRestaurant(bad)).toBeNull();
      expect(isValidRestaurant(bad)).toBe(false);
    });
  });

  test('invalid coordinates are dropped together with their source label', () => {
    const restaurant = createRestaurant({ ...raw, latitude: NaN });
    expect(restaurant).not.toHaveProperty('latitude');
    expect(restaurant).not.toHaveProperty('longitude');
    expect(restaurant).not.toHaveProperty('locationSource');
    expect(hasCoordinates(restaurant)).toBe(false);
    expect(restaurant.name).toBe('Cairo Koshary House');
  });

  test('availability is strictly boolean: anything but true means unavailable', () => {
    expect(createRestaurant({ providerId: 'a', name: 'A' }).isAvailable).toBe(false);
    expect(createRestaurant({ providerId: 'a', name: 'A', isAvailable: 'yes' }).isAvailable).toBe(false);
    expect(createRestaurant({ providerId: 'a', name: 'A', isAvailable: true }).isAvailable).toBe(true);
  });
});

describe('MenuItem', () => {
  const raw = {
    menuItemId: 'm101', providerId: 'p1', category: 'Mains', name: 'Classic Koshary',
    description: 'Rice and lentils.', price: 4500, isAvailable: true,
  };

  test('keeps a valid item exactly, prices stay in piasters', () => {
    expect(createMenuItem(raw)).toEqual(raw);
    expect(createMenuItem(raw).price).toBe(4500);
    expect(createMenuItem({ ...raw, price: 0 }).price).toBe(0);
  });

  test('rejects missing ids/names and negative, NaN, infinite, string or missing prices', () => {
    const bad = [
      null, {}, { ...raw, menuItemId: '' }, { ...raw, menuItemId: 7 }, { ...raw, name: '  ' },
      { ...raw, price: -1 }, { ...raw, price: NaN }, { ...raw, price: Infinity },
      { ...raw, price: '45' }, { ...raw, price: undefined },
    ];
    bad.forEach((item) => {
      expect(createMenuItem(item)).toBeNull();
      expect(isValidMenuItem(item)).toBe(false);
    });
  });

  test('fills safe defaults so Views never crash on missing text', () => {
    const item = createMenuItem({ menuItemId: 'a', providerId: 'p', name: 'Plain', price: 100 });
    expect(item.category).toBe('Other');
    expect(item.description).toBe('');
    expect(item.isAvailable).toBe(false);
  });

  test('groups into sections by category in first-seen order', () => {
    const items = ['Mains', 'Drinks', 'Mains', undefined].map((category, i) =>
      createMenuItem({ ...raw, menuItemId: `m${i}`, category })
    );
    const sections = groupMenuItemsIntoSections(items);
    expect(sections.map((s) => s.title)).toEqual(['Mains', 'Drinks', 'Other']);
    expect(sections[0].data.map((i) => i.menuItemId)).toEqual(['m0', 'm2']);
  });
});

describe('Cuisine', () => {
  test('createCuisine requires a non-empty name', () => {
    expect(createCuisine('Egyptian')).toEqual({ name: 'Egyptian' });
    [undefined, null, '', '  ', 5].forEach((bad) => expect(createCuisine(bad)).toBeNull());
  });

  test('cuisinesFromRestaurants is unique, ordered, and skips restaurants without a cuisine', () => {
    const list = [
      { cuisine: 'Grill' }, { cuisine: 'Egyptian' }, { cuisine: 'Grill' }, {}, { cuisine: '' },
    ];
    expect(cuisinesFromRestaurants(list)).toEqual([{ name: 'Grill' }, { name: 'Egyptian' }]);
  });
});

describe('orderability rules (single source of truth for the Menu ViewModel)', () => {
  const open = { providerId: 'p', name: 'Open', isAvailable: true };
  const closed = { providerId: 'q', name: 'Closed', isAvailable: false };
  const available = { menuItemId: 'a', name: 'A', price: 1, isAvailable: true };
  const unavailable = { ...available, menuItemId: 'b', isAvailable: false };

  test('a restaurant is orderable only when it exists and is available', () => {
    expect(isRestaurantOrderable(open)).toBe(true);
    expect(isRestaurantOrderable(closed)).toBe(false);
    [null, undefined, {}, { isAvailable: 'yes' }].forEach((bad) => expect(isRestaurantOrderable(bad)).toBe(false));
  });

  test('an item is orderable only when both its restaurant and the item are available', () => {
    expect(isItemOrderable(open, available)).toBe(true);
    expect(isItemOrderable(open, unavailable)).toBe(false);
    expect(isItemOrderable(closed, available)).toBe(false);
    expect(isItemOrderable(null, available)).toBe(false);
    expect(isItemOrderable(open, null)).toBe(false);
    expect(isItemOrderable(undefined, undefined)).toBe(false);
  });
});

describe('single source of truth (no duplicated validation)', () => {
  test('legacy validation/geo names are the very same functions as the models', () => {
    expect(isValidProvider).toBe(isValidRestaurant);
    expect(validationIsValidMenuItem).toBe(isValidMenuItem);
    expect(isValidCoordinate).toBe(isValidCoordinates);
  });
});
