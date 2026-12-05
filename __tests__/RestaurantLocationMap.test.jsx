
import {
  render,
  renderHook,
  screen,
  waitFor,
} from '@testing-library/react-native';

import RestaurantLocationMap from '../src/components/RestaurantLocationMap';
import { providers } from '../src/data/mockData';
import { createMockDataSource } from '../src/data/mockDataSource';
import {
  resetDataSource,
  setDataSource,
} from '../src/repositories/restaurantRepository';
import useRestaurantDetailsViewModel from '../src/viewmodels/useRestaurantDetailsViewModel';

jest.mock('../src/components/OpenStreetMapView', () => ({
  __esModule: true,
  default: function FakeOpenStreetMapView({
    center,
    markers,
    interactive,
  }) {
    const { Text, View } = require('react-native');

    return (
      <View testID="osm-map">
        <Text>{markers[0]?.title}</Text>
        <Text>
          {`${center.latitude},${center.longitude},${interactive}`}
        </Text>
      </View>
    );
  },
}));

const coordinate = {
  latitude: 30.01,
  longitude: 31.49,
};

describe('RestaurantLocationMap (View)', () => {
  test('renders a noninteractive OSM map with one restaurant marker', async () => {
    await render(
      <RestaurantLocationMap
        mapAvailable
        coordinate={coordinate}
        title="Cairo Koshary House"
      />
    );

    expect(screen.getByTestId('osm-map')).toBeTruthy();

    expect(
      screen.getByText('Cairo Koshary House')
    ).toBeTruthy();

    expect(
      screen.getByText('30.01,31.49,false')
    ).toBeTruthy();
  });

  test('renders nothing when map is unavailable or coordinates are missing', async () => {
    const first = await render(
      <RestaurantLocationMap
        mapAvailable={false}
        coordinate={coordinate}
        title="x"
      />
    );

    expect(first.toJSON()).toBeNull();

    const second = await render(
      <RestaurantLocationMap
        mapAvailable
        coordinate={null}
        title="x"
      />
    );

    expect(second.toJSON()).toBeNull();
  });

  test('shows approximate note only for approximate positions', async () => {
    await render(
      <RestaurantLocationMap
        mapAvailable
        coordinate={coordinate}
        title="x"
        approximate
      />
    );

    expect(
      screen.getByText(/Approximate area location/)
    ).toBeTruthy();
  });

  test('does not show approximate note for verified positions', async () => {
    await render(
      <RestaurantLocationMap
        mapAvailable
        coordinate={coordinate}
        title="x"
        approximate={false}
      />
    );

    expect(
      screen.queryByText(/Approximate area location/)
    ).toBeNull();
  });
});

describe('useRestaurantDetailsViewModel locationMap state', () => {
  beforeEach(() => {
    setDataSource(createMockDataSource({ latencyMs: 0 }));
  });

  afterEach(() => {
    resetDataSource();
  });

  const load = async (id) => {
    const view = await renderHook(() =>
      useRestaurantDetailsViewModel({
        providerId: id,
      })
    );

    await waitFor(() =>
      expect(view.result.current.state.status).toBe('ready')
    );

    return view.result.current.state;
  };

  test('provides map data when restaurant coordinates are valid', async () => {
    const state = await load('p1');

    expect(state.locationMap).toEqual({
      mapAvailable: true,
      coordinate,
      title: providers[0].name,
      approximate: true,
    });
  });

  test('is null while loading and when restaurant has no valid coordinates', async () => {
    const view = await renderHook(() =>
      useRestaurantDetailsViewModel({
        providerId: 'p1',
      })
    );

    expect(view.result.current.state.locationMap).toBeNull();

    await waitFor(() =>
      expect(view.result.current.state.status).toBe('ready')
    );

    const {
      latitude,
      longitude,
      ...noCoords
    } = providers[0];

    setDataSource({
      fetchProviders: async () => [noCoords],
      fetchProviderById: async () => noCoords,
      fetchMenuItems: async () => [],
    });

    expect(
      (await load('p1')).locationMap
    ).toBeNull();
  });
});
