
import * as Location from 'expo-location';
import { getCurrentCoordinates } from '../src/services/locationService';
import { ERROR_CODES } from '../src/utils/errors';

jest.mock('expo-location', () => ({
  getForegroundPermissionsAsync: jest.fn(),
  requestForegroundPermissionsAsync: jest.fn(),
  requestBackgroundPermissionsAsync: jest.fn(),
  hasServicesEnabledAsync: jest.fn(),
  getLastKnownPositionAsync: jest.fn(),
  getCurrentPositionAsync: jest.fn(),
  Accuracy: {
    Balanced: 3,
    High: 4,
  },
}));

const position = {
  coords: {
    latitude: 30.1,
    longitude: 31.6,
    accuracy: 12,
  },
};

function setup({
  existing = { granted: false, canAskAgain: true },
  requested,
  services = true,
  pos = position,
} = {}) {
  Location.getForegroundPermissionsAsync.mockResolvedValue(existing);

  Location.requestForegroundPermissionsAsync.mockResolvedValue(
    requested ?? existing
  );

  Location.hasServicesEnabledAsync.mockResolvedValue(services);

  // No cached location: let the service request the current position.
  Location.getLastKnownPositionAsync.mockResolvedValue(null);

  Location.getCurrentPositionAsync.mockResolvedValue(pos);
}

beforeEach(() => {
  jest.clearAllMocks();
});

test('permission already granted: returns coordinates without asking again', async () => {
  setup({
    existing: { granted: true, canAskAgain: true },
  });

  const result = await getCurrentCoordinates();

  expect(result.error).toBeNull();

  expect(result.data).toEqual({
    latitude: 30.1,
    longitude: 31.6,
    accuracy: 12,
  });

  expect(
    Location.requestForegroundPermissionsAsync
  ).not.toHaveBeenCalled();
});

test('permission granted after the user is asked: returns coordinates', async () => {
  setup({
    requested: { granted: true, canAskAgain: true },
  });

  const result = await getCurrentCoordinates();

  expect(
    Location.requestForegroundPermissionsAsync
  ).toHaveBeenCalledTimes(1);

  expect(result.data.latitude).toBe(30.1);
});

test('permission denied (can ask again): friendly error and no GPS read', async () => {
  setup({
    requested: { granted: false, canAskAgain: true },
  });

  const result = await getCurrentCoordinates();

  expect(result.data).toBeNull();

  expect(result.error.code).toBe(
    ERROR_CODES.LOCATION_PERMISSION_DENIED
  );

  expect(Location.getCurrentPositionAsync).not.toHaveBeenCalled();
});

test('permission blocked: does not prompt and reports blocked', async () => {
  setup({
    existing: { granted: false, canAskAgain: false },
  });

  const result = await getCurrentCoordinates();

  expect(result.error.code).toBe(
    ERROR_CODES.LOCATION_PERMISSION_BLOCKED
  );

  expect(
    Location.requestForegroundPermissionsAsync
  ).not.toHaveBeenCalled();

  expect(Location.getCurrentPositionAsync).not.toHaveBeenCalled();
});

test('location services turned off: reports it and does not read GPS', async () => {
  setup({
    existing: { granted: true, canAskAgain: true },
    services: false,
  });

  const result = await getCurrentCoordinates();

  expect(result.error.code).toBe(
    ERROR_CODES.LOCATION_SERVICES_DISABLED
  );

  expect(Location.getCurrentPositionAsync).not.toHaveBeenCalled();
});

describe('GPS failures never throw and never leak raw errors', () => {
  const granted = {
    granted: true,
    canAskAgain: true,
  };

  test('native error while reading position', async () => {
    setup({ existing: granted });

    Location.getCurrentPositionAsync.mockRejectedValue(
      new Error('E_LOCATION_UNAVAILABLE secret')
    );

    const result = await getCurrentCoordinates();

    expect(result.error.code).toBe(
      ERROR_CODES.LOCATION_UNAVAILABLE
    );

    expect(result.error.message).not.toMatch(
      /secret|E_LOCATION/
    );
  });

  test('permission API itself throws', async () => {
    Location.getForegroundPermissionsAsync.mockRejectedValue(
      new Error('native module missing')
    );

    const result = await getCurrentCoordinates();

    expect(result.error.code).toBe(
      ERROR_CODES.LOCATION_UNAVAILABLE
    );
  });

  test('invalid coordinates returned by the device', async () => {
    setup({
      existing: granted,
      pos: {
        coords: {
          latitude: NaN,
          longitude: 31,
        },
      },
    });

    expect(
      (await getCurrentCoordinates()).error.code
    ).toBe(ERROR_CODES.LOCATION_UNAVAILABLE);

    setup({
      existing: granted,
      pos: null,
    });

    expect(
      (await getCurrentCoordinates()).error.code
    ).toBe(ERROR_CODES.LOCATION_UNAVAILABLE);
  });

  test('GPS that never answers times out', async () => {
    setup({ existing: granted });

    Location.getCurrentPositionAsync.mockReturnValue(
      new Promise(() => {})
    );

    const result = await getCurrentCoordinates({
      timeoutMs: 20,
    });

    expect(result.error.code).toBe(
      ERROR_CODES.LOCATION_UNAVAILABLE
    );
  });
});

test('background location is never requested', async () => {
  setup({
    requested: { granted: true, canAskAgain: true },
  });

  await getCurrentCoordinates();

  expect(
    Location.requestBackgroundPermissionsAsync
  ).not.toHaveBeenCalled();
});
