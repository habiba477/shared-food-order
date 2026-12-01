// Model: Coordinates. Single source of truth for what a valid geographic point is.
// Pure data and validation: no React, no device access.
//
// @typedef {{ latitude: number, longitude: number }} Coordinates

export function isValidCoordinates(point) {
  return Boolean(
    point &&
      typeof point.latitude === 'number' &&
      typeof point.longitude === 'number' &&
      Number.isFinite(point.latitude) &&
      Number.isFinite(point.longitude) &&
      point.latitude >= -90 &&
      point.latitude <= 90 &&
      point.longitude >= -180 &&
      point.longitude <= 180
  );
}

// Returns { latitude, longitude } or null when the values are not a valid point.
export function createCoordinates(latitude, longitude) {
  return isValidCoordinates({ latitude, longitude }) ? { latitude, longitude } : null;
}
