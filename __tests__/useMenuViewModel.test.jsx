// MVVM Stage 2: the Menu ViewModel tested WITHOUT rendering any screen or component.
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { menuItems, providers } from '../src/data/mockData';
import { createMockDataSource } from '../src/data/mockDataSource';
import { resetDataSource, setDataSource } from '../src/repositories/restaurantRepository';
import { ERROR_CODES, sourceError } from '../src/utils/errors';
import useMenuViewModel, { ITEM_NOT_ORDERABLE_MESSAGE } from '../src/viewmodels/useMenuViewModel';

const fastSource = () => setDataSource(createMockDataSource({ latencyMs: 0 }));

function source(overrides = {}) {
  const s = {
    fetchProviders: async () => providers,
    fetchProviderById: jest.fn(async (id) => providers.find((p) => p.providerId === id) ?? null),
    fetchMenuItems: jest.fn(async (id) => menuItems.filter((i) => i.providerId === id)),
    ...overrides,
  };
  setDataSource(s);
  return s;
}

// NOTE: setup() means p1, but setup(undefined) must really pass undefined (no default parameter).
async function setup(...args) {
  const providerId = args.length ? args[0] : 'p1';
  const navigation = args[1] ?? {};
  const view = await renderHook((props) => useMenuViewModel(props), {
    initialProps: { providerId, navigation },
  });
  await waitFor(() => expect(view.result.current.state.status).not.toBe('loading'));
  return view;
}

const itemById = (vm, id) =>
  vm.state.sections.flatMap((section) => section.data).find((item) => item.menuItemId === id);

beforeEach(fastSource);
afterEach(() => resetDataSource());

describe('loading a menu', () => {
  test('starts in loading, then exposes the restaurant, title and category sections', async () => {
    const view = await renderHook(() => useMenuViewModel({ providerId: 'p1' }));
    expect(view.result.current.state.status).toBe('loading');
    expect(view.result.current.state.title).toBe('Menu');
    expect(view.result.current.state.restaurantAvailable).toBe(false); // never orderable while loading

    await waitFor(() => expect(view.result.current.state.status).toBe('ready'));
    const { state } = view.result.current;
    expect(state.restaurant.name).toBe('Cairo Koshary House');
    expect(state.title).toBe('Cairo Koshary House menu');
    expect(state.sections.map((s) => s.title)).toEqual(['Mains', 'Desserts', 'Drinks']);
    expect(itemById(view.result.current, 'm101')).toMatchObject({ name: 'Classic Koshary', price: 4500 });
    expect(state.restaurantAvailable).toBe(true);
    expect(state.isEmpty).toBe(false);
    expect(state.error).toBeNull();
  });
});

describe('invalid and unknown restaurants are never orderable', () => {
  test.each([[undefined], [null], [''], ['   '], [42]])('invalid id %p', async (bad) => {
    const { result } = await setup(bad);

    expect(result.current.state.status).toBe('error');
    expect(result.current.state.error.code).toBe(ERROR_CODES.INVALID_ID);
    expect(result.current.state.restaurantAvailable).toBe(false);
    expect(result.current.state.sections).toEqual([]);
    expect(result.current.state.showUnavailableBanner).toBe(false);
    expect(result.current.actions.selectItem({ menuItemId: 'm101' })).toBe(false);
    expect(result.current.actions.addToCart({ menuItemId: 'm101' })).toEqual({
      ok: false,
      message: ITEM_NOT_ORDERABLE_MESSAGE,
    });
  });

  test('a restaurant that does not exist', async () => {
    const onAddToCart = jest.fn();
    const { result } = await setup('p999', { onAddToCart });

    expect(result.current.state.status).toBe('error');
    expect(result.current.state.error.code).toBe(ERROR_CODES.RESTAURANT_NOT_FOUND);
    expect(result.current.state.restaurantAvailable).toBe(false);
    expect(result.current.actions.addToCart(menuItems[0]).ok).toBe(false);
    expect(onAddToCart).not.toHaveBeenCalled();
  });
});

describe('empty menus and invalid items', () => {
  test('a restaurant with no items is a success with isEmpty', async () => {
    source({ fetchMenuItems: jest.fn(async () => []) });
    const { result } = await setup('p1');

    expect(result.current.state.status).toBe('ready');
    expect(result.current.state.isEmpty).toBe(true);
    expect(result.current.state.sections).toEqual([]);
    expect(result.current.state.restaurantAvailable).toBe(true);
  });

  test('invalid, negative, NaN, non-numeric and foreign items never reach the state', async () => {
    const good = { menuItemId: 'g', providerId: 'p1', category: 'Mains', name: 'Good', description: 'ok', price: 1234, isAvailable: true };
    source({
      fetchMenuItems: jest.fn(async () => [
        good,
        { ...good, menuItemId: 'a', name: 'Negative', price: -1 },
        { ...good, menuItemId: 'b', name: 'NaN', price: NaN },
        { ...good, menuItemId: 'c', name: 'String', price: '12' },
        { ...good, menuItemId: '', name: 'No id' },
        { ...good, menuItemId: 'd', name: 'Foreign', providerId: 'p2' },
      ]),
    });
    const { result } = await setup('p1');

    const names = result.current.state.sections.flatMap((s) => s.data.map((i) => i.name));
    expect(names).toEqual(['Good']);
  });
});

describe('restaurant availability', () => {
  test('an available restaurant has no banner; an unavailable one is read-only with a banner', async () => {
    const open = await setup('p1');
    expect(open.result.current.state.showUnavailableBanner).toBe(false);

    const closed = await setup('p4'); // Sushi Garden
    expect(closed.result.current.state.status).toBe('ready');
    expect(closed.result.current.state.restaurantAvailable).toBe(false);
    expect(closed.result.current.state.showUnavailableBanner).toBe(true);
    expect(closed.result.current.state.sections.length).toBeGreaterThan(0); // menu is still readable
  });
});

describe('selecting food items and the details modal', () => {
  test('selecting an available item opens it; closing clears it', async () => {
    const { result } = await setup('p1');
    const koshary = itemById(result.current, 'm101');

    let opened;
    await act(async () => {
      opened = result.current.actions.selectItem(koshary);
    });
    expect(opened).toBe(true);
    expect(result.current.state.selectedItem).toMatchObject({ menuItemId: 'm101' });
    expect(result.current.state.selectedItemOrderable).toBe(true);

    await act(async () => result.current.actions.closeItem());
    expect(result.current.state.selectedItem).toBeNull();
    expect(result.current.state.selectedItemOrderable).toBe(false);
  });

  test('an unavailable item and an item that is not in this menu cannot be opened', async () => {
    const { result } = await setup('p1');

    let unavailable;
    let foreign;
    await act(async () => {
      unavailable = result.current.actions.selectItem(itemById(result.current, 'm104')); // Molokhia
      foreign = result.current.actions.selectItem(menuItems.find((i) => i.menuItemId === 'm201'));
    });
    expect(unavailable).toBe(false);
    expect(foreign).toBe(false);
    expect(result.current.state.selectedItem).toBeNull();
  });

  test('in an unavailable restaurant an item can be viewed but is not orderable', async () => {
    const { result } = await setup('p4');

    await act(async () => {
      result.current.actions.selectItem(itemById(result.current, 'm402')); // California Roll
    });
    expect(result.current.state.selectedItem).toMatchObject({ menuItemId: 'm402' });
    expect(result.current.state.selectedItemOrderable).toBe(false);
  });
});

describe('Add to Cart rules', () => {
  test('an orderable item goes to the cart callback once, unchanged, and the modal closes', async () => {
    const onAddToCart = jest.fn();
    const { result } = await setup('p1', { onAddToCart });
    await act(async () => {
      result.current.actions.selectItem(itemById(result.current, 'm101'));
    });

    let outcome;
    await act(async () => {
      outcome = result.current.actions.addToCart(result.current.state.selectedItem);
    });
    expect(outcome).toEqual({ ok: true });
    expect(onAddToCart).toHaveBeenCalledTimes(1);
    expect(onAddToCart.mock.calls[0][0]).toMatchObject({ menuItemId: 'm101', providerId: 'p1', price: 4500 });
    expect(result.current.state.selectedItem).toBeNull();
  });

  test('can add the selected item when called without arguments', async () => {
    const onAddToCart = jest.fn();
    const { result } = await setup('p2', { onAddToCart });
    await act(async () => {
      result.current.actions.selectItem(itemById(result.current, 'm201'));
    });
    await act(async () => {
      result.current.actions.addToCart();
    });
    expect(onAddToCart.mock.calls[0][0]).toMatchObject({ menuItemId: 'm201' });
  });

  test('unavailable items, unavailable restaurants and unknown items are refused and never reach the cart', async () => {
    const onAddToCart = jest.fn();
    const open = await setup('p1', { onAddToCart });
    expect(open.result.current.actions.addToCart(itemById(open.result.current, 'm104'))).toEqual({
      ok: false,
      message: ITEM_NOT_ORDERABLE_MESSAGE,
    });
    expect(open.result.current.actions.addToCart({ menuItemId: 'does-not-exist' }).ok).toBe(false);
    expect(open.result.current.actions.addToCart().ok).toBe(false); // nothing selected

    const closed = await setup('p4', { onAddToCart });
    expect(closed.result.current.actions.addToCart(itemById(closed.result.current, 'm402')).ok).toBe(false);

    expect(onAddToCart).not.toHaveBeenCalled();
  });

  test('works without a cart callback and cannot add before the menu has loaded', async () => {
    const { result } = await setup('p1');
    await act(async () => {
      result.current.actions.selectItem(itemById(result.current, 'm101'));
    });
    let outcome;
    await act(async () => {
      outcome = result.current.actions.addToCart();
    });
    expect(outcome).toEqual({ ok: true });

    const early = await renderHook(() => useMenuViewModel({ providerId: 'p1', navigation: { onAddToCart: jest.fn() } }));
    expect(early.result.current.actions.addToCart(menuItems[0]).ok).toBe(false);

    // Let the in-flight load finish before the test ends. Otherwise it would call the data
    // source that the NEXT test has installed and corrupt that test's call counts.
    await waitFor(() => expect(early.result.current.state.status).toBe('ready'));
  });
});

describe('Retry', () => {
  test('a failed load shows a friendly error; retry fetches again and recovers', async () => {
    let failing = true;
    const s = source({
      fetchMenuItems: jest.fn(async (id) => {
        if (failing) throw sourceError(ERROR_CODES.NETWORK);
        return menuItems.filter((i) => i.providerId === id);
      }),
    });
    const { result } = await setup('p1');

    expect(result.current.state.status).toBe('error');
    expect(result.current.state.error.code).toBe(ERROR_CODES.NETWORK);
    expect(result.current.state.error.message).toMatch(/No internet connection/);
    expect(s.fetchMenuItems).toHaveBeenCalledTimes(1);

    failing = false;
    await act(async () => result.current.actions.retry());
    await waitFor(() => expect(result.current.state.status).toBe('ready'));

    expect(s.fetchMenuItems).toHaveBeenCalledTimes(2);
    expect(result.current.state.error).toBeNull();
    expect(result.current.state.sections.length).toBeGreaterThan(0);
  });

  test('retry clears a selected item', async () => {
    const { result } = await setup('p1');
    await act(async () => {
      result.current.actions.selectItem(itemById(result.current, 'm101'));
    });
    expect(result.current.state.selectedItem).not.toBeNull();

    await act(async () => result.current.actions.retry());
    expect(result.current.state.selectedItem).toBeNull();
  });
});

describe('stale results when the restaurant id changes', () => {
  test('an error for the old id is never shown for the new id, not even for one render', async () => {
    const renders = [];
    const view = await renderHook(
      (props) => {
        const vm = useMenuViewModel(props);
        renders.push({ providerId: props.providerId, status: vm.state.status, errorCode: vm.state.error?.code ?? null, restaurantId: vm.state.restaurant?.providerId ?? null });
        return vm;
      },
      { initialProps: { providerId: 'p999', navigation: {} } }
    );
    await waitFor(() => expect(view.result.current.state.status).toBe('error'));
    expect(view.result.current.state.error.code).toBe(ERROR_CODES.RESTAURANT_NOT_FOUND);
    const before = renders.length;

    await view.rerender({ providerId: 'p1', navigation: {} });
    await waitFor(() => expect(view.result.current.state.status).toBe('ready'));

    renders.slice(before).filter((r) => r.providerId === 'p1').forEach((r) => {
      expect(r.errorCode).toBeNull();
      expect(r.restaurantId === null || r.restaurantId === 'p1').toBe(true);
    });
  });
});

describe('navigation callbacks and robustness', () => {
  test('goBack and viewCart forward to the app callbacks', async () => {
    const onBack = jest.fn();
    const onViewCart = jest.fn();
    const { result } = await setup('p1', { onBack, onViewCart });

    result.current.actions.goBack();
    result.current.actions.viewCart();
    result.current.actions.viewCart();
    expect(onBack).toHaveBeenCalledTimes(1);
    expect(onViewCart).toHaveBeenCalledTimes(2);
  });

  test('missing navigation callbacks do not crash', async () => {
    const { result } = await setup('p1');
    expect(() => {
      result.current.actions.goBack();
      result.current.actions.viewCart();
    }).not.toThrow();
  });

  test('menu data of another restaurant is never exposed when the id changes', async () => {
    const view = await setup('p1');
    expect(view.result.current.state.restaurant.providerId).toBe('p1');

    await view.rerender({ providerId: 'p2', navigation: {} });
    expect(view.result.current.state.restaurant?.providerId).not.toBe('p1');
    expect(view.result.current.state.status).toBe('loading');

    await waitFor(() => expect(view.result.current.state.restaurant?.providerId).toBe('p2'));
    expect(view.result.current.state.title).toBe('Nile Grill menu');
  });
});
