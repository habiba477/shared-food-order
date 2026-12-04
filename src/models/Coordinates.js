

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

export function createCoordinates(latitude, longitude) {
  return isValidCoordinates({ latitude, longitude }) ? { latitude, longitude } : null;
}
