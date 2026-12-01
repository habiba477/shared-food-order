// MVVM Stage 5: HomeScreen as a View, tested as a black box (what the user sees and can tap).
// Home had no screen tests before this stage, so these are NEW coverage, not a migration of old tests.
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { providers } from '../src/data/mockData';
import { resetDataSource, setDataSource } from '../src/repositories/restaurantRepository';
import HomeScreen from '../src/screens/HomeScreen';
import { ERROR_CODES, sourceError } from '../src/utils/errors';

const flush = () => act(async () => {});

function deferred() {
  let resolve;
  const promise = new Promise((res) => { resolve = res; });
  return { promise, resolve };
}

function handlers() {
  return {
    onSearchPress: jest.fn(), onCuisinePress: jest.fn(), onBrowsePress: jest.fn(), onProviderPress: jest.fn(),
    onGroupOrderPress: jest.fn(), onCartPress: jest.fn(), onNotificationsPress: jest.fn(), onProfilePress: jest.fn(),
  };
}

async function renderHome(props = {}) {
  const nav = handlers();
  await render(<HomeScreen user={{ displayName: 'Nour' }} cartCount={0} {...nav} {...props} />);
  await flush();
  return nav;
}

beforeEach(() => setDataSource({ fetchProviders: async () => providers }));
afterEach(async () => {
  await flush();
  resetDataSource();
});

describe('content', () => {
  test('shows the greeting, cuisine tiles and the available featured restaurants', async () => {
    await renderHome();

    expect(screen.getByText('AKEELA')).toBeTruthy();
    expect(screen.getByText('Hello, Nour')).toBeTruthy();
    expect(screen.getByText('What are we ordering today?')).toBeTruthy();
    expect(screen.getByText('Explore cuisines')).toBeTruthy();
    ['Egyptian', 'Grill', 'Street Food', 'Japanese', 'Burgers', 'Healthy', 'Italian'].forEach((name) =>
      expect(screen.getByText(name)).toBeTruthy()
    );
    expect(screen.getByText('Featured restaurants')).toBeTruthy();
    ['Cairo Koshary House', 'Nile Grill', 'Falafel Express', 'Burger Yard'].forEach((name) =>
      expect(screen.getByText(name)).toBeTruthy()
    );
    expect(screen.queryByText('Sushi Garden')).toBeNull(); // unavailable restaurants are not featured
    expect(screen.getByText('Browse All Restaurants')).toBeTruthy();
    expect(screen.getByText('Ordering with friends?')).toBeTruthy();
  });

  test('falls back to a friendly greeting when there is no user', async () => {
    await renderHome({ user: null });
    expect(screen.getByText('Hello, there')).toBeTruthy();
  });

  test('the cart badge shows the cart count it is given', async () => {
    await renderHome({ cartCount: 3 });
    expect(screen.getByText('3')).toBeTruthy();
  });
});

describe('loading, errors and empty states', () => {
  test('each section shows its own loading state, then its content', async () => {
    const gate = deferred();
    setDataSource({ fetchProviders: () => gate.promise });
    await renderHome();

    expect(screen.getByText('Loading cuisines…')).toBeTruthy();
    expect(screen.getByText('Loading restaurants…')).toBeTruthy();
    expect(screen.getByText('Hello, Nour')).toBeTruthy(); // the rest of Home is usable meanwhile
    expect(screen.getByText('Browse All Restaurants')).toBeTruthy();

    await act(async () => gate.resolve(providers));
    expect(screen.queryByText('Loading cuisines…')).toBeNull();
    expect(screen.queryByText('Loading restaurants…')).toBeNull();
    expect(screen.getByText('Nile Grill')).toBeTruthy();
  });

  test('a failing section shows a friendly error with Retry while the other section still works', async () => {
    let calls = 0;
    setDataSource({
      fetchProviders: async () => {
        calls += 1;
        if (calls === 1) throw sourceError(ERROR_CODES.NETWORK); // the cuisines request
        return providers;
      },
    });
    await renderHome();

    expect(screen.getByText('Could not load cuisines')).toBeTruthy();
    expect(screen.getByText(/No internet connection/)).toBeTruthy();
    expect(screen.getByText('Nile Grill')).toBeTruthy(); // featured restaurants are unaffected
    expect(screen.queryByText('Egyptian')).toBeNull();

    await fireEvent.press(screen.getByText('Try again'));
    await flush();
    expect(calls).toBe(3); // only the cuisines request ran again
    expect(screen.queryByText('Could not load cuisines')).toBeNull();
    expect(screen.getByText('Egyptian')).toBeTruthy();
  });

  test('unexpected errors never show raw text', async () => {
    setDataSource({ fetchProviders: async () => { throw new Error('secret internal stack trace'); } });
    await renderHome();

    expect(screen.getByText('Could not load cuisines')).toBeTruthy();
    expect(screen.getByText('Could not load restaurants')).toBeTruthy();
    expect(screen.queryByText(/secret/)).toBeNull();
    expect(screen.getAllByText('Something went wrong. Please try again.')).toHaveLength(2);
  });

  test('with no restaurants both sections explain that it is empty', async () => {
    setDataSource({ fetchProviders: async () => [] });
    await renderHome();

    expect(screen.getByText('No cuisines yet')).toBeTruthy();
    expect(screen.getByText('No restaurants available right now')).toBeTruthy();
    expect(screen.getByText('Browse All Restaurants')).toBeTruthy();
  });
});

describe('navigation: the app callbacks are called exactly as before', () => {
  test('search bar, cuisine tile, featured card, browse and group buttons', async () => {
    const nav = await renderHome();

    await fireEvent.press(screen.getByText('Search restaurants or cuisines'));
    expect(nav.onSearchPress).toHaveBeenCalledTimes(1);
    expect(nav.onSearchPress).toHaveBeenCalledWith();

    await fireEvent.press(screen.getByText('Egyptian'));
    expect(nav.onCuisinePress).toHaveBeenCalledTimes(1);
    expect(nav.onCuisinePress).toHaveBeenCalledWith('Egyptian');

    await fireEvent.press(screen.getByText('Nile Grill'));
    expect(nav.onProviderPress).toHaveBeenCalledTimes(1);
    expect(nav.onProviderPress).toHaveBeenCalledWith('p2');

    await fireEvent.press(screen.getByText('Browse All Restaurants'));
    expect(nav.onBrowsePress).toHaveBeenCalledTimes(1);

    await fireEvent.press(screen.getByText('Start or Join a Group'));
    expect(nav.onGroupOrderPress).toHaveBeenCalledTimes(1);
  });

  test('the cart, notifications and profile buttons', async () => {
    const nav = await renderHome();

    await fireEvent.press(screen.getByLabelText('Cart'));
    await fireEvent.press(screen.getByLabelText('Notifications'));
    await fireEvent.press(screen.getByLabelText('My profile'));

    expect(nav.onCartPress).toHaveBeenCalledTimes(1);
    expect(nav.onNotificationsPress).toHaveBeenCalledTimes(1);
    expect(nav.onProfilePress).toHaveBeenCalledTimes(1);
  });

  test('every featured card and cuisine tile reports its own id / name', async () => {
    const nav = await renderHome();

    for (const [name, id] of [['Cairo Koshary House', 'p1'], ['Falafel Express', 'p3'], ['Burger Yard', 'p5']]) {
      await fireEvent.press(screen.getByText(name));
      expect(nav.onProviderPress).toHaveBeenLastCalledWith(id);
    }
    for (const name of ['Street Food', 'Italian']) {
      await fireEvent.press(screen.getByText(name));
      expect(nav.onCuisinePress).toHaveBeenLastCalledWith(name);
    }
  });
});
