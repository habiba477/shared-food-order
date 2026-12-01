// Real user journeys through the REAL, UNMODIFIED App.jsx (its handwritten navigation, cart state and
// every screen, including other students' screens). Only external services are mocked (GPS, maps);
// the data comes from the real mock data source with no artificial delay.
//
// This verifies application logic in Jest. It is NOT a test on a phone.
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Alert } from 'react-native';
import App from '../App';
import { createMockDataSource } from '../src/data/mockDataSource';
import { resetDataSource, setDataSource } from '../src/repositories/restaurantRepository';

jest.mock('../src/services/locationService', () => ({
  getCurrentCoordinates: jest.fn(),
  hasLocationPermission: jest.fn().mockResolvedValue(false),
}));
jest.mock('../src/services/mapsConfig', () => ({
  isGoogleMapsConfigured: jest.fn().mockReturnValue(false),
  loadMapsModule: jest.fn().mockReturnValue(null),
}));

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

// The app really starts on the Login screen; sign in with the demo account (any password).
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
  setDataSource(createMockDataSource({ latencyMs: 0 }));
  alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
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
    expect(await screen.findByText('Cairo Koshary House')).toBeTruthy(); // featured
    expect(screen.queryByLabelText('Go back')).toBeNull(); // Home is the root: nothing to go back to
    expect(screen.queryByText('Welcome back')).toBeNull(); // Login is no longer visible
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
    // (SectionList renders only the first rows at first, so only the leading sections are on screen.)
    ['Mains', 'Sides'].forEach((section) => expect(screen.getByText(section)).toBeTruthy());
    expect(screen.getByText('EGP 155.00')).toBeTruthy(); // 15500 piasters, formatting preserved
  });

  test('Back returns to the correct previous screen at every step, down to Home', async () => {
    await startApp();
    await openNileGrillMenu();

    await goBack(); // Menu -> Details (not Browse, not Home)
    expect(await screen.findByText('Services Area, B10, Madinaty')).toBeTruthy();
    expect(screen.queryByText('Nile Grill menu')).toBeNull();

    await goBack(); // Details -> Browse
    expect(await screen.findByText('7 restaurants')).toBeTruthy();

    await goBack(); // Browse -> Home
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

    await press('Italian'); // cuisine tile opens Browse already filtered
    expect(await screen.findByText('1 restaurant')).toBeTruthy();
    expect(screen.getByText('Pasta Corner')).toBeTruthy();
    expect(screen.queryByText('Nile Grill')).toBeNull();
    await goBack();

    await press('Falafel Express'); // featured card opens Details directly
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
    // the description is shown in the list row and again in the open details sheet
    expect(screen.getAllByText(/Kofta, shish tawook and lamb cubes/)).toHaveLength(2);
    expect(screen.queryByText('1')).toBeNull(); // nothing in the cart yet

    await press('Add to cart');
    expect(screen.queryByText('Add to cart')).toBeNull(); // the modal closed
    expect(await screen.findByText('1')).toBeTruthy(); // cart badge

    await addMixedGrillToCart(); // same item again: quantity 2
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
    expect(await screen.findByText('1')).toBeTruthy(); // badge on Home

    await pressLabel('Cart');
    expect(await screen.findByText('Shopping cart')).toBeTruthy();
    expect(screen.getByText('Nile Grill')).toBeTruthy(); // restaurant of the order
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

  // KNOWN DEFECT in App.jsx (Student 3's cart rule, shared file: NOT modified here).
  // App.jsx's addToCart refuses an item from a different restaurant, but its onViewMenu callback
  // calls setActiveRestaurant(<the NEW restaurant>) before the menu opens, so the comparison is
  // always equal and the guard never fires through the normal Details -> Menu path.
  // Observed in the real app: no alert, and one cart holding items from two restaurants.
  //
  // HOW TO READ THE TWO TESTS BELOW (they are exact opposites and must change together):
  //  * This `test.failing` states the INTENDED rule. While the defect exists Jest reports it as
  //    passed. It does NOT turn into a normal test by itself: once App.jsx is fixed Jest FAILS it with
  //    "Failing test passed even though it was supposed to fail". Then remove `.failing` here and
  //    delete the companion test that documents the old behaviour.
  //  * Limitation of `test.failing`: it passes on ANY thrown error. The companion test below runs the
  //    same steps as a normal test, so if a navigation step ever breaks, that test goes red and the
  //    breakage cannot hide behind this one.
  //  * Checked on the real code: this test fails at the `toHaveBeenCalledWith('Different restaurant', ...)`
  //    assertion ("Number of calls: 0"), i.e. after every navigation step succeeded.
  test.failing('KNOWN DEFECT: ordering from a second restaurant should be refused with an alert', async () => {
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

    expect(alertSpy).toHaveBeenCalledWith('Different restaurant', expect.stringMatching(/already contains items/));
    expect(screen.queryByText('2')).toBeNull(); // the cart still holds only the first restaurant's item
  });

  // Companion of the test above: documents the CURRENT (defective) behaviour and pins the navigation
  // steps. When the defect is fixed this test will fail: delete it and un-`.failing` the test above.
  test('current behaviour of that path (documented): the second item IS added, with no alert', async () => {
    await startApp();
    await openNileGrillMenu();
    await addMixedGrillToCart();
    await goBack();
    await goBack();
    await goBack();

    await press('Cairo Koshary House');
    await press('View menu');
    await press('Classic Koshary');
    await press('Add to cart');

    expect(alertSpy).not.toHaveBeenCalled();
    expect(await screen.findByText('2')).toBeTruthy();
  });
});

describe('unavailable restaurants and items', () => {
  test('an unavailable restaurant is read-only all the way: no way to add to the cart', async () => {
    await startApp();
    await press('Browse All Restaurants');
    await press('Sushi Garden');

    expect(await screen.findByText(/You can read its menu, but you can't start a group order/)).toBeTruthy();
    expect(screen.getByText('Unavailable right now (read-only)')).toBeTruthy(); // the Menu info row
    await press('View menu (read-only)');
    expect(await screen.findByText('Sushi Garden menu')).toBeTruthy();
    expect(screen.getByText(/This menu is read-only/)).toBeTruthy();

    await press('California Roll');
    expect(screen.queryByText('Add to cart')).toBeNull();
    expect(screen.queryByText('1')).toBeNull(); // cart badge untouched
    expect(alertSpy).not.toHaveBeenCalled();
  });

  test('an unavailable item in an open restaurant cannot be opened or added', async () => {
    await startApp();
    await openNileGrillMenu();

    expect(screen.getByText('Unavailable')).toBeTruthy(); // Lamb Chops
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
    expect(await screen.findByText('Services Area, B10, Madinaty')).toBeTruthy(); // my Details screen

    await goBack(); // Details -> provider list
    expect((await screen.findAllByText('Food providers')).length).toBeGreaterThanOrEqual(1);
    await goBack(); // provider list -> Home
    expect(await screen.findByText('Hello, Nour')).toBeTruthy();
  });

  test('Home -> Notifications and My Profile (Student 4) and back', async () => {
    await startApp();

    await pressLabel('Notifications');
    expect(await screen.findByText('Your notifications')).toBeTruthy();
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
    await goBack(); // cart -> menu
    await goBack(); // menu -> details
    await goBack(); // details -> browse
    await press('Burger Yard');
    await goBack();
    await goBack(); // browse -> home
    await press('Start or Join a Group');
    await goBack();
    await pressLabel('Notifications');
    await goBack();

    expect(await screen.findByText('Hello, Nour')).toBeTruthy();
    expect(screen.queryByLabelText('Go back')).toBeNull();
    ['Invalid restaurant', 'Restaurant not found', 'Could not load', 'Something went wrong'].forEach((text) =>
      expect(screen.queryByText(new RegExp(text))).toBeNull()
    );
    expect(await screen.findByText('1')).toBeTruthy(); // the one item added is still in the cart
  });

  test('going back after the cart changed does not lose or duplicate the cart', async () => {
    await startApp();
    await openNileGrillMenu();
    await addMixedGrillToCart();
    await goBack();
    await press('View menu'); // forward again to the same menu
    expect(await screen.findByText('Nile Grill menu')).toBeTruthy();
    expect(screen.getByText('1')).toBeTruthy();
  });
});
