import assert from 'node:assert/strict';
import { test } from 'node:test';
import './helpers/setup.mjs';

const { mapSupabaseRestaurantRow } = await import('../src/utils/restaurantRowMapper.js');

test('seeded Supabase restaurant rows keep demo map coordinates and display metadata', () => {
  const restaurant = mapSupabaseRestaurantRow({
    id: 'p1', name: 'Cairo Koshary House', cuisine: 'Egyptian',
    description: '', address: '', latitude: null, longitude: null,
    delivery_time: null, opening_hours: null, is_available: true,
  });
  assert.equal(restaurant.latitude, 30.01);
  assert.equal(restaurant.longitude, 31.49);
  assert.equal(restaurant.locationSource, 'demo-district');
  assert.equal(restaurant.deliveryTime, '25–35 min');
});

test('stored coordinates and optional fee overrides take precedence', () => {
  const restaurant = mapSupabaseRestaurantRow({
    id: 'p1', name: 'Cairo Koshary House', cuisine: 'Egyptian',
    latitude: '30.0444', longitude: '31.2357', location_source: 'verified',
    delivery_fee: 1800, service_fee: 350, is_available: true,
  });
  assert.equal(restaurant.latitude, 30.0444);
  assert.equal(restaurant.longitude, 31.2357);
  assert.equal(restaurant.locationSource, 'verified');
  assert.equal(restaurant.deliveryFee, 1800);
  assert.equal(restaurant.serviceFee, 350);
});

test('unknown restaurants without stored coordinates are not assigned fake coordinates', () => {
  const restaurant = mapSupabaseRestaurantRow({
    id: 'custom-restaurant', name: 'Local Restaurant', cuisine: 'Grill', is_available: true,
  });
  assert.equal(restaurant.latitude, undefined);
  assert.equal(restaurant.longitude, undefined);
});
