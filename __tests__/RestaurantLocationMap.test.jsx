// Pure View for the small map on Restaurant Details, plus the ViewModel state that feeds it.
// A FAKE map module is used: this verifies our logic, NOT that Google Maps renders on a device.
import { render, renderHook, screen, waitFor } from '@testing-library/react-native';
import { forwardRef } from 'react';
import { Pressable, View } from 'react-native';
import RestaurantLocationMap from '../src/components/RestaurantLocationMap';
import { providers } from '../src/data/mockData';
import { createMockDataSource } from '../src/data/mockDataSource';
import { resetDataSource, setDataSource } from '../src/repositories/restaurantRepository';
import { isGoogleMapsConfigured, loadMapsModule } from '../src/services/mapsConfig';
import useRestaurantDetailsViewModel from '../src/viewmodels/useRestaurantDetailsViewModel';

jest.mock('../src/services/mapsConfig', () => ({
  isGoogleMapsConfigured: jest.fn(),
  loadMapsModule: jest.fn(),
}));

let mapProps;
const fakeMaps = {
  __esModule: true,
  default: forwardRef(function FakeMapView(props, _ref) {
    mapProps = props;
    return <View testID="fake-map">{props.children}</View>;
  }),
  Marker: ({ title }) => <Pressable testID={`marker-${title}`} />,
  PROVIDER_GOOGLE: 'google',
};
const coordinate = { latitude: 30.01, longitude: 31.49 };

describe('RestaurantLocationMap (View)', () => {
  test('renders a read-only Google map with one marker at the given coordinate', async () => {
    await render(<RestaurantLocationMap maps={fakeMaps} coordinate={coordinate} title="Cairo Koshary House" />);
    expect(screen.getByTestId('fake-map')).toBeTruthy();
    expect(screen.getByTestId('marker-Cairo Koshary House')).toBeTruthy();
    expect(mapProps.provider).toBe('google');
    expect(mapProps.initialRegion).toMatchObject(coordinate);
    expect(mapProps.scrollEnabled).toBe(false);
    expect(mapProps.zoomEnabled).toBe(false);
  });

  test('renders nothing without a maps module or without a coordinate', async () => {
    const a = await render(<RestaurantLocationMap maps={null} coordinate={coordinate} title="x" />);
    expect(a.toJSON()).toBeNull();
    const b = await render(<RestaurantLocationMap maps={fakeMaps} coordinate={null} title="x" />);
    expect(b.toJSON()).toBeNull();
  });

  test('shows the approximate-location note only for approximate positions', async () => {
    await render(<RestaurantLocationMap maps={fakeMaps} coordinate={coordinate} title="x" approximate />);
    expect(screen.getByText(/Approximate area location/)).toBeTruthy();
  });

  test('no approximate note for exact positions', async () => {
    await render(<RestaurantLocationMap maps={fakeMaps} coordinate={coordinate} title="x" />);
    expect(screen.queryByText(/Approximate area location/)).toBeNull();
  });
});

describe('useRestaurantDetailsViewModel locationMap state', () => {
  beforeEach(() => {
    setDataSource(createMockDataSource({ latencyMs: 0 }));
    isGoogleMapsConfigured.mockReturnValue(true);
    loadMapsModule.mockReturnValue(fakeMaps);
  });
  afterEach(() => resetDataSource());

  const load = async (id) => {
    const view = await renderHook(() => useRestaurantDetailsViewModel({ providerId: id }));
    await waitFor(() => expect(view.result.current.state.status).toBe('ready'));
    return view.result.current.state;
  };

  test('provides the map data when maps are configured and the restaurant has coordinates', async () => {
    const state = await load('p1');
    expect(state.locationMap).toEqual({
      mapsModule: fakeMaps,
      coordinate,
      title: providers[0].name,
      approximate: true,
    });
  });

  test('is null when the Maps key is not configured', async () => {
    isGoogleMapsConfigured.mockReturnValue(false);
    expect((await load('p1')).locationMap).toBeNull();
  });

  test('is null when the native maps module is unavailable', async () => {
    loadMapsModule.mockReturnValue(null);
    expect((await load('p1')).locationMap).toBeNull();
  });

  test('is null while loading', async () => {
    const view = await renderHook(() => useRestaurantDetailsViewModel({ providerId: 'p1' }));
    expect(view.result.current.state.locationMap).toBeNull();
    await waitFor(() => expect(view.result.current.state.status).toBe('ready'));
  });

  test('is null when the restaurant has no valid coordinates', async () => {
    const { latitude, longitude, ...noCoords } = providers[0];
    setDataSource({
      fetchProviders: async () => [noCoords],
      fetchProviderById: async () => noCoords,
      fetchMenuItems: async () => [],
    });
    expect((await load('p1')).locationMap).toBeNull();
  });
});
