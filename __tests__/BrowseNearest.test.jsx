// Step 4 verification of "Nearest to you" on the Browse screen.
// The location service is MOCKED here: this verifies screen logic, not real GPS.
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Linking } from 'react-native';
import { providers } from '../src/data/mockData';
import { resetDataSource, setDataSource } from '../src/repositories/restaurantRepository';
import BrowseRestaurantsScreen from '../src/screens/BrowseRestaurantsScreen';
import { getCurrentCoordinates } from '../src/services/locationService';
import { ERROR_CODES, fail, ok } from '../src/utils/errors';
import * as geo from '../src/utils/geo';

jest.mock('../src/services/locationService', () => ({
  getCurrentCoordinates: jest.fn(),
}));

const SEARCH = 'Search restaurants or cuisines';
const NAMES = providers.map((p) => p.name);
const NEAR_LOTUS = { latitude: 30.01, longitude: 31.43, accuracy: 10 }; // at the Pasta Corner demo point
const NEAR_MADINATY = { latitude: 30.1, longitude: 31.64, accuracy: 10 };

async function flush() {
  await act(async () => {});
}
async function advance(ms) {
  await act(async () => {
    jest.advanceTimersByTime(ms);
  });
}
async function typeSearch(text) {
  await fireEvent.changeText(screen.getByPlaceholderText(SEARCH), text);
}
async function tapNearest() {
  await fireEvent.press(screen.getByText(/Nearest to you|Locating…/));
  await flush();
}
function shownNames() {
  const matcher = new RegExp(`^(${NAMES.join('|')})$`);
  return screen.queryAllByText(matcher).map((node) => node.props.children);
}

async function renderScreen(sourceProviders = providers) {
  setDataSource({ fetchProviders: async () => sourceProviders });
  const onProviderPress = jest.fn();
  await render(<BrowseRestaurantsScreen onBack={jest.fn()} onProviderPress={onProviderPress} />);
  await flush();
  return { onProviderPress };
}

beforeEach(() => {
  jest.useFakeTimers();
  getCurrentCoordinates.mockReset();
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
  resetDataSource();
});

test('location is never requested automatically', async () => {
  await renderScreen();
  await advance(1000);
  expect(getCurrentCoordinates).not.toHaveBeenCalled();
  expect(screen.getByText('Nearest to you')).toBeTruthy();
});

test('tapping "Nearest to you" gets the location and sorts by distance with labels', async () => {
  getCurrentCoordinates.mockResolvedValue(ok(NEAR_MADINATY));
  await renderScreen();
  expect(shownNames()[0]).toBe('Cairo Koshary House'); // default order

  await tapNearest();

  expect(getCurrentCoordinates).toHaveBeenCalledTimes(1);
  const names = shownNames();
  // Madinaty (0 km), then El Sherouk, then New Cairo, then the Lotus area.
  expect(names.slice(0, 2)).toEqual(['Nile Grill', 'Burger Yard']);
  expect(names.slice(2, 4)).toEqual(['Falafel Express', 'Green Bowl']);
  expect(names[names.length - 1]).toBe('Pasta Corner');
  expect(screen.getByText(/Sorted by distance from you/)).toBeTruthy();
  expect(screen.getAllByText(/~0 m/).length).toBe(2);
});

test('sorting works together with search and cuisine filters', async () => {
  getCurrentCoordinates.mockResolvedValue(ok(NEAR_LOTUS));
  await renderScreen();

  await typeSearch('an'); // Egyptian, Japanese, Italian
  await advance(300);
  expect(shownNames()).toEqual(['Cairo Koshary House', 'Sushi Garden', 'Pasta Corner']);

  await tapNearest();
  expect(shownNames()).toEqual(['Pasta Corner', 'Cairo Koshary House', 'Sushi Garden']);

  await fireEvent.press(screen.getByText('Italian')); // cuisine filter keeps sorting active
  await flush();
  expect(shownNames()).toEqual(['Pasta Corner']);
  expect(screen.getByText('1 restaurant')).toBeTruthy();
  expect(screen.getByText(/Sorted by distance from you/)).toBeTruthy();
});

test('restaurants without usable coordinates go last and show "Distance unavailable"', async () => {
  getCurrentCoordinates.mockResolvedValue(ok(NEAR_MADINATY));
  const data = providers.map((p) => {
    if (p.providerId === 'p2') {
      const { latitude, longitude, ...rest } = p; // no coordinates at all
      return rest;
    }
    if (p.providerId === 'p5') return { ...p, latitude: NaN }; // invalid
    return p;
  });
  await renderScreen(data);

  await tapNearest();

  const names = shownNames();
  expect(names.slice(-2)).toEqual(['Nile Grill', 'Burger Yard']);
  expect(screen.getAllByText(/Distance unavailable/).length).toBe(2);
  expect(names).toHaveLength(7); // nothing lost, nothing crashed
});

test('tapping again turns sorting off and restores the default order', async () => {
  getCurrentCoordinates.mockResolvedValue(ok(NEAR_MADINATY));
  await renderScreen();

  await tapNearest();
  expect(shownNames()[0]).toBe('Nile Grill');

  await tapNearest();
  expect(shownNames()[0]).toBe('Cairo Koshary House');
  expect(screen.queryByText(/Sorted by distance/)).toBeNull();
});

test('shows a loading state while locating and ignores double taps', async () => {
  let release;
  getCurrentCoordinates.mockReturnValue(new Promise((resolve) => (release = resolve)));
  await renderScreen();

  await fireEvent.press(screen.getByText('Nearest to you'));
  expect(screen.getByText('Locating…')).toBeTruthy();
  await fireEvent.press(screen.getByText('Locating…'));
  expect(getCurrentCoordinates).toHaveBeenCalledTimes(1);

  await act(async () => release(ok(NEAR_MADINATY)));
  expect(screen.queryByText('Locating…')).toBeNull();
  expect(shownNames()[0]).toBe('Nile Grill');
});

describe('location failures keep the list usable and show helpful messages', () => {
  test('permission denied: message, no sorting, and Try again can recover', async () => {
    getCurrentCoordinates
      .mockResolvedValueOnce(fail(ERROR_CODES.LOCATION_PERMISSION_DENIED))
      .mockResolvedValueOnce(ok(NEAR_MADINATY));
    await renderScreen();

    await tapNearest();
    expect(screen.getByText(/Location permission was denied/)).toBeTruthy();
    expect(screen.queryByText(/Sorted by distance/)).toBeNull();
    expect(shownNames()[0]).toBe('Cairo Koshary House'); // list still works

    await fireEvent.press(screen.getByText('Try again'));
    await flush();
    expect(screen.queryByText(/Location permission was denied/)).toBeNull();
    expect(shownNames()[0]).toBe('Nile Grill');
  });

  test('permission blocked: offers Open settings instead of retry', async () => {
    getCurrentCoordinates.mockResolvedValue(fail(ERROR_CODES.LOCATION_PERMISSION_BLOCKED));
    const openSettings = jest.spyOn(Linking, 'openSettings').mockResolvedValue();
    await renderScreen();

    await tapNearest();
    expect(screen.getByText(/blocked for this app/)).toBeTruthy();
    expect(screen.queryByText('Try again')).toBeNull();

    await fireEvent.press(screen.getByText('Open settings'));
    expect(openSettings).toHaveBeenCalledTimes(1);
  });

  test('location services off: tells the user to turn on GPS', async () => {
    getCurrentCoordinates.mockResolvedValue(fail(ERROR_CODES.LOCATION_SERVICES_DISABLED));
    await renderScreen();

    await tapNearest();
    expect(screen.getByText(/Location services are turned off/)).toBeTruthy();
    expect(screen.getByText('Try again')).toBeTruthy();
  });

  test('the service rejecting unexpectedly does not crash the screen', async () => {
    getCurrentCoordinates.mockRejectedValue(new Error('native crash secret'));
    await renderScreen();

    await tapNearest();
    expect(screen.getByText(/could not get your current location/i)).toBeTruthy();
    expect(screen.queryByText(/native crash secret/)).toBeNull();
    expect(shownNames()).toHaveLength(7);
  });
});

test('distances are not recalculated when results and location are unchanged', async () => {
  getCurrentCoordinates.mockResolvedValue(ok(NEAR_MADINATY));
  const spy = jest.spyOn(geo, 'withDistances');
  await renderScreen();
  await tapNearest();
  const callsAfterSort = spy.mock.calls.length;
  expect(callsAfterSort).toBeGreaterThan(0);

  await typeSearch('   '); // re-renders the screen, but results and location are the same
  await advance(300);
  expect(spy.mock.calls.length).toBe(callsAfterSort);
});

test('navigation to restaurant details still works while sorted', async () => {
  getCurrentCoordinates.mockResolvedValue(ok(NEAR_MADINATY));
  const { onProviderPress } = await renderScreen();
  await tapNearest();

  await fireEvent.press(screen.getByText('Nile Grill'));
  expect(onProviderPress).toHaveBeenCalledWith('p2');
});
