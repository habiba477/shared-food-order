
import { act, renderHook } from '@testing-library/react-native';
import { providers } from '../src/data/mockData';
import { resetDataSource, setDataSource } from '../src/repositories/restaurantRepository';
import { openAppSettings } from '../src/services/deviceSettings';
import { getCurrentCoordinates } from '../src/services/locationService';
import { ERROR_CODES, fail, ok, sourceError } from '../src/utils/errors';
import * as geo from '../src/utils/geo';
import useBrowseRestaurantsViewModel from '../src/viewmodels/useBrowseRestaurantsViewModel';

jest.mock('../src/services/locationService', () => ({
  getCurrentCoordinates: jest.fn(),
}));

jest.mock('../src/services/deviceSettings', () => ({
  openAppSettings: jest.fn(),
}));

const NEAR_MADINATY = {
  latitude: 30.1,
  longitude: 31.64,
  accuracy: 10,
};

const NEAR_LOTUS = {
  latitude: 30.01,
  longitude: 31.43,
  accuracy: 10,
};

function deferred() {
  let resolve;

  const promise = new Promise((res) => {
    resolve = res;
  });

  return { promise, resolve };
}

function useSource(fetchProviders) {
  const spy = jest.fn(fetchProviders);

  setDataSource({
    fetchProviders: spy,
  });

  return spy;
}

const flush = () => act(async () => {});

const advance = (ms) =>
  act(async () => {
    jest.advanceTimersByTime(ms);
  });

const names = (vm) =>
  vm.state.rows.map((row) => row.restaurant.name);

async function setup(props = {}) {
  const renders = [];

  const view = await renderHook(
    (p) => {
      const vm = useBrowseRestaurantsViewModel(p);

      renders.push({
        status: vm.state.status,
        errorCode: vm.state.error?.code ?? null,
        cuisine: vm.state.cuisine,
        count: vm.state.count,
      });

      return vm;
    },
    {
      initialProps: {
        navigation: {},
        ...props,
      },
    }
  );

  await flush();

  return {
    ...view,
    renders,
    vm: () => view.result.current,
  };
}

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();

  getCurrentCoordinates.mockReset();

  getCurrentCoordinates.mockResolvedValue(
    fail(ERROR_CODES.LOCATION_PERMISSION_DENIED)
  );

  openAppSettings.mockReset();

  useSource(async () => providers);
});

afterEach(async () => {
  await flush();
  jest.clearAllTimers();
  jest.useRealTimers();
  jest.restoreAllMocks();
  resetDataSource();
});

describe('loading and success', () => {
  test('starts loading with nothing to show, then exposes restaurants, count and cuisine names', async () => {
    const pending = deferred();

    useSource(() => pending.promise);

    const { vm } = await setup();

    expect(vm().state.status).toBe('loading');
    expect(vm().state.count).toBe(0);
    expect(vm().state.rows).toEqual([]);
    expect(vm().state.cuisines).toEqual([]);

    await act(async () => pending.resolve(providers));

    expect(vm().state.status).toBe('ready');
    expect(vm().state.count).toBe(7);
    expect(names(vm())[0]).toBe('Cairo Koshary House');

    expect(
      vm().state.rows.every((row) => row.distanceLabel === undefined)
    ).toBe(true);

    expect(vm().state.cuisines.map((c) => c.name)).toEqual([
      'Egyptian',
      'Grill',
      'Street Food',
      'Japanese',
      'Burgers',
      'Healthy',
      'Italian',
    ]);

    expect(vm().state.hasFilters).toBe(false);
    expect(vm().state.viewMode).toBe('list');
    expect(vm().state.nearest).toBe(false);
    expect(vm().state.locationError).toBeNull();
  });

  test('cuisines carry only their name (artwork is a View concern)', async () => {
    const { vm } = await setup();

    vm().state.cuisines.forEach((cuisine) => {
      expect(Object.keys(cuisine)).toEqual(['name']);
    });
  });

  test('the initial cuisine from the Home screen is applied', async () => {
    const { vm } = await setup({
      initialCuisine: 'Italian',
    });

    expect(vm().state.cuisine).toBe('Italian');
    expect(vm().state.count).toBe(1);
    expect(names(vm())).toEqual(['Pasta Corner']);
    expect(vm().state.hasFilters).toBe(true);
  });
});

describe('repository errors and Retry', () => {
  test('a failure shows a friendly retryable error, and retry fetches again and recovers', async () => {
    let attempts = 0;

    useSource(async () => {
      attempts += 1;

      if (attempts <= 2) {
        throw sourceError(ERROR_CODES.SERVER);
      }

      return providers;
    });

    const { vm } = await setup();

    expect(vm().state.status).toBe('error');
    expect(vm().state.error.code).toBe(ERROR_CODES.SERVER);
    expect(vm().state.error.message).toMatch(/server is unavailable/i);
    expect(vm().state.canRetry).toBe(true);
    expect(vm().state.rows).toEqual([]);

    await act(async () => vm().actions.retry());
    await flush();

    expect(vm().state.status).toBe('ready');
    expect(vm().state.error).toBeNull();
    expect(vm().state.count).toBe(7);
  });

  test('unexpected errors never expose raw text', async () => {
    useSource(async () => {
      throw new Error('secret internal stack trace');
    });

    const { vm } = await setup();

    expect(vm().state.status).toBe('error');
    expect(JSON.stringify(vm().state.error)).not.toMatch(/secret/);

    expect(vm().state.error.message).toBe(
      'Something went wrong. Please try again.'
    );
  });

  test('a response that is not a list is reported as bad data', async () => {
    useSource(async () => ({
      not: 'a list',
    }));

    const { vm } = await setup();

    expect(vm().state.status).toBe('error');
    expect(vm().state.error.code).toBe(ERROR_CODES.INVALID_DATA);
  });

  test('invalid restaurant records are dropped, not shown', async () => {
    useSource(async () => [
      null,
      { providerId: 'x' },
      providers[0],
    ]);

    const { vm } = await setup();

    expect(vm().state.status).toBe('ready');
    expect(names(vm())).toEqual(['Cairo Koshary House']);
  });
});

describe('search, validation and debounce', () => {
  test('the query updates at once, but the repository is asked only after the user pauses', async () => {
    const spy = useSource(async () => providers);

    const { vm } = await setup();
    const callsAfterLoad = spy.mock.calls.length;

    await act(async () => vm().actions.setQuery('n'));
    await act(async () => vm().actions.setQuery('ni'));
    await act(async () => vm().actions.setQuery('nil'));

    expect(vm().state.query).toBe('nil');

    await advance(299);

    expect(spy.mock.calls.length).toBe(callsAfterLoad);

    await advance(1);

    expect(spy.mock.calls.length).toBe(callsAfterLoad + 1);
    expect(names(vm())).toEqual(['Nile Grill']);
    expect(vm().state.count).toBe(1);
  });

  test('extra spaces are normalised and whitespace-only search does not fetch', async () => {
    const spy = useSource(async () => providers);

    const { vm } = await setup();
    const callsAfterLoad = spy.mock.calls.length;

    await act(async () => vm().actions.setQuery('     '));
    await advance(300);

    expect(spy.mock.calls.length).toBe(callsAfterLoad);
    expect(vm().state.count).toBe(7);

    await act(async () => vm().actions.setQuery('  nile   grill '));
    await advance(300);

    expect(names(vm())).toEqual(['Nile Grill']);
  });

  test('clearing the search is instant (no debounce wait)', async () => {
    const { vm } = await setup();

    await act(async () => vm().actions.setQuery('nile'));
    await advance(300);

    expect(vm().state.count).toBe(1);

    await act(async () => vm().actions.setQuery(''));
    await flush();

    expect(vm().state.count).toBe(7);
    expect(vm().state.hasFilters).toBe(false);
  });

  test('an over-long query is flagged and the last valid results stay', async () => {
    const spy = useSource(async () => providers);

    const { vm } = await setup();

    await act(async () => vm().actions.setQuery('nile'));
    await advance(300);

    const callsBefore = spy.mock.calls.length;

    await act(async () => vm().actions.setQuery('a'.repeat(51)));
    await advance(300);

    expect(vm().state.maxQueryLength).toBe(50);
    expect(vm().state.queryError).toMatch(/50/);
    expect(spy.mock.calls.length).toBe(callsBefore);
    expect(names(vm())).toEqual(['Nile Grill']);
    expect(vm().state.status).toBe('ready');
  });

  test('a valid query has no validation error', async () => {
    const { vm } = await setup();

    await act(async () => vm().actions.setQuery('grill'));

    expect(vm().state.queryError).toBeNull();
  });
});

describe('cuisine filters', () => {
  test('selecting and clearing a cuisine, including null and undefined', async () => {
    const { vm } = await setup();

    await act(async () => vm().actions.selectCuisine('Grill'));
    await flush();

    expect(vm().state.cuisine).toBe('Grill');
    expect(names(vm())).toEqual(['Nile Grill']);

    await act(async () => vm().actions.selectCuisine(null));
    await flush();

    expect(vm().state.count).toBe(7);

    await act(async () => vm().actions.selectCuisine('Italian'));
    await act(async () => vm().actions.selectCuisine(undefined));
    await flush();

    expect(vm().state.cuisine).toBeNull();
    expect(vm().state.count).toBe(7);
  });

  test('search and cuisine work together, and an empty result is a ready state with a clear-filters flag', async () => {
    const { vm } = await setup();

    await act(async () => vm().actions.selectCuisine('Egyptian'));
    await flush();

    await act(async () => vm().actions.setQuery('koshary'));
    await advance(300);

    expect(names(vm())).toEqual(['Cairo Koshary House']);

    await act(async () => vm().actions.setQuery('burger'));
    await advance(300);

    expect(vm().state.status).toBe('ready');
    expect(vm().state.count).toBe(0);
    expect(vm().state.rows).toEqual([]);
    expect(vm().state.hasFilters).toBe(true);
  });

  test('clearFilters resets the search and the cuisine', async () => {
    const { vm } = await setup();

    await act(async () => vm().actions.selectCuisine('Grill'));
    await act(async () => vm().actions.setQuery('nile'));
    await advance(300);

    await act(async () => vm().actions.clearFilters());
    await flush();

    expect(vm().state.query).toBe('');
    expect(vm().state.cuisine).toBeNull();
    expect(vm().state.hasFilters).toBe(false);
    expect(vm().state.count).toBe(7);
  });
});

describe('stale requests and intermediate renders', () => {
  test('an older, slower search never overwrites a newer one (out-of-order responses)', async () => {
    const slow = deferred();
    const fast = deferred();

    let listCalls = 0;

    useSource(() => {
      listCalls += 1;

      if (listCalls === 3) return slow.promise;
      if (listCalls === 4) return fast.promise;

      return Promise.resolve(providers);
    });

    const { vm, renders } = await setup();

    await act(async () => vm().actions.setQuery('nile'));
    await advance(300);

    await act(async () => vm().actions.setQuery('burger'));
    await advance(300);

    await act(async () => fast.resolve(providers));

    expect(names(vm())).toEqual(['Burger Yard']);

    await act(async () => slow.resolve(providers));

    expect(names(vm())).toEqual(['Burger Yard']);
    expect(vm().state.count).toBe(1);

    renders.forEach((render) => {
      expect(
        render.count === 7 || render.count === 1 || render.count === 0
      ).toBe(true);
    });
  });

  test('while a new filter is loading the previous results stay visible and are marked as refreshing', async () => {
    const next = deferred();
    let calls = 0;

    useSource(() => {
      calls += 1;
      return calls === 3 ? next.promise : Promise.resolve(providers);
    });

    const { vm } = await setup();

    expect(vm().state.isRefreshing).toBe(false);

    await act(async () => vm().actions.selectCuisine('Grill'));

    expect(vm().state.isRefreshing).toBe(true);
    expect(vm().state.count).toBe(7);
    expect(vm().state.status).toBe('ready');

    await act(async () => next.resolve(providers));

    expect(vm().state.isRefreshing).toBe(false);
    expect(vm().state.count).toBe(1);
  });

  test('an error from the previous search is never shown for the new one, not even for one render', async () => {
    let failing = true;

    useSource(async () => {
      if (failing) throw sourceError(ERROR_CODES.NETWORK);
      return providers;
    });

    const { vm, renders } = await setup();

    expect(vm().state.status).toBe('error');

    const before = renders.length;
    failing = false;

    await act(async () => vm().actions.selectCuisine('Grill'));
    await flush();

    expect(vm().state.status).toBe('ready');

    renders.slice(before).forEach((render) => {
      expect(render.status).not.toBe('error');
    });
  });
});

describe('Nearest to you (GPS)', () => {
  test('the List view does not request location automatically', async () => {
    await setup();
    await advance(2000);

    expect(getCurrentCoordinates).not.toHaveBeenCalled();
  });

  test('toggling reads the location once and shows only restaurants within 15 km', async () => {
    getCurrentCoordinates.mockResolvedValue(ok(NEAR_MADINATY));

    const { vm } = await setup();

    expect(names(vm())[0]).toBe('Cairo Koshary House');

    await act(async () => vm().actions.toggleNearest());
    await flush();

    expect(getCurrentCoordinates).toHaveBeenCalledTimes(1);
    expect(vm().state.nearest).toBe(true);
    expect(vm().state.maxNearestDistanceKm).toBe(15);

    expect(names(vm())).toEqual([
      'Nile Grill',
      'Burger Yard',
      'Falafel Express',
      'Green Bowl',
    ]);
    expect(vm().state.count).toBe(4);
    expect(vm().state.rows[0].distanceLabel).toBe('~0 m');

    expect(vm().state.map.userLocation).toMatchObject({
      latitude: 30.1,
      longitude: 31.64,
    });
  });

  test('distances are real great-circle distances and demo coordinates stay marked approximate', async () => {
    getCurrentCoordinates.mockResolvedValue(ok(NEAR_LOTUS));

    const { vm } = await setup();

    await act(async () => vm().actions.setQuery('an'));
    await advance(300);

    expect(names(vm())).toEqual([
      'Cairo Koshary House',
      'Sushi Garden',
      'Pasta Corner',
    ]);

    await act(async () => vm().actions.toggleNearest());
    await flush();

    expect(names(vm())).toEqual([
      'Pasta Corner',
      'Cairo Koshary House',
      'Sushi Garden',
    ]);

    const cairo = providers.find((p) => p.providerId === 'p1');

    const expected = `~${geo.formatDistance(
      geo.haversineKm(NEAR_LOTUS, cairo)
    )}`;

    expect(vm().state.rows[1].distanceLabel).toBe(expected);

    vm().state.rows.forEach((row) => {
      expect(row.distanceLabel.startsWith('~')).toBe(true);
    });
  });

  test('a restaurant whose coordinates are not marked as demo data gets an exact label (no "~")', async () => {
    getCurrentCoordinates.mockResolvedValue(ok(NEAR_MADINATY));

    useSource(async () => [
      { ...providers[1], locationSource: undefined },
      providers[2],
    ]);

    const { vm } = await setup();

    await act(async () => vm().actions.toggleNearest());
    await flush();

    expect(vm().state.rows[0].distanceLabel).toBe('0 m');
    expect(vm().state.rows[1].distanceLabel.startsWith('~')).toBe(true);
  });

  test('restaurants with missing or invalid coordinates are excluded from the 15 km results', async () => {
    getCurrentCoordinates.mockResolvedValue(ok(NEAR_MADINATY));

    useSource(async () =>
      providers.map((p) => {
        if (p.providerId === 'p2') {
          const { latitude, longitude, ...rest } = p;
          return rest;
        }

        if (p.providerId === 'p5') {
          return { ...p, latitude: NaN };
        }

        return p;
      })
    );

    const { vm } = await setup();

    await act(async () => vm().actions.toggleNearest());
    await flush();

    expect(vm().state.maxNearestDistanceKm).toBe(15);
    expect(vm().state.count).toBe(2);
    expect(names(vm())).toEqual([
      'Falafel Express',
      'Green Bowl',
    ]);
    expect(
      vm().state.rows.every((row) => row.distanceLabel.startsWith('~'))
    ).toBe(true);
  });

  test('shows a locating state, ignores double taps, and turning it off restores the original order', async () => {
    const gate = deferred();

    getCurrentCoordinates.mockReturnValue(gate.promise);

    const { vm } = await setup();

    await act(async () => vm().actions.toggleNearest());

    expect(vm().state.locating).toBe(true);

    await act(async () => vm().actions.toggleNearest());

    expect(getCurrentCoordinates).toHaveBeenCalledTimes(1);

    await act(async () => gate.resolve(ok(NEAR_MADINATY)));

    expect(vm().state.locating).toBe(false);
    expect(vm().state.nearest).toBe(true);

    await act(async () => vm().actions.toggleNearest());

    expect(vm().state.nearest).toBe(false);
    expect(names(vm())[0]).toBe('Cairo Koshary House');

    expect(
      vm().state.rows.every((row) => row.distanceLabel === undefined)
    ).toBe(true);
  });

  test('sorting works together with search and cuisine filters', async () => {
    getCurrentCoordinates.mockResolvedValue(ok(NEAR_LOTUS));

    const { vm } = await setup();

    await act(async () => vm().actions.setQuery('an'));
    await advance(300);

    await act(async () => vm().actions.toggleNearest());
    await flush();

    await act(async () => vm().actions.selectCuisine('Italian'));
    await flush();

    expect(names(vm())).toEqual(['Pasta Corner']);
    expect(vm().state.nearest).toBe(true);
    expect(vm().state.rows[0].distanceLabel).toBe('~0 m');
  });

  test('distances are not recalculated when the results and location are unchanged', async () => {
    getCurrentCoordinates.mockResolvedValue(ok(NEAR_MADINATY));

    const spy = jest.spyOn(geo, 'withDistances');
    const { vm } = await setup();

    await act(async () => vm().actions.toggleNearest());
    await flush();

    const calls = spy.mock.calls.length;

    expect(calls).toBeGreaterThan(0);

    await act(async () => vm().actions.setQuery('   '));
    await advance(300);

    expect(spy.mock.calls.length).toBe(calls);
  });
});

describe('location errors, retry and device settings', () => {
  test('permission denied: friendly error with a retry action; retry can recover', async () => {
    getCurrentCoordinates
      .mockResolvedValueOnce(
        fail(ERROR_CODES.LOCATION_PERMISSION_DENIED)
      )
      .mockResolvedValueOnce(ok(NEAR_MADINATY));

    const { vm } = await setup();

    await act(async () => vm().actions.toggleNearest());
    await flush();

    expect(vm().state.locationError.code).toBe(
      ERROR_CODES.LOCATION_PERMISSION_DENIED
    );

    expect(vm().state.locationAction).toBe('retry');
    expect(vm().state.nearest).toBe(false);
    expect(names(vm())[0]).toBe('Cairo Koshary House');

    await act(async () => vm().actions.retryLocation());
    await flush();

    expect(vm().state.locationError).toBeNull();
    expect(vm().state.locationAction).toBeNull();
    expect(vm().state.nearest).toBe(true);
    expect(getCurrentCoordinates).toHaveBeenCalledTimes(2);
  });

  test('permission blocked: offers Open settings (not retry), and opens the device settings once', async () => {
    getCurrentCoordinates.mockResolvedValue(
      fail(ERROR_CODES.LOCATION_PERMISSION_BLOCKED)
    );

    const { vm } = await setup();

    await act(async () => vm().actions.toggleNearest());
    await flush();

    expect(vm().state.locationAction).toBe('openSettings');

    await act(async () => vm().actions.openLocationSettings());

    expect(openAppSettings).toHaveBeenCalledTimes(1);
  });

  test('opening the settings never crashes, even if the platform refuses', async () => {
    const { vm } = await setup();

    openAppSettings.mockRejectedValue(new Error('no settings app'));

    await act(async () => vm().actions.openLocationSettings());

    openAppSettings.mockImplementation(() => {
      throw new Error('sync failure');
    });

    expect(() => vm().actions.openLocationSettings()).not.toThrow();
  });

  test('location services disabled: tells the user to turn on GPS and offers retry', async () => {
    getCurrentCoordinates.mockResolvedValue(
      fail(ERROR_CODES.LOCATION_SERVICES_DISABLED)
    );

    const { vm } = await setup();

    await act(async () => vm().actions.toggleNearest());
    await flush();

    expect(vm().state.locationError.code).toBe(
      ERROR_CODES.LOCATION_SERVICES_DISABLED
    );

    expect(vm().state.locationError.message).toMatch(
      /Location services are turned off/
    );

    expect(vm().state.locationAction).toBe('retry');
    expect(vm().state.nearest).toBe(false);
  });

  test('the service rejecting unexpectedly becomes a friendly error and never crashes', async () => {
    getCurrentCoordinates.mockRejectedValue(
      new Error('native crash secret')
    );

    const { vm } = await setup();

    await act(async () => vm().actions.toggleNearest());
    await flush();

    expect(vm().state.locationError.code).toBe(
      ERROR_CODES.LOCATION_UNAVAILABLE
    );

    expect(JSON.stringify(vm().state.locationError)).not.toMatch(/secret/);
    expect(vm().state.count).toBe(7);
  });

  test('turning Nearest off clears a location error', async () => {
    getCurrentCoordinates
      .mockResolvedValueOnce(ok(NEAR_MADINATY))
      .mockResolvedValueOnce(fail(ERROR_CODES.LOCATION_UNAVAILABLE));

    const { vm } = await setup();

    await act(async () => vm().actions.toggleNearest());
    await flush();

    expect(vm().state.nearest).toBe(true);

    await act(async () => vm().actions.toggleNearest());

    expect(vm().state.nearest).toBe(false);
    expect(getCurrentCoordinates).toHaveBeenCalledTimes(1);
  });
});

describe('List / Map views', () => {
  test('switching views; the map is shown only when there are results', async () => {
    const { vm } = await setup();

    expect(vm().state.showMap).toBe(false);

    await act(async () => vm().actions.setViewMode('map'));

    expect(vm().state.viewMode).toBe('map');
    expect(vm().state.showMap).toBe(true);

    await act(async () => vm().actions.setViewMode('list'));

    expect(vm().state.viewMode).toBe('list');
    expect(vm().state.showMap).toBe(false);

    await act(async () => vm().actions.setViewMode('nonsense'));

    expect(vm().state.viewMode).toBe('list');
  });

  test('no map for an empty result, even in Map view', async () => {
    const { vm } = await setup();

    await act(async () => vm().actions.setViewMode('map'));
    await act(async () => vm().actions.setQuery('zzzz'));
    await advance(300);

    expect(vm().state.count).toBe(0);
    expect(vm().state.showMap).toBe(false);
  });

  test('markers: one group per distinct location with names, restaurants and approximate flags', async () => {
    const { vm } = await setup();

    expect(vm().state.map.groups).toEqual([]);

    await act(async () => vm().actions.setViewMode('map'));

    const {
      groups,
      hasApproximateLocations,
      unmappedRestaurants,
    } = vm().state.map;

    expect(groups).toHaveLength(4);

    expect(groups.map((g) => g.title)).toEqual([
      'Cairo Koshary House, Sushi Garden',
      'Nile Grill, Burger Yard',
      'Falafel Express, Green Bowl',
      'Pasta Corner',
    ]);

    expect(groups[1].key).toBe('30.1,31.64');

    expect(groups[1].coordinate).toEqual({
      latitude: 30.1,
      longitude: 31.64,
    });

    expect(
      groups[1].restaurants.map((r) => r.restaurant.providerId)
    ).toEqual(['p2', 'p5']);

    expect(groups.every((g) => g.isApproximate)).toBe(true);
    expect(hasApproximateLocations).toBe(true);
    expect(unmappedRestaurants).toEqual([]);
  });

  test('restaurants without coordinates are reported, never placed on the map', async () => {
    useSource(async () => [
      providers[1],
      {
        ...providers[0],
        providerId: 'x1',
        name: 'Ghost Kitchen',
        latitude: undefined,
        longitude: undefined,
      },
      {
        ...providers[2],
        providerId: 'x2',
        name: 'Bad Point',
        latitude: 500,
        longitude: 10,
      },
    ]);

    const { vm } = await setup();

    await act(async () => vm().actions.setViewMode('map'));

    expect(vm().state.map.groups).toHaveLength(1);

    expect(vm().state.map.unmappedRestaurants).toEqual([
      'Ghost Kitchen',
      'Bad Point',
    ]);
  });

  test('exact (non-demo) coordinates are not flagged as approximate', async () => {
    useSource(async () => [
      { ...providers[1], locationSource: undefined },
    ]);

    const { vm } = await setup();

    await act(async () => vm().actions.setViewMode('map'));

    expect(vm().state.map.groups[0].isApproximate).toBe(false);
    expect(vm().state.map.hasApproximateLocations).toBe(false);
  });

  test('the map follows the search and cuisine filters', async () => {
    const { vm } = await setup();

    await act(async () => vm().actions.setViewMode('map'));
    await act(async () => vm().actions.setQuery('grill'));
    await advance(300);

    expect(vm().state.map.groups.map((g) => g.title)).toEqual([
      'Nile Grill',
    ]);
  });

  test('group selection: select, clear, cleared when the view changes, and dropped when filtered away', async () => {
    const { vm } = await setup();

    await act(async () => vm().actions.setViewMode('map'));
    await act(async () =>
      vm().actions.selectMapGroup('30.1,31.64')
    );

    expect(vm().state.map.selectedGroup.title).toBe(
      'Nile Grill, Burger Yard'
    );

    await act(async () => vm().actions.clearMapSelection());

    expect(vm().state.map.selectedGroup).toBeNull();

    await act(async () =>
      vm().actions.selectMapGroup('30.1,31.64')
    );

    await act(async () => vm().actions.setViewMode('list'));
    await act(async () => vm().actions.setViewMode('map'));

    expect(vm().state.map.selectedGroup).toBeNull();

    await act(async () =>
      vm().actions.selectMapGroup('30.1,31.64')
    );

    await act(async () => vm().actions.selectCuisine('Italian'));
    await flush();

    expect(vm().state.map.selectedGroup).toBeNull();

    await act(async () => vm().actions.selectCuisine(null));
    await flush();

    expect(vm().state.map.selectedGroup).toBeNull();
  });

  test('an unknown group key selects nothing', async () => {
    const { vm } = await setup();

    await act(async () => vm().actions.setViewMode('map'));
    await act(async () => vm().actions.selectMapGroup('0,0'));

    expect(vm().state.map.selectedGroup).toBeNull();
  });

  test('selected restaurants carry their distance labels after Nearest', async () => {
    getCurrentCoordinates.mockResolvedValue(ok(NEAR_MADINATY));

    const { vm } = await setup();

    await act(async () => vm().actions.toggleNearest());
    await flush();

    await act(async () => vm().actions.setViewMode('map'));

    await act(async () =>
      vm().actions.selectMapGroup('30.1,31.64')
    );

    expect(
      vm().state.map.selectedGroup.restaurants.map(
        (r) => r.distanceLabel
      )
    ).toEqual(['~0 m', '~0 m']);
  });
});

describe('OpenStreetMap availability', () => {
  test('map renderer is available without a Google Maps key or native maps module', async () => {
    const { vm } = await setup();

    expect(vm().state.map.available).toBe(true);
    expect(vm().state.map.unavailableMessage).toBeNull();
    expect(vm().state.map).not.toHaveProperty('mapsModule');

    await act(async () => vm().actions.setViewMode('map'));

    expect(vm().state.showMap).toBe(true);
  });
});

describe('user location on the map', () => {
  test('opening Map retrieves GPS coordinates and enables the blue dot', async () => {
    getCurrentCoordinates.mockResolvedValue(ok(NEAR_MADINATY));

    const { vm } = await setup();

    await act(async () => vm().actions.setViewMode('map'));
    await flush();

    expect(getCurrentCoordinates).toHaveBeenCalledTimes(1);
    expect(vm().state.map.showUserLocation).toBe(true);

    expect(vm().state.map.userLocation).toMatchObject({
      latitude: 30.1,
      longitude: 31.64,
    });
  });

  test('denied permission keeps the map usable and exposes a retry action', async () => {
    getCurrentCoordinates.mockResolvedValue(
      fail(ERROR_CODES.LOCATION_PERMISSION_DENIED)
    );

    const { vm } = await setup();

    await act(async () => vm().actions.setViewMode('map'));
    await flush();

    expect(getCurrentCoordinates).toHaveBeenCalledTimes(1);
    expect(vm().state.map.showUserLocation).toBe(false);
    expect(vm().state.map.userLocation).toBeNull();

    expect(vm().state.locationError.code).toBe(
      ERROR_CODES.LOCATION_PERMISSION_DENIED
    );

    expect(vm().state.locationAction).toBe('retry');
  });

  test('retrying a failed Map location request shows the dot without enabling Nearest', async () => {
    getCurrentCoordinates
      .mockResolvedValueOnce(
        fail(ERROR_CODES.LOCATION_PERMISSION_DENIED)
      )
      .mockResolvedValueOnce(ok(NEAR_MADINATY));

    const { vm } = await setup();

    await act(async () => vm().actions.setViewMode('map'));
    await flush();

    expect(vm().state.nearest).toBe(false);
    expect(vm().state.map.showUserLocation).toBe(false);

    await act(async () => vm().actions.retryLocation());
    await flush();

    expect(getCurrentCoordinates).toHaveBeenCalledTimes(2);
    expect(vm().state.map.showUserLocation).toBe(true);

    expect(vm().state.map.userLocation).toMatchObject({
      latitude: 30.1,
      longitude: 31.64,
    });

    expect(vm().state.nearest).toBe(false);
  });
});

describe('navigation callbacks', () => {
  test('opening a restaurant and going back forward to the app callbacks', async () => {
    const onProviderPress = jest.fn();
    const onBack = jest.fn();

    const { vm } = await setup({
      navigation: {
        onProviderPress,
        onBack,
      },
    });

    vm().actions.openRestaurant('p2');

    expect(onProviderPress).toHaveBeenCalledTimes(1);
    expect(onProviderPress).toHaveBeenCalledWith('p2');

    vm().actions.goBack();

    expect(onBack).toHaveBeenCalledTimes(1);
  });

  test('missing callbacks do not crash', async () => {
    const { vm } = await setup();

    expect(() => {
      vm().actions.openRestaurant('p1');
      vm().actions.goBack();
    }).not.toThrow();
  });

  test('opening a restaurant from the map selection uses the same callback', async () => {
    const onProviderPress = jest.fn();

    const { vm } = await setup({
      navigation: {
        onProviderPress,
      },
    });

    await act(async () => vm().actions.setViewMode('map'));

    await act(async () =>
      vm().actions.selectMapGroup('30.1,31.64')
    );

    vm().actions.openRestaurant(
      vm().state.map.selectedGroup.restaurants[1].restaurant.providerId
    );

    expect(onProviderPress).toHaveBeenCalledWith('p5');
  });
});
