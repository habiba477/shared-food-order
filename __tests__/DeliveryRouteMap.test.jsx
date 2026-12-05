import { render } from '@testing-library/react-native';
import DeliveryRouteMap from '../src/components/DeliveryRouteMap';

let mockMapProps;

jest.mock('../src/components/OpenStreetMapView', () => ({
  __esModule: true,
  default: function FakeOpenStreetMapView(props) {
    mockMapProps = props;
    const React = require('react');
    const { View } = require('react-native');
    return <View testID="delivery-osm-map" />;
  },
}));

const restaurant = {
  name: 'Test Restaurant',
  latitude: 30.01,
  longitude: 31.49,
};

const address = {
  latitude: 30.12,
  longitude: 31.61,
};

const roadCoordinates = [
  { latitude: 30.01, longitude: 31.49 },
  { latitude: 30.04, longitude: 31.52 },
  { latitude: 30.12, longitude: 31.61 },
];

beforeEach(() => {
  mockMapProps = undefined;
});

test('passes the returned road geometry to the map using a blue route', async () => {
  await render(
    <DeliveryRouteMap
      restaurant={restaurant}
      address={address}
      route={{
        status: 'success',
        coordinates: roadCoordinates,
        distanceMeters: 2500,
        durationSeconds: 420,
      }}
    />,
  );

  expect(mockMapProps.routeCoordinates).toEqual(roadCoordinates);
  expect(mockMapProps.routeColor).toBe('#2563eb');
  expect(mockMapProps.markers).toHaveLength(2);
});

test('does not draw a straight line when road routing fails', async () => {
  const { getByText } = await render(
    <DeliveryRouteMap
      restaurant={restaurant}
      address={address}
      route={{
        status: 'error',
        coordinates: [],
        error: 'The road-routing service is temporarily unavailable.',
      }}
    />,
  );

  expect(mockMapProps.routeCoordinates).toEqual([]);
  expect(getByText(/Road route unavailable/)).toBeTruthy();
  expect(getByText(/temporarily unavailable/)).toBeTruthy();
});

test('keeps coordinate validation and shows a fallback when both pins are missing', async () => {
  const { getByText, queryByTestId } = await render(
    <DeliveryRouteMap
      restaurant={{ latitude: null, longitude: 31.49 }}
      address={{ latitude: '', longitude: '' }}
      route={{ status: 'success', coordinates: roadCoordinates }}
    />,
  );

  expect(getByText(/map pin is not available/)).toBeTruthy();
  expect(queryByTestId('delivery-osm-map')).toBeNull();
});
