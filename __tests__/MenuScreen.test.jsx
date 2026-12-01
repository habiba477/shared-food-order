// Step 3 verification of UC2 (MenuScreen and RestaurantDetailsScreen).
// (Not one of the three official Phase 2 tests; those come in Step 6.)
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { menuItems, providers } from '../src/data/mockData';
import { resetDataSource, setDataSource } from '../src/repositories/restaurantRepository';
import MenuScreen from '../src/screens/MenuScreen';
import RestaurantDetailsScreen from '../src/screens/RestaurantDetailsScreen';
import { ERROR_CODES, sourceError } from '../src/utils/errors';

// In-memory data source built from the same mock data the app uses.
function mockSource(overrides = {}) {
  const source = {
    fetchProviders: jest.fn(async () => providers),
    fetchProviderById: jest.fn(
      async (id) => providers.find((provider) => provider.providerId === id) ?? null
    ),
    fetchMenuItems: jest.fn(async (id) => menuItems.filter((item) => item.providerId === id)),
    ...overrides,
  };
  setDataSource(source);
  return source;
}

async function flush() {
  await act(async () => {});
}

async function renderMenu(props = {}) {
  const handlers = { onBack: jest.fn(), onAddToCart: jest.fn(), onViewCart: jest.fn() };
  await render(<MenuScreen providerId="p1" {...handlers} {...props} />);
  await flush();
  return handlers;
}

afterEach(() => resetDataSource());

describe('MenuScreen – loading and content', () => {
  test('shows loading, then the restaurant name, categories, items, descriptions and prices', async () => {
    let release;
    mockSource({
      fetchProviderById: jest.fn(
        (id) =>
          new Promise((resolve) => {
            release = () => resolve(providers.find((p) => p.providerId === id));
          })
      ),
    });

    await renderMenu();
    expect(screen.getByText('Loading menu…')).toBeTruthy();

    await act(async () => release());
    expect(screen.queryByText('Loading menu…')).toBeNull();
    expect(screen.getByText('Cairo Koshary House menu')).toBeTruthy();
    ['Mains', 'Desserts', 'Drinks'].forEach((title) => expect(screen.getByText(title)).toBeTruthy());
    expect(screen.getByText('Classic Koshary')).toBeTruthy();
    expect(screen.getByText(/Rice, macaroni and lentils/)).toBeTruthy();
    // 4500 piasters -> EGP 45.00 (conversion unchanged)
    expect(screen.getByText('EGP 45.00')).toBeTruthy();
    expect(screen.getByText('EGP 25.00')).toBeTruthy(); // Rice Pudding, 2500
  });

  test('shows only the selected restaurant’s menu, with correct prices', async () => {
    mockSource();
    await renderMenu({ providerId: 'p2' });

    expect(screen.getByText('Nile Grill menu')).toBeTruthy();
    expect(screen.getByText('Mixed Grill Plate')).toBeTruthy();
    expect(screen.getByText('EGP 155.00')).toBeTruthy(); // 15500
    expect(screen.queryByText('Classic Koshary')).toBeNull();
  });
});

describe('MenuScreen – invalid or unknown restaurants are never orderable', () => {
  test.each([[undefined], [null], [''], ['   ']])('invalid id %p shows an invalid-restaurant state', async (bad) => {
    mockSource();
    const handlers = await renderMenu({ providerId: bad });

    expect(screen.getByText('Invalid restaurant')).toBeTruthy();
    expect(screen.queryByText('No menu yet')).toBeNull();
    expect(screen.queryByText('Add to cart')).toBeNull();
    expect(screen.queryByText('Try again')).toBeNull();
    expect(handlers.onAddToCart).not.toHaveBeenCalled();
  });

  test('a non-existent restaurant shows "Restaurant not found" (no empty menu, no Retry)', async () => {
    mockSource();
    const handlers = await renderMenu({ providerId: 'p999' });

    expect(screen.getByText('Restaurant not found')).toBeTruthy();
    expect(screen.queryByText('No menu yet')).toBeNull();
    expect(screen.queryByText('Try again')).toBeNull();
    expect(screen.queryByText('Add to cart')).toBeNull();
    expect(handlers.onAddToCart).not.toHaveBeenCalled();
  });
});

describe('MenuScreen – empty menu and item validation', () => {
  test('a restaurant with no items shows the empty-menu state', async () => {
    mockSource({ fetchMenuItems: jest.fn(async () => []) });
    await renderMenu();

    expect(screen.getByText('Cairo Koshary House menu')).toBeTruthy();
    expect(screen.getByText('No menu yet')).toBeTruthy();
  });

  test('items with negative, NaN, non-numeric, missing prices or foreign/invalid ids are not displayed', async () => {
    const good = { menuItemId: 'g1', providerId: 'p1', category: 'Mains', name: 'Good Dish', description: 'ok', price: 1234, isAvailable: true };
    mockSource({
      fetchMenuItems: jest.fn(async () => [
        good,
        { ...good, menuItemId: 'n1', name: 'Negative Dish', price: -100 },
        { ...good, menuItemId: 'n2', name: 'NaN Dish', price: NaN },
        { ...good, menuItemId: 'n3', name: 'String Dish', price: '10' },
        { ...good, menuItemId: 'n4', name: 'Missing Price Dish', price: undefined },
        { ...good, menuItemId: 'n5', name: 'Infinity Dish', price: Infinity },
        { ...good, menuItemId: '', name: 'No Id Dish' },
        { ...good, menuItemId: 'n6', name: '   ' },
        { ...good, menuItemId: 'n7', name: 'Other Restaurant Dish', providerId: 'p2' },
      ]),
    });
    await renderMenu();

    expect(screen.getByText('Good Dish')).toBeTruthy();
    expect(screen.getByText('EGP 12.34')).toBeTruthy();
    ['Negative Dish', 'NaN Dish', 'String Dish', 'Missing Price Dish', 'Infinity Dish', 'No Id Dish', 'Other Restaurant Dish'].forEach(
      (name) => expect(screen.queryByText(name)).toBeNull()
    );
  });

  test('unavailable items are marked and cannot be opened or ordered', async () => {
    mockSource();
    const handlers = await renderMenu(); // p1 is available; Molokhia is not

    expect(screen.getByText('Unavailable')).toBeTruthy();
    await fireEvent.press(screen.getByText('Molokhia with Chicken'));
    expect(screen.queryByText('Add to cart')).toBeNull();
    expect(handlers.onAddToCart).not.toHaveBeenCalled();
  });

  test('an available item opens details and Add to cart is passed to the cart handler', async () => {
    mockSource();
    const handlers = await renderMenu();

    await fireEvent.press(screen.getByText('Classic Koshary'));
    await fireEvent.press(screen.getByText('Add to cart'));
    expect(handlers.onAddToCart).toHaveBeenCalledTimes(1);
    expect(handlers.onAddToCart.mock.calls[0][0]).toMatchObject({ menuItemId: 'm101', price: 4500 });
  });

  test('an unavailable restaurant shows a read-only banner and cannot add to cart', async () => {
    mockSource();
    const handlers = await renderMenu({ providerId: 'p4' }); // Sushi Garden

    expect(screen.getByText(/unavailable right now\. This menu is read-only/)).toBeTruthy();
    await fireEvent.press(screen.getByText('California Roll'));
    expect(screen.queryByText('Add to cart')).toBeNull();
    expect(handlers.onAddToCart).not.toHaveBeenCalled();
  });
});

describe('MenuScreen – errors and Retry', () => {
  test('a server failure shows a friendly error without technical text', async () => {
    mockSource({
      fetchMenuItems: jest.fn(async () => {
        throw new Error('ECONNRESET internal stack');
      }),
    });
    await renderMenu();

    expect(screen.getByText('Could not load the menu')).toBeTruthy();
    expect(screen.getByText('Something went wrong. Please try again.')).toBeTruthy();
    expect(screen.queryByText(/ECONNRESET/)).toBeNull();
    expect(screen.queryByText('Add to cart')).toBeNull();
  });

  test('Retry fetches the data again and recovers', async () => {
    let failing = true;
    const source = mockSource({
      fetchMenuItems: jest.fn(async (id) => {
        if (failing) throw sourceError(ERROR_CODES.NETWORK);
        return menuItems.filter((item) => item.providerId === id);
      }),
    });
    await renderMenu();
    expect(screen.getByText(/No internet connection/)).toBeTruthy();
    expect(source.fetchMenuItems).toHaveBeenCalledTimes(1);

    failing = false;
    await fireEvent.press(screen.getByText('Try again'));
    await flush();

    expect(source.fetchMenuItems).toHaveBeenCalledTimes(2);
    expect(screen.queryByText('Could not load the menu')).toBeNull();
    expect(screen.getByText('Classic Koshary')).toBeTruthy();
  });
});

describe('RestaurantDetailsScreen', () => {
  test('shows restaurant info, a correct menu summary, and navigates to the menu', async () => {
    mockSource();
    const onViewMenu = jest.fn();
    await render(<RestaurantDetailsScreen providerId="p2" onBack={jest.fn()} onViewMenu={onViewMenu} />);
    await flush();

    expect(screen.getByText('Nile Grill')).toBeTruthy();
    expect(screen.getByText('Services Area, B10, Madinaty')).toBeTruthy();
    expect(screen.getByText('35–45 min')).toBeTruthy();
    expect(screen.getByText('6 of 7 items available')).toBeTruthy(); // Lamb Chops unavailable

    await fireEvent.press(screen.getByText('View menu'));
    expect(onViewMenu).toHaveBeenCalledWith('p2');
  });

  test('unavailable restaurants are read-only', async () => {
    mockSource();
    await render(<RestaurantDetailsScreen providerId="p4" onBack={jest.fn()} onViewMenu={jest.fn()} />);
    await flush();

    expect(screen.getByText('View menu (read-only)')).toBeTruthy();
    expect(screen.getByText('Unavailable right now (read-only)')).toBeTruthy();
  });

  test.each([[undefined], [null], [''], ['p999']])('invalid/unknown id %p is handled without a menu button', async (bad) => {
    mockSource();
    await render(<RestaurantDetailsScreen providerId={bad} onBack={jest.fn()} onViewMenu={jest.fn()} />);
    await flush();

    expect(
      screen.queryByText('Invalid restaurant') ?? screen.queryByText('Restaurant not found')
    ).toBeTruthy();
    expect(screen.queryByText('View menu')).toBeNull();
  });

  test('shows loading, then an error with Retry that recovers', async () => {
    let failing = true;
    let rejectFirst;
    const source = mockSource({
      fetchProviderById: jest.fn((id) => {
        if (failing) {
          return new Promise((_, reject) => {
            rejectFirst = () => reject(sourceError(ERROR_CODES.SERVER));
          });
        }
        return Promise.resolve(providers.find((provider) => provider.providerId === id) ?? null);
      }),
    });
    await render(<RestaurantDetailsScreen providerId="p1" onBack={jest.fn()} onViewMenu={jest.fn()} />);
    expect(screen.getByText('Loading restaurant…')).toBeTruthy();

    await act(async () => rejectFirst());
    expect(screen.getByText('Could not load this restaurant')).toBeTruthy();

    failing = false;
    await fireEvent.press(screen.getByText('Try again'));
    await flush();

    expect(source.fetchProviderById).toHaveBeenCalledTimes(2);
    expect(screen.getByText('Cairo Koshary House')).toBeTruthy();
    expect(screen.getByText('5 of 6 items available')).toBeTruthy();
  });
});
