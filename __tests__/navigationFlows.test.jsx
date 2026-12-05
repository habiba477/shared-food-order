import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Alert } from 'react-native';
import App from '../App';
import { createMockDataSource } from '../src/data/mockDataSource';
import { resetDataSource, setDataSource } from '../src/repositories/restaurantRepository';

jest.mock('../src/services/database', () =>
  require('./support/navigationMocks').database
);

jest.mock('../src/services/syncService', () =>
  require('./support/navigationMocks').syncService
);

jest.mock('../src/services/locationService', () => ({
  getCurrentCoordinates: jest.fn(),
  hasLocationPermission: jest.fn().mockResolvedValue(false),
}));
jest.mock('../src/services/mapsConfig', () => ({
  isGoogleMapsConfigured: jest.fn().mockReturnValue(false),
  loadMapsModule: jest.fn().mockReturnValue(null),
}));
jest.mock('../src/components/OpenStreetMapView', () => ({
  __esModule: true,
  default: function MockOpenStreetMapView({ markers = [] }) {
    const { Text, View } = require('react-native');
    return <View testID="mock-osm-map">{markers.map((marker) => <Text key={marker.id}>{marker.title}</Text>)}</View>;
  },
}));

jest.mock('../src/services/authService', () => ({
  signIn: jest.fn(async (email) => ({
    userId: 'test-user-nour',
    displayName: 'Nour',
    email: email || 'nour@example.com',
    phone: '',
    savedAddress: null,
    savedAddresses: [],
    defaultAddressId: null,
  })),

  getCurrentUser: jest.fn(async () => null),

  listenToAuthChanges: jest.fn(() => () => {}),

  signOut: jest.fn(async () => {}),

  startAuthRefresh: jest.fn(),

  stopAuthRefresh: jest.fn(),

  updateUserProfile: jest.fn(async (user) => user),
}));

// Run navigation tests in offline/local mode.
// Do not connect to the real Supabase project.
jest.mock('../src/services/supabase', () => ({
  isSupabaseConfigured: false,
  supabase: null,
}));
const mockDatabaseState =
  require('./support/navigationMocks').databaseState;

const flush = () => act(async () => {});

async function press(text) {
  await fireEvent.press(await screen.findByText(text));
  await flush();
}
async function pressLabel(label) {
  await fireEvent.press(await screen.findByLabelText(label));
  await flush();
}
const goBack = () => pressLabel('Go back');
async function startApp() {
  await render(<App />);
  expect(await screen.findByText('Welcome back')).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('Email'), 'nour@example.com');
  await fireEvent.changeText(screen.getByLabelText('Password'), 'anything');
  await fireEvent.press(screen.getByText('Log in'));
  expect(await screen.findByText('Hello, Nour')).toBeTruthy();
}

async function openNileGrillMenu() {
  await press('Browse All Restaurants');
  await press('Nile Grill');
  await press('View menu');
  expect(await screen.findByText('Nile Grill menu')).toBeTruthy();
}

async function addMixedGrillToCart() {
  await press('Mixed Grill Plate');
  await press('Add to cart');
}

let alertSpy;


beforeEach(() => {
  // Give every navigation test a clean local database.
  mockDatabaseState.carts.clear();
  mockDatabaseState.groups.length = 0;
  mockDatabaseState.orders.length = 0;

  setDataSource(createMockDataSource({ latencyMs: 0 }));

  alertSpy = jest
    .spyOn(Alert, 'alert')
    .mockImplementation(() => {});
});

afterEach(async () => {
  await flush();
  alertSpy.mockRestore();
  resetDataSource();
});

describe('start-up and Home', () => {
  test('the app starts on Login, and after signing in Home is displayed with its data', async () => {
    await startApp();

    expect(screen.getByText('AKEELA')).toBeTruthy();
    expect(await screen.findByText('Explore cuisines')).toBeTruthy();
    expect(await screen.findByText('Egyptian')).toBeTruthy();
    expect(await screen.findByText('Cairo Koshary House')).toBeTruthy();
    expect(screen.queryByLabelText('Go back')).toBeNull();
    expect(screen.queryByText('Welcome back')).toBeNull();
  });
});

describe('Home -> Browse -> Details -> Menu and back', () => {
  test('the full journey forwards through every Student 1 screen', async () => {
    await startApp();

    await press('Browse All Restaurants');
    expect(await screen.findByText('Restaurants')).toBeTruthy();
    expect(await screen.findByText('7 restaurants')).toBeTruthy();

    await press('Nile Grill');
    expect(await screen.findByText('Services Area, B10, Madinaty')).toBeTruthy();
    expect(screen.getByText('6 of 7 items available')).toBeTruthy();

    await press('View menu');
    expect(await screen.findByText('Nile Grill menu')).toBeTruthy();
    ['Mains', 'Sides'].forEach((section) => expect(screen.getByText(section)).toBeTruthy());
    expect(screen.getByText('EGP 155.00')).toBeTruthy();
  });

  test('Back returns to the correct previous screen at every step, down to Home', async () => {
    await startApp();
    await openNileGrillMenu();

    await goBack();
    expect(await screen.findByText('Services Area, B10, Madinaty')).toBeTruthy();
    expect(screen.queryByText('Nile Grill menu')).toBeNull();

    await goBack();
    expect(await screen.findByText('7 restaurants')).toBeTruthy();

    await goBack();
    expect(await screen.findByText('Hello, Nour')).toBeTruthy();
    expect(screen.queryByLabelText('Go back')).toBeNull();
    expect(screen.queryByText('7 restaurants')).toBeNull();
  });

  test('Home entry points: the search bar, a cuisine tile and a featured restaurant', async () => {
    await startApp();

    await press('Search restaurants or cuisines');
    expect(await screen.findByPlaceholderText('Search restaurants or cuisines')).toBeTruthy();
    expect(await screen.findByText('7 restaurants')).toBeTruthy();
    await goBack();

    await press('Italian');
    expect(await screen.findByText('1 restaurant')).toBeTruthy();
    expect(screen.getByText('Pasta Corner')).toBeTruthy();
    expect(screen.queryByText('Nile Grill')).toBeNull();
    await goBack();

    await press('Falafel Express');
    expect(await screen.findByText('Al Mehwar Street, El Sherouk City')).toBeTruthy();
    await goBack();
    expect(await screen.findByText('Hello, Nour')).toBeTruthy();
  });
});

describe('Food details and the cart (existing App callbacks)', () => {
  test('an item opens its details; Add to Cart updates the cart badge through the real callback', async () => {
    await startApp();
    await openNileGrillMenu();

    await press('Mixed Grill Plate');
    expect(await screen.findByText('Add to cart')).toBeTruthy();
    expect(screen.getAllByText(/Kofta, shish tawook and lamb cubes/)).toHaveLength(2);
    expect(screen.queryByText('1')).toBeNull();

    await press('Add to cart');
    expect(screen.queryByText('Add to cart')).toBeNull();
    expect(await screen.findByText('1')).toBeTruthy();

    await addMixedGrillToCart();
    expect(await screen.findByText('2')).toBeTruthy();
    expect(alertSpy).not.toHaveBeenCalled();
  });

  test('the cart count follows you back to Home, and the cart screen shows what was added', async () => {
    await startApp();
    await openNileGrillMenu();
    await addMixedGrillToCart();

    await goBack();
    await goBack();
    await goBack();
    expect(await screen.findByText('Hello, Nour')).toBeTruthy();
    expect(await screen.findByText('1')).toBeTruthy();

    await pressLabel('Cart');
    expect(await screen.findByText('Shopping cart')).toBeTruthy();
    expect(screen.getByText('Nile Grill')).toBeTruthy();
    expect(screen.getByText('Mixed Grill Plate')).toBeTruthy();
    expect(screen.getByText('EGP 155.00 each')).toBeTruthy();

    await goBack();
    expect(await screen.findByText('Hello, Nour')).toBeTruthy();
  });

  test('the cart icon on the Menu opens the cart, and Back returns to the Menu', async () => {
    await startApp();
    await openNileGrillMenu();

    await pressLabel('Cart');
    expect(await screen.findByText('Shopping cart')).toBeTruthy();
    expect(screen.getByText('Your cart is empty')).toBeTruthy();

    await goBack();
    expect(await screen.findByText('Nile Grill menu')).toBeTruthy();
  });

  test('an empty cart on Home still opens the cart screen', async () => {
    await startApp();
    await pressLabel('Cart');
    expect(await screen.findByText('Shopping cart')).toBeTruthy();
    expect(screen.getByText('Your cart is empty')).toBeTruthy();
  });
  test('ordering from a second restaurant is refused while the cart has items', async () => {
    await startApp();
    await openNileGrillMenu();
    await addMixedGrillToCart();
    await goBack();
    await goBack();
    await goBack();

    await press('Cairo Koshary House');
    await press('View menu');
    expect(await screen.findByText('Cairo Koshary House menu')).toBeTruthy();
    await press('Classic Koshary');
    await press('Add to cart');

    expect(alertSpy).toHaveBeenCalledWith(
      'Change restaurant?',
      expect.stringMatching(/Your cart contains items from Nile Grill/),
      expect.arrayContaining([
        expect.objectContaining({ text: 'Keep current cart' }),
        expect.objectContaining({ text: 'Replace cart' }),
      ])
    );
    expect(screen.queryByText('2')).toBeNull();
  });
});

describe('unavailable restaurants and items', () => {
  test('an unavailable restaurant is read-only all the way: no way to add to the cart', async () => {
    await startApp();
    await press('Browse All Restaurants');
    await press('Sushi Garden');

    expect(await screen.findByText(/You can read its menu, but you can't start a group order/)).toBeTruthy();
    expect(screen.getByText('Unavailable right now (read-only)')).toBeTruthy();
    await press('View menu (read-only)');
    expect(await screen.findByText('Sushi Garden menu')).toBeTruthy();
    expect(screen.getByText(/This menu is read-only/)).toBeTruthy();

    await press('California Roll');
    expect(screen.queryByText('Add to cart')).toBeNull();
    expect(screen.queryByText('1')).toBeNull();
    expect(alertSpy).not.toHaveBeenCalled();
  });

  test('an unavailable item in an open restaurant cannot be opened or added', async () => {
    await startApp();
    await openNileGrillMenu();

    expect(screen.getByText('Unavailable')).toBeTruthy();
    await fireEvent.press(screen.getByText('Lamb Chops'));
    await flush();
    expect(screen.queryByText('Add to cart')).toBeNull();
  });
});

describe('navigation into and out of other students\' screens still works', () => {
  test('Home -> group provider list (Student 2) -> a restaurant\'s Details (Student 1) -> back', async () => {
    await startApp();

    await press('Start or Join a Group');
    expect((await screen.findAllByText('Food providers')).length).toBeGreaterThanOrEqual(1);

    await fireEvent.press(await screen.findByText('Nile Grill'));
    await flush();
    expect(await screen.findByText('Services Area, B10, Madinaty')).toBeTruthy();

    await goBack();
    expect((await screen.findAllByText('Food providers')).length).toBeGreaterThanOrEqual(1);
    await goBack();
    expect(await screen.findByText('Hello, Nour')).toBeTruthy();
  });

  test('Home -> Notifications and My Profile (Student 4) and back', async () => {
    await startApp();

    await pressLabel('Notifications');
    expect(await screen.findByText('Activity')).toBeTruthy();
    await goBack();
    expect(await screen.findByText('Hello, Nour')).toBeTruthy();

    await pressLabel('My profile');
    expect(await screen.findByText('My Profile')).toBeTruthy();
    await goBack();
    expect(await screen.findByText('Hello, Nour')).toBeTruthy();
  });
});

describe('back navigation never leaves the app in an invalid state', () => {
  test('a long wandering journey ends cleanly on Home with no error screens', async () => {
    await startApp();

    await openNileGrillMenu();
    await addMixedGrillToCart();
    await pressLabel('Cart');
    await goBack();
    await goBack();
    await goBack();
    await press('Burger Yard');
    await goBack();
    await goBack();
    await press('Start or Join a Group');
    await goBack();
    await pressLabel('Notifications');
    await goBack();

    expect(await screen.findByText('Hello, Nour')).toBeTruthy();
    expect(screen.queryByLabelText('Go back')).toBeNull();
    ['Invalid restaurant', 'Restaurant not found', 'Could not load', 'Something went wrong'].forEach((text) =>
      expect(screen.queryByText(new RegExp(text))).toBeNull()
    );
    expect(await screen.findByText('1')).toBeTruthy();
  });

  test('going back after the cart changed does not lose or duplicate the cart', async () => {
    await startApp();
    await openNileGrillMenu();
    await addMixedGrillToCart();
    await goBack();
    await press('View menu');
    expect(await screen.findByText('Nile Grill menu')).toBeTruthy();
    expect(screen.getByText('1')).toBeTruthy();
  });
});
