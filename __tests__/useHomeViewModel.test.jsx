// MVVM Stage 5: the Home ViewModel tested WITHOUT rendering any screen.
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { providers } from '../src/data/mockData';
import { resetDataSource, setDataSource } from '../src/repositories/restaurantRepository';
import { ERROR_CODES, sourceError } from '../src/utils/errors';
import useHomeViewModel, { DEFAULT_FEATURED_LIMIT } from '../src/viewmodels/useHomeViewModel';

function deferred() {
  let resolve;
  const promise = new Promise((res) => { resolve = res; });
  return { promise, resolve };
}

// NOTE: both Home sections read the restaurant list, cuisines first (that is the hook order in the
// ViewModel), so call 1 = cuisines and call 2 = featured restaurants.
function useSource(fetchProviders) {
  const spy = jest.fn(fetchProviders);
  setDataSource({ fetchProviders: spy });
  return spy;
}

const flush = () => act(async () => {});
const ids = (section) => section.items.map((restaurant) => restaurant.providerId);

// Renders the hook and records EVERY render so tests can prove nothing stale was ever exposed.
async function setup(props = {}) {
  const renders = [];
  const view = await renderHook(
    (p) => {
      const vm = useHomeViewModel(p);
      renders.push({
        featuredLimit: p.featuredLimit ?? DEFAULT_FEATURED_LIMIT,
        featuredStatus: vm.state.featured.status,
        featuredCount: vm.state.featured.items.length,
        featuredError: vm.state.featured.error?.code ?? null,
        cuisinesStatus: vm.state.cuisines.status,
      });
      return vm;
    },
    { initialProps: { navigation: {}, ...props } }
  );
  await flush();
  return { ...view, renders, vm: () => view.result.current };
}

beforeEach(() => {
  jest.clearAllMocks();
  useSource(async () => providers);
});
afterEach(async () => {
  await flush(); // let anything in flight finish before the next test installs its own source
  jest.restoreAllMocks();
  resetDataSource();
});

describe('loading and success', () => {
  test('both sections start loading with nothing to show', async () => {
    const gate = deferred();
    useSource(() => gate.promise);
    const { vm } = await setup();

    expect(vm().state.cuisines).toMatchObject({ status: 'loading', items: [], isEmpty: false, error: null });
    expect(vm().state.featured).toMatchObject({ status: 'loading', items: [], isEmpty: false, error: null });
    await act(async () => gate.resolve(providers)); // settle before the test ends
  });

  test('cuisines load as names only (artwork is a View concern), in first-seen order', async () => {
    const { vm } = await setup();

    expect(vm().state.cuisines.status).toBe('ready');
    expect(vm().state.cuisines.items).toEqual([
      { name: 'Egyptian' }, { name: 'Grill' }, { name: 'Street Food' }, { name: 'Japanese' },
      { name: 'Burgers' }, { name: 'Healthy' }, { name: 'Italian' },
    ]);
    vm().state.cuisines.items.forEach((cuisine) => expect(Object.keys(cuisine)).toEqual(['name']));
  });

  test('featured restaurants are the first available ones (default limit 4), as clean Restaurant models', async () => {
    const { vm } = await setup();

    expect(vm().state.featured.status).toBe('ready');
    expect(ids(vm().state.featured)).toEqual(['p1', 'p2', 'p3', 'p5']);
    expect(ids(vm().state.featured)).not.toContain('p4'); // Sushi Garden is unavailable
    expect(ids(vm().state.featured)).not.toContain('p7'); // Pasta Corner is unavailable
    expect(vm().state.featured.items[0]).toMatchObject({ name: 'Cairo Koshary House', cuisine: 'Egyptian', isAvailable: true });
    vm().state.featured.items.forEach((restaurant) => expect(restaurant.isAvailable).toBe(true));
  });

  test('the sections load independently: one can be ready while the other is still loading', async () => {
    const gates = [];
    useSource(() => {
      const gate = deferred();
      gates.push(gate);
      return gate.promise;
    });
    const { vm } = await setup();
    expect(gates).toHaveLength(2); // call 1 = cuisines, call 2 = featured

    await act(async () => gates[0].resolve(providers));
    expect(vm().state.cuisines.status).toBe('ready');
    expect(vm().state.featured.status).toBe('loading');

    await act(async () => gates[1].resolve(providers));
    expect(vm().state.featured.status).toBe('ready');
  });
});

describe('repository failures and Retry', () => {
  test('when everything fails, both sections show a friendly retryable error and no items', async () => {
    useSource(async () => { throw sourceError(ERROR_CODES.SERVER); });
    const { vm } = await setup();

    ['cuisines', 'featured'].forEach((name) => {
      expect(vm().state[name].status).toBe('error');
      expect(vm().state[name].error.code).toBe(ERROR_CODES.SERVER);
      expect(vm().state[name].error.message).toMatch(/server is unavailable/i);
      expect(vm().state[name].canRetry).toBe(true);
      expect(vm().state[name].items).toEqual([]);
    });
  });

  test('unexpected errors never expose raw text', async () => {
    useSource(async () => { throw new Error('secret internal stack trace'); });
    const { vm } = await setup();

    expect(JSON.stringify(vm().state.cuisines.error)).not.toMatch(/secret/);
    expect(JSON.stringify(vm().state.featured.error)).not.toMatch(/secret/);
    expect(vm().state.featured.error.message).toBe('Something went wrong. Please try again.');
  });

  test('one section failing does not affect the other', async () => {
    let call = 0;
    useSource(async () => {
      call += 1;
      if (call === 1) throw sourceError(ERROR_CODES.NETWORK); // the cuisines request
      return providers;
    });
    const { vm } = await setup();

    expect(vm().state.cuisines.status).toBe('error');
    expect(vm().state.cuisines.error.code).toBe(ERROR_CODES.NETWORK);
    expect(vm().state.featured.status).toBe('ready');
    expect(ids(vm().state.featured)).toEqual(['p1', 'p2', 'p3', 'p5']);
  });

  test('retrying one section fetches again, recovers, and leaves the other section alone', async () => {
    let failing = true;
    const spy = useSource(async () => {
      if (failing) throw sourceError(ERROR_CODES.SERVER);
      return providers;
    });
    const { vm } = await setup();
    expect(spy).toHaveBeenCalledTimes(2);

    failing = false;
    await act(async () => vm().actions.retryCuisines());
    await flush();
    expect(spy).toHaveBeenCalledTimes(3); // only the cuisines request ran again
    expect(vm().state.cuisines.status).toBe('ready');
    expect(vm().state.cuisines.items).toHaveLength(7);
    expect(vm().state.featured.status).toBe('error'); // still failed, not retried

    await act(async () => vm().actions.retryFeatured());
    await flush();
    expect(spy).toHaveBeenCalledTimes(4);
    expect(vm().state.featured.status).toBe('ready');
    expect(ids(vm().state.featured)).toEqual(['p1', 'p2', 'p3', 'p5']);
  });

  test('a response that is not a list is reported as bad data; unusable records are dropped', async () => {
    useSource(async () => ({ not: 'a list' }));
    const bad = await setup();
    expect(bad.vm().state.cuisines.error.code).toBe(ERROR_CODES.INVALID_DATA);
    expect(bad.vm().state.featured.error.code).toBe(ERROR_CODES.INVALID_DATA);

    useSource(async () => [null, { providerId: 'x' }, providers[0]]);
    const dropped = await setup();
    expect(ids(dropped.vm().state.featured)).toEqual(['p1']);
    expect(dropped.vm().state.cuisines.items).toEqual([{ name: 'Egyptian' }]);
  });
});

describe('empty results', () => {
  test('no restaurants at all: both sections are ready and empty (not errors)', async () => {
    useSource(async () => []);
    const { vm } = await setup();

    expect(vm().state.cuisines).toMatchObject({ status: 'ready', isEmpty: true, items: [], error: null });
    expect(vm().state.featured).toMatchObject({ status: 'ready', isEmpty: true, items: [], error: null });
  });

  test('only unavailable restaurants: cuisines are still listed, featured is empty', async () => {
    useSource(async () => providers.filter((p) => !p.isAvailable));
    const { vm } = await setup();

    expect(vm().state.featured.isEmpty).toBe(true);
    expect(vm().state.cuisines.isEmpty).toBe(false);
    expect(vm().state.cuisines.items.map((c) => c.name)).toEqual(['Japanese', 'Italian']);
  });
});

describe('the featured limit input', () => {
  test('a custom limit is honoured', async () => {
    const { vm } = await setup({ featuredLimit: 2 });
    expect(ids(vm().state.featured)).toEqual(['p1', 'p2']);
  });

  test('an invalid limit is an input error that retrying cannot fix', async () => {
    const { vm } = await setup({ featuredLimit: 0 });

    expect(vm().state.featured.status).toBe('error');
    expect(vm().state.featured.error.code).toBe(ERROR_CODES.INVALID_INPUT);
    expect(vm().state.featured.canRetry).toBe(false);
    expect(vm().state.cuisines.status).toBe('ready'); // the other section is unaffected
  });
});

describe('stale data protection', () => {
  test('after the input changes, the previous items are never exposed, not even for one render', async () => {
    const view = await setup({ featuredLimit: 4 });
    expect(view.vm().state.featured.items).toHaveLength(4);
    const before = view.renders.length;

    await view.rerender({ featuredLimit: 2, navigation: {} });
    await waitFor(() => expect(view.vm().state.featured.items).toHaveLength(2));

    const afterChange = view.renders.slice(before);
    expect(afterChange.length).toBeGreaterThan(0);
    afterChange.forEach((render) => {
      expect(render.featuredLimit).toBe(2);
      expect(render.featuredCount).not.toBe(4); // the 4-item list of the old input never shows
    });
    expect(afterChange[0]).toMatchObject({ featuredStatus: 'loading', featuredCount: 0 });
    expect(view.vm().state.cuisines.status).toBe('ready'); // cuisines do not depend on the limit
  });

  test('an error for the old input is never shown for the new input, not even for one render', async () => {
    const view = await setup({ featuredLimit: 0 }); // INVALID_INPUT
    expect(view.vm().state.featured.error.code).toBe(ERROR_CODES.INVALID_INPUT);
    const before = view.renders.length;

    await view.rerender({ featuredLimit: 3, navigation: {} });
    await waitFor(() => expect(view.vm().state.featured.status).toBe('ready'));

    view.renders.slice(before).forEach((render) => expect(render.featuredError).toBeNull());
    expect(view.vm().state.featured.items).toHaveLength(3);
  });

  test('a slow answer for an old input never overwrites the newest one (out-of-order responses)', async () => {
    const gates = [];
    useSource(() => {
      const gate = deferred();
      gates.push(gate);
      return gate.promise;
    });
    const view = await setup({ featuredLimit: 4 }); // call 1 = cuisines, call 2 = featured(4)
    await view.rerender({ featuredLimit: 2, navigation: {} }); // call 3 = featured(2)
    expect(gates).toHaveLength(3);

    await act(async () => gates[2].resolve(providers)); // the newest finishes first
    await waitFor(() => expect(view.vm().state.featured.items).toHaveLength(2));
    await act(async () => gates[1].resolve(providers)); // the old, slow one finishes last
    await act(async () => gates[0].resolve(providers));

    expect(view.vm().state.featured.items).toHaveLength(2);
    view.renders.forEach((render) => {
      if (render.featuredLimit === 2) expect(render.featuredCount).not.toBe(4);
    });
  });

  test('results arriving after the screen was closed are ignored without errors', async () => {
    const errors = jest.spyOn(console, 'error').mockImplementation(() => {});
    const gate = deferred();
    useSource(() => gate.promise);
    const view = await setup();

    await view.unmount();
    await act(async () => gate.resolve(providers));

    expect(errors).not.toHaveBeenCalled();
  });
});

describe('greeting', () => {
  test('uses the display name, or a friendly fallback', async () => {
    expect((await setup({ displayName: 'Nour' })).vm().state.greeting).toBe('Hello, Nour');
    // Sequential on purpose: un-awaited renders would leak into the next test.
    for (const bad of [undefined, null, '', '   ', 42]) {
      expect((await setup({ displayName: bad })).vm().state.greeting).toBe('Hello, there');
    }
    expect((await setup({})).vm().state.greeting).toBe('Hello, there');
  });
});

describe('navigation actions (callback signatures preserved)', () => {
  function handlers() {
    return {
      onSearchPress: jest.fn(), onCuisinePress: jest.fn(), onBrowsePress: jest.fn(), onProviderPress: jest.fn(),
      onGroupOrderPress: jest.fn(), onCartPress: jest.fn(), onNotificationsPress: jest.fn(), onProfilePress: jest.fn(),
    };
  }

  test('every action forwards to the matching app callback with the same arguments', async () => {
    const nav = handlers();
    const { vm } = await setup({ navigation: nav });
    const { actions } = vm();

    actions.openSearch();
    expect(actions.openCuisine('Egyptian')).toBe(true);
    actions.openBrowse();
    expect(actions.openRestaurant('p2')).toBe(true);
    actions.openGroupOrder();
    actions.openCart();
    actions.openNotifications();
    actions.openProfile();

    expect(nav.onSearchPress).toHaveBeenCalledTimes(1);
    expect(nav.onSearchPress).toHaveBeenCalledWith(); // no arguments, as before
    expect(nav.onCuisinePress).toHaveBeenCalledWith('Egyptian');
    expect(nav.onBrowsePress).toHaveBeenCalledWith();
    expect(nav.onProviderPress).toHaveBeenCalledWith('p2');
    expect(nav.onGroupOrderPress).toHaveBeenCalledTimes(1);
    expect(nav.onCartPress).toHaveBeenCalledTimes(1);
    expect(nav.onNotificationsPress).toHaveBeenCalledTimes(1);
    expect(nav.onProfilePress).toHaveBeenCalledTimes(1);
  });

  test('invalid cuisine names and restaurant ids are not passed on', async () => {
    const nav = handlers();
    const { vm } = await setup({ navigation: nav });

    [undefined, null, '', '   ', 5].forEach((bad) => expect(vm().actions.openCuisine(bad)).toBe(false));
    [undefined, null, '', '   ', 5].forEach((bad) => expect(vm().actions.openRestaurant(bad)).toBe(false));
    expect(nav.onCuisinePress).not.toHaveBeenCalled();
    expect(nav.onProviderPress).not.toHaveBeenCalled();
  });

  test('missing callbacks do not crash', async () => {
    const { vm } = await setup();
    expect(() => {
      vm().actions.openSearch();
      vm().actions.openCuisine('Grill');
      vm().actions.openBrowse();
      vm().actions.openRestaurant('p1');
      vm().actions.openGroupOrder();
      vm().actions.openCart();
      vm().actions.openNotifications();
      vm().actions.openProfile();
    }).not.toThrow();
  });
});
