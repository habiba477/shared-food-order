// MVVM Stage 3: the Restaurant Details ViewModel tested WITHOUT rendering any screen.
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { menuItems, providers } from '../src/data/mockData';
import { createMockDataSource } from '../src/data/mockDataSource';
import { resetDataSource, setDataSource } from '../src/repositories/restaurantRepository';
import { ERROR_CODES, sourceError } from '../src/utils/errors';
import useRestaurantDetailsViewModel, { READ_ONLY_NOTICE } from '../src/viewmodels/useRestaurantDetailsViewModel';

const byId = (id) => providers.find((p) => p.providerId === id) ?? null;
const itemsOf = (id) => menuItems.filter((i) => i.providerId === id);

function source(overrides = {}) {
  const s = {
    fetchProviders: async () => providers,
    fetchProviderById: jest.fn(async (id) => byId(id)),
    fetchMenuItems: jest.fn(async (id) => itemsOf(id)),
    ...overrides,
  };
  setDataSource(s);
  return s;
}

// Renders the hook and records EVERY render, so tests can prove that no intermediate render ever
// exposed another restaurant's data or error. NOTE: no default parameter, so setup(undefined) really
// passes undefined.
async function setup(...args) {
  const providerId = args.length ? args[0] : 'p1';
  const navigation = args[1] ?? {};
  const renders = [];
  const view = await renderHook(
    (props) => {
      const vm = useRestaurantDetailsViewModel(props);
      renders.push({
        providerId: props.providerId,
        status: vm.state.status,
        restaurantId: vm.state.restaurant?.providerId ?? null,
        errorCode: vm.state.error?.code ?? null,
      });
      return vm;
    },
    { initialProps: { providerId, navigation } }
  );
  const settle = () => waitFor(() => expect(view.result.current.state.status).not.toBe('loading'));
  await settle();
  return { ...view, renders, settle };
}

beforeEach(() => setDataSource(createMockDataSource({ latencyMs: 0 })));
afterEach(() => resetDataSource());

describe('loading and success', () => {
  test('starts loading with nothing to show, then exposes restaurant, info rows and summary', async () => {
    const onViewMenu = jest.fn();
    const view = await renderHook(() => useRestaurantDetailsViewModel({ providerId: 'p2', navigation: { onViewMenu } }));
    const first = view.result.current;
    expect(first.state.status).toBe('loading');
    expect(first.state.restaurant).toBeNull();
    expect(first.state.infoRows).toEqual([]);
    expect(first.state.isReadOnly).toBe(true); // safe default while loading
    expect(first.actions.viewMenu()).toBe(false); // cannot open a menu before the restaurant loaded
    expect(onViewMenu).not.toHaveBeenCalled();

    await waitFor(() => expect(view.result.current.state.status).toBe('ready'));
    const { state } = view.result.current;
    expect(state.restaurant).toMatchObject({ providerId: 'p2', name: 'Nile Grill', cuisine: 'Grill' });
    expect(state.infoRows).toEqual([
      { label: 'Address', value: 'Services Area, B10, Madinaty' },
      { label: 'Opening hours', value: '12:00 PM – 12:00 AM' },
      { label: 'Delivery time', value: '35–45 min' },
      { label: 'Menu', value: '6 of 7 items available' },
    ]);
    expect(state.isReadOnly).toBe(false);
    expect(state.readOnlyNotice).toBeNull();
    expect(state.viewMenuLabel).toBe('View menu');
    expect(state.error).toBeNull();
  });
});

describe('menu summary', () => {
  test('counts available items out of all valid items', async () => {
    expect((await setup('p2')).result.current.state.menuSummary).toMatchObject({ total: 7, available: 6, text: '6 of 7 items available' });
    expect((await setup('p1')).result.current.state.menuSummary).toMatchObject({ total: 6, available: 5 });
    expect((await setup('p3')).result.current.state.menuSummary).toMatchObject({ total: 6, available: 5 });
  });

  test('an empty menu is a success with "0 of 0 items available"', async () => {
    source({ fetchMenuItems: jest.fn(async () => []) });
    const { result } = await setup('p1');

    expect(result.current.state.status).toBe('ready');
    expect(result.current.state.menuSummary).toMatchObject({ total: 0, available: 0, text: '0 of 0 items available' });
    expect(result.current.state.infoRows[3].value).toBe('0 of 0 items available');
  });

  test('invalid, negative-priced and foreign items are not counted', async () => {
    const good = { menuItemId: 'g', providerId: 'p1', category: 'Mains', name: 'Good', description: '', price: 100, isAvailable: true };
    source({
      fetchMenuItems: jest.fn(async () => [
        good,
        { ...good, menuItemId: 'a', price: -5 },
        { ...good, menuItemId: 'b', price: NaN },
        { ...good, menuItemId: 'c', providerId: 'p2' },
        { ...good, menuItemId: 'd', isAvailable: false },
      ]),
    });
    const { result } = await setup('p1');

    expect(result.current.state.menuSummary).toMatchObject({ total: 2, available: 1 });
  });
});

describe('unavailable restaurants are read-only', () => {
  test('shows the notice, read-only label and read-only menu row, but is still viewable', async () => {
    const onViewMenu = jest.fn();
    const { result } = await setup('p4', { onViewMenu }); // Sushi Garden

    expect(result.current.state.status).toBe('ready');
    expect(result.current.state.isReadOnly).toBe(true);
    expect(result.current.state.readOnlyNotice).toBe(READ_ONLY_NOTICE);
    expect(result.current.state.viewMenuLabel).toBe('View menu (read-only)');
    expect(result.current.state.infoRows[3]).toEqual({ label: 'Menu', value: 'Unavailable right now (read-only)' });

    expect(result.current.actions.viewMenu()).toBe(true);
    expect(onViewMenu).toHaveBeenCalledWith('p4');
  });
});

describe('invalid and unknown restaurants', () => {
  test.each([[undefined], [null], [''], ['   '], [42]])('invalid id %p', async (bad) => {
    const onViewMenu = jest.fn();
    const { result } = await setup(bad, { onViewMenu });

    expect(result.current.state.status).toBe('error');
    expect(result.current.state.error.code).toBe(ERROR_CODES.INVALID_ID);
    expect(result.current.state.restaurant).toBeNull();
    expect(result.current.state.infoRows).toEqual([]);
    expect(result.current.state.isReadOnly).toBe(true);
    expect(result.current.actions.viewMenu()).toBe(false);
    expect(onViewMenu).not.toHaveBeenCalled();
  });

  test('a restaurant that does not exist', async () => {
    const { result } = await setup('p999');

    expect(result.current.state.status).toBe('error');
    expect(result.current.state.error.code).toBe(ERROR_CODES.RESTAURANT_NOT_FOUND);
    expect(result.current.state.restaurant).toBeNull();
  });

  test('a corrupt restaurant record is reported as bad data, not shown', async () => {
    source({ fetchProviderById: jest.fn(async () => ({ providerId: 'p1' })) }); // no name
    const { result } = await setup('p1');

    expect(result.current.state.status).toBe('error');
    expect(result.current.state.error.code).toBe(ERROR_CODES.INVALID_DATA);
    expect(result.current.state.restaurant).toBeNull();
  });
});

describe('a misbehaving data source', () => {
  test('answering with a different restaurant gives an error, never the wrong restaurant or an endless spinner', async () => {
    source({ fetchProviderById: jest.fn(async () => byId('p2')) });
    const { result, renders } = await setup('p1');

    expect(result.current.state.status).toBe('error');
    expect(result.current.state.error.code).toBe(ERROR_CODES.INVALID_DATA);
    expect(result.current.state.restaurant).toBeNull();
    renders.forEach((render) => expect(render.restaurantId).toBeNull());
  });
});

describe('errors and Retry', () => {
  test('a failure shows a friendly message, and retry fetches again and recovers', async () => {
    let failing = true;
    const s = source({
      fetchProviderById: jest.fn(async (id) => {
        if (failing) throw sourceError(ERROR_CODES.SERVER);
        return byId(id);
      }),
    });
    const { result } = await setup('p1');

    expect(result.current.state.status).toBe('error');
    expect(result.current.state.error.code).toBe(ERROR_CODES.SERVER);
    expect(result.current.state.error.message).toMatch(/server is unavailable/i);
    expect(s.fetchProviderById).toHaveBeenCalledTimes(1);

    failing = false;
    await act(async () => result.current.actions.retry());
    await waitFor(() => expect(result.current.state.status).toBe('ready'));

    expect(s.fetchProviderById).toHaveBeenCalledTimes(2);
    expect(result.current.state.error).toBeNull();
    expect(result.current.state.restaurant.name).toBe('Cairo Koshary House');
  });

  test('unexpected errors never expose raw text', async () => {
    source({ fetchMenuItems: jest.fn(async () => { throw new Error('secret stack trace'); }) });
    const { result } = await setup('p1');

    expect(result.current.state.status).toBe('error');
    expect(JSON.stringify(result.current.state.error)).not.toMatch(/secret/);
  });
});

describe('stale data protection when the restaurant id changes', () => {
  test('the previous restaurant is never exposed, not even for one render', async () => {
    const view = await setup('p2');
    expect(view.result.current.state.restaurant.providerId).toBe('p2');
    const before = view.renders.length;

    await view.rerender({ providerId: 'p1', navigation: {} });
    await waitFor(() => expect(view.result.current.state.restaurant?.providerId).toBe('p1'));

    const afterChange = view.renders.slice(before);
    expect(afterChange.length).toBeGreaterThan(0);
    afterChange.forEach((render) => {
      expect(render.providerId).toBe('p1');
      expect(render.restaurantId === null || render.restaurantId === 'p1').toBe(true);
    });
    expect(afterChange[0]).toMatchObject({ status: 'loading', restaurantId: null });
  });

  test('a previous restaurant is not shown when the new one fails to load', async () => {
    const s = source({
      fetchProviderById: jest.fn(async (id) => {
        if (id === 'p3') throw sourceError(ERROR_CODES.NETWORK);
        return byId(id);
      }),
    });
    const view = await setup('p1');
    await view.rerender({ providerId: 'p3', navigation: {} });
    await waitFor(() => expect(view.result.current.state.status).toBe('error'));

    expect(s.fetchProviderById).toHaveBeenCalledWith('p3');
    expect(view.result.current.state.restaurant).toBeNull();
    view.renders.filter((r) => r.providerId === 'p3').forEach((r) => expect(r.restaurantId).toBeNull());
  });

  test('slow answers for an old id never overwrite the newest id (out-of-order responses)', async () => {
    const gates = {};
    const pending = (id) => new Promise((resolve) => { gates[id] = () => resolve(byId(id)); });
    source({ fetchProviderById: jest.fn((id) => pending(id)) });

    const renders = [];
    const view = await renderHook(
      (props) => {
        const vm = useRestaurantDetailsViewModel(props);
        renders.push({ providerId: props.providerId, restaurantId: vm.state.restaurant?.providerId ?? null });
        return vm;
      },
      { initialProps: { providerId: 'p1', navigation: {} } }
    );
    await view.rerender({ providerId: 'p2', navigation: {} });
    await waitFor(() => expect(gates.p2).toBeDefined());

    await act(async () => gates.p2()); // newest answers first
    await waitFor(() => expect(view.result.current.state.restaurant?.providerId).toBe('p2'));
    await act(async () => gates.p1()); // the old, slow one answers last
    expect(view.result.current.state.restaurant.providerId).toBe('p2');
    renders.forEach((r) => expect(r.restaurantId === null || r.restaurantId === r.providerId).toBe(true));
  });

  test('an error for the old id is not shown for the new id (not even for one render)', async () => {
    const view = await setup('p999'); // not found
    expect(view.result.current.state.error.code).toBe(ERROR_CODES.RESTAURANT_NOT_FOUND);
    const before = view.renders.length;

    await view.rerender({ providerId: 'p1', navigation: {} });
    await waitFor(() => expect(view.result.current.state.status).toBe('ready'));

    view.renders.slice(before).filter((r) => r.providerId === 'p1').forEach((r) => {
      expect(r.errorCode).toBeNull();
    });
  });
});

describe('navigation callbacks', () => {
  test('viewMenu opens the menu of the loaded restaurant, goBack goes back', async () => {
    const onViewMenu = jest.fn();
    const onBack = jest.fn();
    const { result } = await setup('p2', { onViewMenu, onBack });

    expect(result.current.actions.viewMenu()).toBe(true);
    expect(onViewMenu).toHaveBeenCalledTimes(1);
    expect(onViewMenu).toHaveBeenCalledWith('p2');

    result.current.actions.goBack();
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  test('missing callbacks do not crash', async () => {
    const { result } = await setup('p2');
    expect(() => {
      result.current.actions.viewMenu();
      result.current.actions.goBack();
    }).not.toThrow();
  });
});
