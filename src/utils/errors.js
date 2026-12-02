// Shared error vocabulary for the data layer.
// Repositories never throw to screens: they return a Result, { data, error }.
// `error` is { code, message } where message is safe to show to the user.

export const ERROR_CODES = {
  INVALID_INPUT: 'INVALID_INPUT',
  INVALID_ID: 'INVALID_ID',
  RESTAURANT_NOT_FOUND: 'RESTAURANT_NOT_FOUND',
  NETWORK: 'NETWORK',
  SERVER: 'SERVER',
  DATABASE: 'DATABASE',
  INVALID_DATA: 'INVALID_DATA',
  LOCATION_PERMISSION_DENIED: 'LOCATION_PERMISSION_DENIED',
  LOCATION_PERMISSION_BLOCKED: 'LOCATION_PERMISSION_BLOCKED',
  LOCATION_SERVICES_DISABLED: 'LOCATION_SERVICES_DISABLED',
  LOCATION_UNAVAILABLE: 'LOCATION_UNAVAILABLE',
  UNKNOWN: 'UNKNOWN',
};

const USER_MESSAGES = {
  [ERROR_CODES.INVALID_INPUT]: 'That input is not valid. Please check it and try again.',
  [ERROR_CODES.INVALID_ID]: 'This restaurant link is not valid.',
  [ERROR_CODES.RESTAURANT_NOT_FOUND]: 'This restaurant is no longer listed.',
  [ERROR_CODES.NETWORK]: 'No internet connection. Check your connection and try again.',
  [ERROR_CODES.SERVER]: 'The server is unavailable right now. Please try again in a moment.',
  [ERROR_CODES.DATABASE]: 'We could not load the data right now. Please try again.',
  [ERROR_CODES.INVALID_DATA]: 'We received unexpected data. Please try again later.',
  [ERROR_CODES.LOCATION_PERMISSION_DENIED]:
    'Location permission was denied. Allow location access to sort restaurants by distance.',
  [ERROR_CODES.LOCATION_PERMISSION_BLOCKED]:
    'Location access is blocked for this app. Turn it on in your phone settings to sort by distance.',
  [ERROR_CODES.LOCATION_SERVICES_DISABLED]:
    'Location services are turned off. Turn on location (GPS) in your phone settings and try again.',
  [ERROR_CODES.LOCATION_UNAVAILABLE]:
    'We could not get your current location. Move to an open area and try again.',
  [ERROR_CODES.UNKNOWN]: 'Something went wrong. Please try again.',
};

// Errors a retry cannot fix; screens use this to hide the Retry button.
const NON_RETRYABLE = [
  ERROR_CODES.INVALID_INPUT,
  ERROR_CODES.INVALID_ID,
  ERROR_CODES.RESTAURANT_NOT_FOUND,
  ERROR_CODES.LOCATION_PERMISSION_BLOCKED,
];

export function getUserMessage(code) {
  return USER_MESSAGES[code] ?? USER_MESSAGES[ERROR_CODES.UNKNOWN];
}

export function createError(code, message) {
  const known = USER_MESSAGES[code] ? code : ERROR_CODES.UNKNOWN;
  return { code: known, message: message ?? getUserMessage(known) };
}

export function isRetryable(error) {
  return Boolean(error) && !NON_RETRYABLE.includes(error.code);
}

export function ok(data) {
  return { data, error: null };
}

export function fail(code, message) {
  return { data: null, error: createError(code, message) };
}

// Converts anything a data source might throw into a Result error.
// Raw error text is never shown to the user, only our own messages.
export function toError(thrown) {
  if (thrown && USER_MESSAGES[thrown.code]) {
    return createError(thrown.code);
  }
  const text = String(thrown?.message ?? '').toLowerCase();
  if (text.includes('network') || text.includes('offline') || text.includes('timeout')) {
    return createError(ERROR_CODES.NETWORK);
  }
  return createError(ERROR_CODES.UNKNOWN);
}

// Error object a data source can throw, e.g. throw sourceError(ERROR_CODES.SERVER).
export function sourceError(code) {
  const error = new Error(code);
  error.code = code;
  return error;
}


export function getDatabaseErrorMessage(error) {
  const code = error?.code;
  if (code === '42501') return 'You do not have permission to make this change. Please sign in and try again.';
  if (code === 'PGRST116') return 'We could not find that information. Please refresh and try again.';
  if (code === '23505') return 'This record already exists. Please refresh and try again.';
  if (code === 'PGRST204') return 'The saved data is out of date. Please refresh the app and try again.';
  const message = String(error?.message || '').toLowerCase();
  if (message.includes('network') || message.includes('fetch') || message.includes('offline')) {
    return 'Unable to connect. Check your internet connection and try again.';
  }
  return 'Something went wrong. Please try again.';
}
