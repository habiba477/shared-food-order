import { cuisineImages } from '../constants/images';
import { menuItems, providers } from '../data/mockData';
import { createMockDataSource } from '../data/mockDataSource';
import { isSupabaseConfigured, supabase } from '../services/supabase';
import { cuisinesFromRestaurants } from '../models/Cuisine';
import { createMenuItem, groupMenuItemsIntoSections as buildSections } from '../models/MenuItem';
import { createRestaurant } from '../models/Restaurant';
import { mapSupabaseRestaurantRow } from '../utils/restaurantRowMapper';
export { mapSupabaseRestaurantRow } from '../utils/restaurantRowMapper';
import { ERROR_CODES, fail, ok, sourceError, toError } from '../utils/errors';
import {
  normalizeSearchQuery,
  validateProviderId,
  validateSearchQuery,
} from '../utils/validation';

let providerCache = null;
let menuCache = [];

export function getProviders() {
  return providerCache || providers;
}

export function getProviderById(providerId) {
  return getProviders().find((provider) => provider.providerId === providerId) ?? null;
}

export function getFeaturedProviders(limit = 4) {
  return getProviders().filter((provider) => provider.isAvailable).slice(0, limit);
}

export function getCuisines() {
  const names = [...new Set(getProviders().map((provider) => provider.cuisine))];
  return names.map((name) => ({ name, image: cuisineImages[name] }));
}

export function searchProviders({ query = '', cuisine = null } = {}) {
  const text = query.trim().toLowerCase();
  return getProviders().filter((provider) => {
    const matchesCuisine = !cuisine || provider.cuisine === cuisine;
    const matchesText =
      !text ||
      provider.name.toLowerCase().includes(text) ||
      provider.cuisine.toLowerCase().includes(text);
    return matchesCuisine && matchesText;
  });
}

export function getMenuItems(providerId) {
  const source = menuCache.length ? menuCache : menuItems;
  return source.filter((item) => item.providerId === providerId);
}

export function isMenuItemOrderable(item) {
  const provider = getProviderById(item.providerId);
  return Boolean(provider && provider.isAvailable && item.isAvailable);
}

export function getMenuSections(providerId) {
  return buildSections(getMenuItems(providerId));
}

// ---------------------------------------------------------------------------
// Async API (UC1 / UC2). Every function returns a Result, { data, error },
// and never throws. Screens depend only on these functions, so swapping the
// mock source for a real backend means calling setDataSource() with an object
// that has fetchProviders / fetchProviderById / fetchMenuItems.
// The sync functions above are kept unchanged for the other modules.
// ---------------------------------------------------------------------------

function createSupabaseDataSource() {
  const mapMenuItem = (row) => ({
    menuItemId: row.id,
    providerId: row.restaurant_id,
    name: row.name,
    description: row.description || '',
    category: row.category || 'Other',
    price: Number(row.price),
    isAvailable: row.is_available === true,
  });

  return {
    async fetchProviders() {
      const { data, error } = await supabase.from('restaurants').select('*').order('name');
      if (error) throw error;
      return (data || []).map(mapSupabaseRestaurantRow);
    },
    async fetchProviderById(providerId) {
      const { data, error } = await supabase.from('restaurants').select('*').eq('id', providerId).maybeSingle();
      if (error) throw error;
      return mapSupabaseRestaurantRow(data);
    },
    async fetchMenuItems(providerId) {
      const { data, error } = await supabase.from('menu_items').select('*').eq('restaurant_id', providerId).order('category').order('name');
      if (error) throw error;
      return (data || []).map(mapMenuItem);
    },
  };
}

let dataSource = isSupabaseConfigured ? createSupabaseDataSource() : createMockDataSource();

export function setDataSource(source) {
  dataSource = source;
  providerCache = null;
  menuCache = [];
}

export function resetDataSource() {
  dataSource = isSupabaseConfigured ? createSupabaseDataSource() : createMockDataSource();
  providerCache = null;
  menuCache = [];
}

async function run(task) {
  try {
    return ok(await task());
  } catch (thrown) {
    const { code, message } = toError(thrown);
    return fail(code, message);
  }
}

function requireArray(value) {
  if (!Array.isArray(value)) {
    throw sourceError(ERROR_CODES.INVALID_DATA);
  }
  return value;
}

function toRestaurants(rawList) {
  return requireArray(rawList).map(createRestaurant).filter(Boolean);
}

function toRestaurant(raw, requestedId) {
  if (!raw) {
    throw sourceError(ERROR_CODES.RESTAURANT_NOT_FOUND);
  }
  const restaurant = createRestaurant(raw);
  if (!restaurant || restaurant.providerId !== requestedId) {
    throw sourceError(ERROR_CODES.INVALID_DATA);
  }
  return restaurant;
}

export function fetchRestaurants({ query = '', cuisine = null } = {}) {
  const queryError = validateSearchQuery(query);
  if (queryError) {
    return Promise.resolve(fail(ERROR_CODES.INVALID_INPUT, queryError));
  }

  return run(async () => {
    const all = toRestaurants(await dataSource.fetchProviders());
    providerCache = all;
    const text = normalizeSearchQuery(query).toLowerCase();

    return all.filter((provider) => {
      const matchesCuisine = !cuisine || provider.cuisine === cuisine;
      const matchesText =
        !text ||
        provider.name.toLowerCase().includes(text) ||
        String(provider.cuisine ?? '').toLowerCase().includes(text);
      return matchesCuisine && matchesText;
    });
  });
}

export function fetchRestaurantById(providerId) {
  const idError = validateProviderId(providerId);
  if (idError) {
    return Promise.resolve(fail(ERROR_CODES.INVALID_ID, idError));
  }

  return run(async () => {
    const id = providerId.trim();
    const restaurant = toRestaurant(await dataSource.fetchProviderById(id), id);
    providerCache = [...(providerCache || [] ).filter((item) => item.providerId !== id), restaurant];
    return restaurant;
  });
}

export function fetchMenu(providerId) {
  const idError = validateProviderId(providerId);
  if (idError) {
    return Promise.resolve(fail(ERROR_CODES.INVALID_ID, idError));
  }

  return run(async () => {
    const id = providerId.trim();
    const provider = toRestaurant(await dataSource.fetchProviderById(id), id);
    providerCache = [...(providerCache || []).filter((item) => item.providerId !== id), provider];

    const rawItems = requireArray(await dataSource.fetchMenuItems(id));

    const items = rawItems
      .map(createMenuItem)
      .filter((item) => item && item.providerId === id);
    menuCache = [...menuCache.filter((item) => item.providerId !== id), ...items];
    return { provider, items, sections: buildSections(items) };
  });
}

export function fetchCuisines() {
  return run(async () => {

    const all = toRestaurants(await dataSource.fetchProviders());
    providerCache = all;
    return cuisinesFromRestaurants(all);
  });
}

export function fetchFeaturedRestaurants({ limit = 4 } = {}) {
  if (!Number.isInteger(limit) || limit < 1) {
    return Promise.resolve(fail(ERROR_CODES.INVALID_INPUT));
  }

  return run(async () => {
    const all = toRestaurants(await dataSource.fetchProviders());
    providerCache = all;
    return all.filter((restaurant) => restaurant.isAvailable).slice(0, limit);
  });
}
