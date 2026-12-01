import * as Location from 'expo-location';
import { ERROR_CODES, fail, ok } from '../utils/errors';
import { diag, round2 } from '../utils/diag'; // TEMP-DIAG
import { isValidCoordinate } from '../utils/geo';

diag('S0 module loaded', { // TEMP-DIAG
  getCurrentPositionAsync: typeof Location.getCurrentPositionAsync,
  hasServicesEnabledAsync: typeof Location.hasServicesEnabledAsync,
  hasAccuracyEnum: Boolean(Location.Accuracy),
});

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
  diag('S1 getForegroundPermissionsAsync...'); // TEMP-DIAG
  const current = await Location.getForegroundPermissionsAsync();
  diag('S1 permission status', { granted: current.granted, status: current.status, canAskAgain: current.canAskAgain, android: current.android }); // TEMP-DIAG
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

    diag('S2 hasServicesEnabledAsync...'); // TEMP-DIAG
    const servicesOn = await Location.hasServicesEnabledAsync();
    diag('S2 services enabled?', { servicesOn }); // TEMP-DIAG
    if (!servicesOn) {
      return fail(ERROR_CODES.LOCATION_SERVICES_DISABLED);
    }

    diag('S3 getCurrentPositionAsync...', { timeoutMs }); // TEMP-DIAG
    const position = await withTimeout(
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
      timeoutMs
    );

    const coords = position?.coords;
    diag('S3 got position', { lat: round2(coords?.latitude), lng: round2(coords?.longitude), accuracy: coords?.accuracy, mocked: position?.mocked }); // TEMP-DIAG
    if (!isValidCoordinate(coords)) {
      return fail(ERROR_CODES.LOCATION_UNAVAILABLE);
    }

    return ok({
      latitude: coords.latitude,
      longitude: coords.longitude,
      accuracy: typeof coords.accuracy === 'number' ? coords.accuracy : null,
    });
  } catch (error) {
    diag('S! caught error (swallowed into LOCATION_UNAVAILABLE)', { name: error?.name, code: error?.code, message: String(error?.message).slice(0, 200) }); // TEMP-DIAG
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
