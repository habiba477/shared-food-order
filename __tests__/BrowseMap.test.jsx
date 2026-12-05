
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { providers } from '../src/data/mockData';
import { resetDataSource, setDataSource } from '../src/repositories/restaurantRepository';
import BrowseRestaurantsScreen from '../src/screens/BrowseRestaurantsScreen';
import { getCurrentCoordinates } from '../src/services/locationService';
import { ERROR_CODES, fail, ok } from '../src/utils/errors';

jest.mock('../src/services/locationService', () => ({
  getCurrentCoordinates: jest.fn(),
}));

let mockMapProps;

jest.mock('../src/components/OpenStreetMapView', () => ({
  __esModule: true,
  default: function FakeOpenStreetMapView(props) {
    mockMapProps = props;
    const React = require('react');
    const { Pressable, Text, View } = require('react-native');

    React.useEffect(() => {
      props.onLoad?.();
    }, []);

    return (
      <View testID="fake-osm-map">
        {props.markers.map((marker) => (
          <Pressable
            key={marker.id}
            testID={`marker-${marker.title}`}
            onPress={() => props.onMarkerPress?.(marker.id)}
          >
            <Text>{marker.title}</Text>
          </Pressable>
        ))}

        <Pressable
          testID="map-background"
          onPress={props.onMapPress}
        />
      </View>
    );
  },
}));

const SEARCH = 'Search restaurants or cuisines';

async function flush() {
  await act(async () => {});
}

async function advance(ms) {
  await act(async () => {
    jest.advanceTimersByTime(ms);
  });
}

async function renderScreen() {
  setDataSource({
    fetchProviders: async () => providers,
  });

  const onProviderPress = jest.fn();

  await render(
    <BrowseRestaurantsScreen
      onBack={jest.fn()}
      onProviderPress={onProviderPress}
    />
  );

  await flush();

  return { onProviderPress };
}

async function openMap() {
  await fireEvent.press(screen.getByText('Map'));
  await flush();
}

beforeEach(() => {
  jest.useFakeTimers();
  mockMapProps = undefined;

  getCurrentCoordinates.mockReset();

  getCurrentCoordinates.mockResolvedValue(
    fail(ERROR_CODES.LOCATION_PERMISSION_DENIED)
  );
});

afterEach(() => {
  jest.useRealTimers();
  resetDataSource();
});

test('opens in List view; the Map toggle shows markers and List brings the list back', async () => {
  await renderScreen();

  expect(screen.queryByTestId('fake-osm-map')).toBeNull();
  expect(screen.getByText('Cairo Koshary House')).toBeTruthy();

  await openMap();

  expect(screen.getByTestId('fake-osm-map')).toBeTruthy();
  expect(screen.getAllByTestId(/^marker-/)).toHaveLength(4);
  expect(screen.getByText('7 restaurants')).toBeTruthy();

  await fireEvent.press(screen.getByText('List'));

  expect(screen.queryByTestId('fake-osm-map')).toBeNull();
  expect(screen.getByText('Cairo Koshary House')).toBeTruthy();
});

test('the map respects the current search and cuisine filters', async () => {
  await renderScreen();
  await openMap();

  await fireEvent.changeText(
    screen.getByPlaceholderText(SEARCH),
    'grill'
  );

  await advance(300);

  expect(screen.getAllByTestId(/^marker-/)).toHaveLength(1);
  expect(screen.getByTestId('marker-Nile Grill')).toBeTruthy();
  expect(screen.getByText('1 restaurant')).toBeTruthy();

  await fireEvent.changeText(
    screen.getByPlaceholderText(SEARCH),
    ''
  );

  await flush();

  await fireEvent.press(screen.getByText('Italian'));
  await flush();

  expect(screen.getAllByTestId(/^marker-/)).toHaveLength(1);
  expect(screen.getByTestId('marker-Pasta Corner')).toBeTruthy();
});

test('no matches in Map view shows the usual empty state instead of an empty map', async () => {
  await renderScreen();
  await openMap();

  await fireEvent.changeText(
    screen.getByPlaceholderText(SEARCH),
    'zzzz'
  );

  await advance(300);

  expect(screen.getByText('No restaurants found')).toBeTruthy();
  expect(screen.queryByTestId('fake-osm-map')).toBeNull();
});

test('selecting a marker and tapping the restaurant still navigates to its details', async () => {
  const { onProviderPress } = await renderScreen();

  await openMap();

  await fireEvent.press(
    screen.getByTestId('marker-Nile Grill, Burger Yard')
  );

  await fireEvent.press(screen.getByText('Nile Grill'));

  expect(onProviderPress).toHaveBeenCalledWith('p2');
});

describe('user location on the map', () => {
  test('opening the map retrieves coordinates and displays the user', async () => {
    const coordinates = {
      latitude: 30.1,
      longitude: 31.64,
      accuracy: 5,
    };

    getCurrentCoordinates.mockResolvedValue(ok(coordinates));

    await renderScreen();
    await openMap();

    expect(getCurrentCoordinates).toHaveBeenCalledTimes(1);
    expect(mockMapProps.userLocation).toEqual(coordinates);
  });

  test('denied permission keeps the map usable and shows an error', async () => {
    getCurrentCoordinates.mockResolvedValue(
      fail(ERROR_CODES.LOCATION_PERMISSION_DENIED)
    );

    await renderScreen();
    await openMap();

    expect(getCurrentCoordinates).toHaveBeenCalledTimes(1);
    expect(mockMapProps.userLocation).toBeNull();

    expect(
      screen.getByText(/Location permission was denied/)
    ).toBeTruthy();

    expect(
      screen.getByText(/Your current location will appear here/)
    ).toBeTruthy();

    expect(screen.getByTestId('fake-osm-map')).toBeTruthy();
  });

  test('Nearest to you uses the location already acquired when Map opened', async () => {
    const coordinates = {
      latitude: 30.1,
      longitude: 31.64,
      accuracy: 5,
    };

    getCurrentCoordinates.mockResolvedValue(ok(coordinates));

    await renderScreen();
    await openMap();

    await fireEvent.press(screen.getByText('Nearest to you'));
    await flush();

    expect(getCurrentCoordinates).toHaveBeenCalledTimes(1);
    expect(mockMapProps.userLocation).toEqual(coordinates);

    // The 15 km Nearest filter leaves two distinct restaurant locations.
    expect(screen.getAllByTestId(/^marker-/)).toHaveLength(2);
    expect(screen.getByTestId('marker-Nile Grill, Burger Yard')).toBeTruthy();
    expect(
      screen.getByTestId('marker-Falafel Express, Green Bowl')
    ).toBeTruthy();
  });
});

test('OpenStreetMap map is available without a Google Maps key', async () => {
  await renderScreen();
  await openMap();

  expect(screen.getByTestId('fake-osm-map')).toBeTruthy();
  expect(screen.queryByText('Map not available')).toBeNull();
});
