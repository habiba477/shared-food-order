import * as Location from 'expo-location';
import { ERROR_CODES, fail, ok } from '../utils/errors';
import { isValidCoordinate } from '../utils/geo';

// Device location (GPS) service. Foreground permission only: no background
// location is ever requested. Nothing here runs automatically; callers must
// invoke getCurrentCoordinates() from a user action.
//
// Returns a Result: ok({ latitude, longitude, accuracy }) or fail(code).
// It never throws.

const LOCATION_TIMEOUT_MS = 15000;

function withTimeout(promise, ms) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('location timeout')), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

// Asks for foreground permission if it has not been decided yet.
// Resolves to { granted: boolean, canAskAgain: boolean }.
export async function requestLocationPermission() {
  const current = await Location.getForegroundPermissionsAsync();
  if (current.granted) {
    return { granted: true, canAskAgain: true };
  }
  if (current.canAskAgain === false) {
    return { granted: false, canAskAgain: false };
  }

  const requested = await Location.requestForegroundPermissionsAsync();
  return { granted: Boolean(requested.granted), canAskAgain: requested.canAskAgain !== false };
}

export async function getCurrentCoordinates({ timeoutMs = LOCATION_TIMEOUT_MS } = {}) {
  try {
    const permission = await requestLocationPermission();
    if (!permission.granted) {
      return fail(
        permission.canAskAgain
          ? ERROR_CODES.LOCATION_PERMISSION_DENIED
          : ERROR_CODES.LOCATION_PERMISSION_BLOCKED
      );
    }

    const servicesOn = await Location.hasServicesEnabledAsync();
    if (!servicesOn) {
      return fail(ERROR_CODES.LOCATION_SERVICES_DISABLED);
    }

    const lastKnown = await Location.getLastKnownPositionAsync({
      maxAge: 120000,
      requiredAccuracy: 200,
    }).catch(() => null);
    const lastKnownCoords = lastKnown?.coords;
    if (isValidCoordinate(lastKnownCoords)) {
      return ok({
        latitude: lastKnownCoords.latitude,
        longitude: lastKnownCoords.longitude,
        accuracy: typeof lastKnownCoords.accuracy === 'number' ? lastKnownCoords.accuracy : null,
      });
    }

    const position = await withTimeout(
      Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
        mayShowUserSettingsDialog: true,
      }),
      timeoutMs
    );

    const coords = position?.coords;
    if (!isValidCoordinate(coords)) {
      return fail(ERROR_CODES.LOCATION_UNAVAILABLE);
    }

    return ok({
      latitude: coords.latitude,
      longitude: coords.longitude,
      accuracy: typeof coords.accuracy === 'number' ? coords.accuracy : null,
    });
  } catch (error) {
    // Native errors (GPS off mid-request, timeout, etc.): never shown raw.
    return fail(ERROR_CODES.LOCATION_UNAVAILABLE);
  }
}

// True only if foreground permission is ALREADY granted. Never shows a prompt and
// never reads the position; used to decide whether the map may show the blue dot.
export async function hasLocationPermission() {
  try {
    const current = await Location.getForegroundPermissionsAsync();
    return Boolean(current.granted);
  } catch {
    return false;
  }
}
