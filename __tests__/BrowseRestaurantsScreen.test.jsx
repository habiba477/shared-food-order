// Step 2 verification of UC1 screen behaviour (not one of the three official tests).
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { providers } from '../src/data/mockData';
import { resetDataSource, setDataSource } from '../src/repositories/restaurantRepository';
import BrowseRestaurantsScreen from '../src/screens/BrowseRestaurantsScreen';
import { ERROR_CODES, sourceError } from '../src/utils/errors';

const SEARCH_PLACEHOLDER = 'Search restaurants or cuisines';

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function useSource(fetchProviders) {
  const spy = jest.fn(fetchProviders);
  setDataSource({ fetchProviders: spy });
  return spy;
}

async function flush() {
  await act(async () => {});
}

async function advance(ms) {
  await act(async () => {
    jest.advanceTimersByTime(ms);
  });
}

async function typeSearch(text) {
  await fireEvent.changeText(screen.getByPlaceholderText(SEARCH_PLACEHOLDER), text);
}

async function renderScreen(props = {}) {
  const onProviderPress = jest.fn();
  await render(<BrowseRestaurantsScreen onBack={jest.fn()} onProviderPress={onProviderPress} {...props} />);
  await flush();
  return { onProviderPress };
}

beforeEach(() => jest.useFakeTimers());
afterEach(() => {
  jest.useRealTimers();
  resetDataSource();
});

test('shows loading, then restaurants, count and cuisine chips', async () => {
  const pending = deferred();
  useSource(() => pending.promise);

  await renderScreen();
  expect(screen.getByText('Loading restaurants…')).toBeTruthy();

  await act(async () => pending.resolve(providers));
  expect(screen.queryByText('Loading restaurants…')).toBeNull();
  expect(screen.getByText('7 restaurants')).toBeTruthy();
  expect(screen.getByText('Cairo Koshary House')).toBeTruthy();
  expect(screen.getByText('Egyptian')).toBeTruthy();
});

test('shows the empty state for no matches and clears filters', async () => {
  useSource(async () => providers);
  await renderScreen();

  await typeSearch('zzzz');
  await advance(300);
  expect(screen.getByText('No restaurants found')).toBeTruthy();
  expect(screen.getByText('0 restaurants')).toBeTruthy();

  await fireEvent.press(screen.getByText('Clear search and filters'));
  await flush();
  expect(screen.getByText('7 restaurants')).toBeTruthy();
  expect(screen.getByPlaceholderText(SEARCH_PLACEHOLDER).props.value).toBe('');
});

test('shows a friendly error and Retry reloads the list', async () => {
  let attempt = 0;
  useSource(async () => {
    attempt += 1;
    if (attempt <= 2) throw sourceError(ERROR_CODES.SERVER); // cuisines + list on first load
    return providers;
  });
  await renderScreen();

  expect(screen.getByText('Could not load restaurants')).toBeTruthy();
  expect(screen.getByText(/server is unavailable/i)).toBeTruthy();

  await fireEvent.press(screen.getByText('Try again'));
  await flush();
  expect(screen.queryByText('Could not load restaurants')).toBeNull();
  expect(screen.getByText('7 restaurants')).toBeTruthy();
});

test('an unexpected error never shows raw error text', async () => {
  useSource(async () => {
    throw new Error('secret internal stack trace');
  });
  await renderScreen();

  expect(screen.getByText('Could not load restaurants')).toBeTruthy();
  expect(screen.queryByText(/secret internal/)).toBeNull();
  expect(screen.getByText('Something went wrong. Please try again.')).toBeTruthy();
});

test('search and cuisine filters work together', async () => {
  useSource(async () => providers);
  await renderScreen();

  await fireEvent.press(screen.getByText('Egyptian'));
  await flush();
  expect(screen.getByText('1 restaurant')).toBeTruthy();

  await typeSearch('koshary');
  await advance(300);
  expect(screen.getByText('Cairo Koshary House')).toBeTruthy();

  await typeSearch('burger');
  await advance(300);
  expect(screen.getByText('0 restaurants')).toBeTruthy();
  expect(screen.queryByText('Burger Yard')).toBeNull();
});

test('debounces typing: one request after the user pauses', async () => {
  const spy = useSource(async () => providers);
  await renderScreen();
  const callsAfterLoad = spy.mock.calls.length; // cuisines + list

  await typeSearch('n');
  await typeSearch('ni');
  await typeSearch('nil');
  await advance(299);
  expect(spy.mock.calls.length).toBe(callsAfterLoad);

  await advance(1);
  expect(spy.mock.calls.length).toBe(callsAfterLoad + 1);
  expect(screen.getByText('1 restaurant')).toBeTruthy();
});

test('whitespace-only search does not trigger a request and clearing is instant', async () => {
  const spy = useSource(async () => providers);
  await renderScreen();
  const callsAfterLoad = spy.mock.calls.length;

  await typeSearch('     ');
  await advance(300);
  expect(spy.mock.calls.length).toBe(callsAfterLoad);
  expect(screen.getByText('7 restaurants')).toBeTruthy();

  await typeSearch('nile');
  await advance(300);
  expect(screen.getByText('1 restaurant')).toBeTruthy();

  await typeSearch(''); // no debounce wait needed
  await flush();
  expect(screen.getByText('7 restaurants')).toBeTruthy();
});

test('an older, slower search never overwrites a newer one (race condition)', async () => {
  const slow = deferred();
  const fast = deferred();
  let listCalls = 0;
  // calls: 1 = cuisines, 2 = initial list, 3 = "nile" (slow), 4 = "burger" (fast)
  useSource(() => {
    listCalls += 1;
    if (listCalls === 3) return slow.promise;
    if (listCalls === 4) return fast.promise;
    return Promise.resolve(providers);
  });
  await renderScreen();

  await typeSearch('nile');
  await advance(300); // request 3 in flight
  await typeSearch('burger');
  await advance(300); // request 4 in flight

  await act(async () => fast.resolve(providers)); // newer finishes first
  expect(screen.getByText('Burger Yard')).toBeTruthy();

  await act(async () => slow.resolve(providers)); // older finishes late
  expect(screen.getByText('Burger Yard')).toBeTruthy();
  expect(screen.queryByText('Nile Grill')).toBeNull();
  expect(screen.getByText('1 restaurant')).toBeTruthy();
});

test('tapping a restaurant card still navigates with its id', async () => {
  useSource(async () => providers);
  const { onProviderPress } = await renderScreen();

  await fireEvent.press(screen.getByText('Nile Grill'));
  expect(onProviderPress).toHaveBeenCalledWith('p2');
});

test('initial cuisine from the home screen is applied', async () => {
  useSource(async () => providers);
  await renderScreen({ initialCuisine: 'Italian' });

  expect(screen.getByText('1 restaurant')).toBeTruthy();
  expect(screen.getByText('Pasta Corner')).toBeTruthy();
});
