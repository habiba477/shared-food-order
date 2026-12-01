import { isValidCoordinates } from './Coordinates';

// Model: Restaurant (called "provider" in the mock data source).
//
// @typedef {Object} Restaurant
// @property {string}  providerId
// @property {string}  name
// @property {string}  [cuisine]
// @property {string}  [description]
// @property {string}  [address]
// @property {string}  [openingHours]
// @property {string}  [deliveryTime]
// @property {boolean} isAvailable
// @property {number}  [latitude]       only present when the point is valid
// @property {number}  [longitude]      only present when the point is valid
// @property {string}  [locationSource] e.g. 'demo-district' = approximate demo coordinates

export function isValidRestaurant(raw) {
  return Boolean(
    raw &&
      typeof raw.providerId === 'string' &&
      raw.providerId &&
      typeof raw.name === 'string' &&
      raw.name.trim()
  );
}

// The one rule for "can the user order from this restaurant": it must exist and be available.
// A missing, invalid or unknown restaurant is never orderable.
export function isRestaurantOrderable(restaurant) {
  return Boolean(restaurant) && restaurant.isAvailable === true;
}

export function hasCoordinates(restaurant) {
  return isValidCoordinates(restaurant);
}

// Builds a clean Restaurant from raw data, or returns null if the record is unusable.
// Extra fields from the data source are kept. Invalid coordinates are dropped (together
// with their `locationSource`), so the rest of the app can rely on
// hasCoordinates() instead of re-validating.
export function createRestaurant(raw) {
  if (!isValidRestaurant(raw)) return null;

  const restaurant = { ...raw, isAvailable: raw.isAvailable === true };

  if (!isValidCoordinates(raw)) {
    delete restaurant.latitude;
    delete restaurant.longitude;
    delete restaurant.locationSource;
  }

  return restaurant;
}
