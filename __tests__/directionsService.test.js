
import { fetchDrivingRoute } from '../src/services/directionsService';

const origin = {
  latitude: 30.01,
  longitude: 31.49,
};

const destination = {
  latitude: 30.12,
  longitude: 31.61,
};

const successfulResponse = {
  code: 'Ok',
  routes: [
    {
      distance: 2500,
      duration: 420,
      geometry: {
        type: 'LineString',
        coordinates: [
          [31.49, 30.01],
          [31.52, 30.04],
          [31.56, 30.08],
          [31.61, 30.12],
        ],
      },
    },
  ],
};

describe('directionsService', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    global.fetch = jest.fn();
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  test('requests a full driving route using OSRM GeoJSON', async () => {
    global.fetch.mockResolvedValue({
      ok: true,
      json: async () => successfulResponse,
    });

    const result = await fetchDrivingRoute(origin, destination);

    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringContaining(
        '31.49,30.01;31.61,30.12?overview=full&geometries=geojson',
      ),
      expect.objectContaining({
        method: 'GET',
        headers: { Accept: 'application/json' },
      }),
    );

    expect(result.coordinates).toEqual([
      { latitude: 30.01, longitude: 31.49 },
      { latitude: 30.04, longitude: 31.52 },
      { latitude: 30.08, longitude: 31.56 },
      { latitude: 30.12, longitude: 31.61 },
    ]);

    expect(result.distanceMeters).toBe(2500);
    expect(result.durationSeconds).toBe(420);
  });

  test('rejects missing coordinates without making a request', async () => {
    await expect(
      fetchDrivingRoute(
        { latitude: null, longitude: 31.49 },
        destination,
      ),
    ).rejects.toThrow(/valid restaurant and delivery address/);

    expect(global.fetch).not.toHaveBeenCalled();
  });

  test('rejects invalid coordinate ranges', async () => {
    await expect(
      fetchDrivingRoute(
        { latitude: 120, longitude: 31.49 },
        destination,
      ),
    ).rejects.toThrow(/valid restaurant and delivery address/);

    expect(global.fetch).not.toHaveBeenCalled();
  });

  test('handles an OSRM NoRoute response', async () => {
    global.fetch.mockResolvedValue({
      ok: true,
      json: async () => ({ code: 'NoRoute', routes: [] }),
    });

    await expect(
      fetchDrivingRoute(origin, destination),
    ).rejects.toThrow(/No drivable road route was found/);
  });

  test('handles routing server errors', async () => {
    global.fetch.mockResolvedValue({
      ok: false,
      status: 503,
    });

    await expect(
      fetchDrivingRoute(origin, destination),
    ).rejects.toThrow(/temporarily unavailable/);
  });

  test('rejects incomplete route geometry', async () => {
    global.fetch.mockResolvedValue({
      ok: true,
      json: async () => ({
        code: 'Ok',
        routes: [
          {
            geometry: {
              type: 'LineString',
              coordinates: [[31.49, 30.01]],
            },
          },
        ],
      }),
    });

    await expect(
      fetchDrivingRoute(origin, destination),
    ).rejects.toThrow(/incomplete route/);
  });
});
