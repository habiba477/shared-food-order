import { isValidCoordinates } from './Coordinates';

export function isValidRestaurant(raw) {
  return Boolean(
    raw &&
      typeof raw.providerId === 'string' &&
      raw.providerId &&
      typeof raw.name === 'string' &&
      raw.name.trim()
  );
}
export function isRestaurantOrderable(restaurant) {
  return Boolean(restaurant) && restaurant.isAvailable === true && restaurant.isOrderable !== false;
}

export function hasCoordinates(restaurant) {
  return isValidCoordinates(restaurant);
}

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
