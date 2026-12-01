// Step 5 verification: List/Map integration inside Browse Restaurants.
// Uses a FAKE map module and mocked location: this verifies app logic only,
// NOT real Google Maps rendering or real GPS.
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { forwardRef, useImperativeHandle } from 'react';
import { Pressable, View } from 'react-native';
import { providers } from '../src/data/mockData';
import { resetDataSource, setDataSource } from '../src/repositories/restaurantRepository';
import BrowseRestaurantsScreen from '../src/screens/BrowseRestaurantsScreen';
import { getCurrentCoordinates, hasLocationPermission } from '../src/services/locationService';
import { isGoogleMapsConfigured, loadMapsModule } from '../src/services/mapsConfig';
import { ERROR_CODES, fail, ok } from '../src/utils/errors';

jest.mock('../src/services/locationService', () => ({
  getCurrentCoordinates: jest.fn(),
  hasLocationPermission: jest.fn(),
}));
jest.mock('../src/services/mapsConfig', () => ({
  isGoogleMapsConfigured: jest.fn(),
  loadMapsModule: jest.fn(),
}));

const SEARCH = 'Search restaurants or cuisines';
let mapProps;

function makeFakeMaps() {
  const FakeMapView = forwardRef(function FakeMapView(props, ref) {
    mapProps = props;
    useImperativeHandle(ref, () => ({ fitToCoordinates: jest.fn() }));
    return <View testID="fake-map">{props.children}</View>;
  });
  const FakeMarker = ({ title, onPress }) => <Pressable testID={`marker-${title}`} onPress={onPress} />;
  return { __esModule: true, default: FakeMapView, Marker: FakeMarker, PROVIDER_GOOGLE: 'google' };
}

async function flush() {
  await act(async () => {});
}
async function advance(ms) {
  await act(async () => {
    jest.advanceTimersByTime(ms);
  });
}
async function renderScreen() {
  setDataSource({ fetchProviders: async () => providers });
  const onProviderPress = jest.fn();
  await render(<BrowseRestaurantsScreen onBack={jest.fn()} onProviderPress={onProviderPress} />);
  await flush();
  return { onProviderPress };
}
async function openMap() {
  await fireEvent.press(screen.getByText('Map'));
  await flush();
}

beforeEach(() => {
  jest.useFakeTimers();
  mapProps = undefined;
  isGoogleMapsConfigured.mockReturnValue(true);
  loadMapsModule.mockReturnValue(makeFakeMaps());
  hasLocationPermission.mockResolvedValue(false);
  getCurrentCoordinates.mockReset();
});
afterEach(() => {
  jest.useRealTimers();
  resetDataSource();
});

test('opens in List view; the Map toggle shows markers and List brings the list back', async () => {
  await renderScreen();
  expect(screen.queryByTestId('fake-map')).toBeNull();
  expect(screen.getByText('Cairo Koshary House')).toBeTruthy();

  await openMap();
  expect(screen.getByTestId('fake-map')).toBeTruthy();
  expect(screen.getAllByTestId(/^marker-/)).toHaveLength(4);
  expect(screen.getByText('7 restaurants')).toBeTruthy();

  await fireEvent.press(screen.getByText('List'));
  expect(screen.queryByTestId('fake-map')).toBeNull();
  expect(screen.getByText('Cairo Koshary House')).toBeTruthy();
});

test('the map respects the current search and cuisine filters', async () => {
  await renderScreen();
  await openMap();

  await fireEvent.changeText(screen.getByPlaceholderText(SEARCH), 'grill');
  await advance(300);
  expect(screen.getAllByTestId(/^marker-/)).toHaveLength(1);
  expect(screen.getByTestId('marker-Nile Grill')).toBeTruthy();
  expect(screen.getByText('1 restaurant')).toBeTruthy();

  await fireEvent.changeText(screen.getByPlaceholderText(SEARCH), '');
  await flush();
  await fireEvent.press(screen.getByText('Italian'));
  await flush();
  expect(screen.getAllByTestId(/^marker-/)).toHaveLength(1);
  expect(screen.getByTestId('marker-Pasta Corner')).toBeTruthy();
});

test('no matches in Map view shows the usual empty state instead of an empty map', async () => {
  await renderScreen();
  await openMap();

  await fireEvent.changeText(screen.getByPlaceholderText(SEARCH), 'zzzz');
  await advance(300);
  expect(screen.getByText('No restaurants found')).toBeTruthy();
  expect(screen.queryByTestId('fake-map')).toBeNull();
});

test('selecting a marker and tapping the restaurant still navigates to its details', async () => {
  const { onProviderPress } = await renderScreen();
  await openMap();

  await fireEvent.press(screen.getByTestId('marker-Nile Grill, Burger Yard'));
  await fireEvent.press(screen.getByText('Nile Grill'));
  expect(onProviderPress).toHaveBeenCalledWith('p2');
});

describe('user location on the map', () => {
  test('already-granted permission shows the user on the map without reading the GPS', async () => {
    hasLocationPermission.mockResolvedValue(true);
    await renderScreen();
    await openMap();

    expect(mapProps.showsUserLocation).toBe(true);
    expect(getCurrentCoordinates).not.toHaveBeenCalled();
  });

  test('without permission the user is not shown and a hint explains how to enable it', async () => {
    await renderScreen();
    await openMap();

    expect(mapProps.showsUserLocation).toBe(false);
    expect(screen.getByText(/Tap "Nearest to you"/)).toBeTruthy();
  });

  test('"Nearest to you" works in Map view and then shows the user', async () => {
    getCurrentCoordinates.mockResolvedValue(ok({ latitude: 30.1, longitude: 31.64, accuracy: 5 }));
    await renderScreen();
    await openMap();

    await fireEvent.press(screen.getByText('Nearest to you'));
    await flush();
    expect(mapProps.showsUserLocation).toBe(true);
    expect(screen.getAllByTestId(/^marker-/)).toHaveLength(4);
  });

  test('a denied permission keeps the map usable and shows the message', async () => {
    getCurrentCoordinates.mockResolvedValue(fail(ERROR_CODES.LOCATION_PERMISSION_DENIED));
    await renderScreen();
    await openMap();

    await fireEvent.press(screen.getByText('Nearest to you'));
    await flush();
    expect(screen.getByText(/Location permission was denied/)).toBeTruthy();
    expect(mapProps.showsUserLocation).toBe(false);
    expect(screen.getByTestId('fake-map')).toBeTruthy();
  });
});

test('without a Maps key, Map view explains it and List view keeps working', async () => {
  isGoogleMapsConfigured.mockReturnValue(false);
  await renderScreen();
  await openMap();

  expect(screen.getByText('Map not available')).toBeTruthy();
  expect(screen.queryByTestId('fake-map')).toBeNull();

  await fireEvent.press(screen.getByText('List'));
  expect(screen.getByText('Cairo Koshary House')).toBeTruthy();
});
