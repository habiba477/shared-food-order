
import { fireEvent, render } from '@testing-library/react-native';

import RestaurantMap from '../src/components/RestaurantMap';
import { providers } from '../src/data/mockData';
import { getDistanceLabel, groupByLocation } from '../src/utils/geo';

jest.mock('../src/components/OpenStreetMapView', () => ({
  __esModule: true,
  default: function FakeOpenStreetMapView(props) {
    const { Pressable, Text, View } = require('react-native');

    return (
      <View testID="osm-map">
        <Text testID="map-center">
          {JSON.stringify(props.center)}
        </Text>

        <Text testID="map-user-location">
          {JSON.stringify(props.userLocation ?? null)}
        </Text>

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

function groupsFor(list = providers) {
  const { groups, withoutCoordinates } = groupByLocation(list);

  return {
    groups: groups.map((group) => ({
      key: group.key,
      coordinate: group.coordinate,
      title: group.providers.map((provider) => provider.name).join(', '),
      restaurants: group.providers.map((restaurant) => ({
        restaurant,
        distanceLabel: getDistanceLabel(restaurant),
      })),
    })),

    unmappedRestaurants: withoutCoordinates.map(
      (provider) => provider.name
    ),
  };
}

async function renderMap(props = {}, list = providers) {
  const handlers = {
    onSelectGroup: jest.fn(),
    onClearSelection: jest.fn(),
    onProviderPress: jest.fn(),
  };

  const data = groupsFor(list);

  const rendered = await render(
    <RestaurantMap
      mapAvailable
      groups={data.groups}
      unmappedRestaurants={data.unmappedRestaurants}
      {...handlers}
      {...props}
    />
  );

  return {
    handlers,
    data,
    rendered,
  };
}

test('renders OSM markers for distinct provider groups', async () => {
  const { rendered } = await renderMap();

  expect(rendered.getByTestId('osm-map')).toBeTruthy();

  expect(
    rendered.getByTestId('marker-Nile Grill, Burger Yard')
  ).toBeTruthy();

  expect(
    rendered.getByTestId('marker-Cairo Koshary House, Sushi Garden')
  ).toBeTruthy();

  const center = JSON.parse(
    rendered.getByTestId('map-center').props.children
  );

  expect(center).toHaveProperty('latitude');
});

test('marker selection and map background taps are sent to ViewModel callbacks', async () => {
  const { rendered, handlers } = await renderMap();

  await fireEvent.press(
    rendered.getByTestId('marker-Nile Grill, Burger Yard')
  );

  expect(
    handlers.onSelectGroup
  ).toHaveBeenCalledWith('30.1,31.64');

  await fireEvent.press(
    rendered.getByTestId('map-background')
  );

  expect(
    handlers.onClearSelection
  ).toHaveBeenCalledTimes(1);
});

test('selected group renders its cards and approximate-location notice', async () => {
  const data = groupsFor();

  const selectedGroup = data.groups.find(
    (group) => group.key === '30.1,31.64'
  );

  const onProviderPress = jest.fn();

  const rendered = await render(
    <RestaurantMap
      mapAvailable
      groups={data.groups}
      unmappedRestaurants={data.unmappedRestaurants}
      selectedGroup={selectedGroup}
      hasApproximateLocations
      onProviderPress={onProviderPress}
    />
  );

  expect(
    rendered.getByText(/Approximate area location/)
  ).toBeTruthy();

  expect(
    rendered.getByText('Nile Grill')
  ).toBeTruthy();

  await fireEvent.press(
    rendered.getByText('Burger Yard')
  );

  expect(onProviderPress).toHaveBeenCalledWith('p5');
});

test('shows missing-coordinate notice and empty-state when no locations exist', async () => {
  const { rendered } = await renderMap({}, []);

  expect(
    rendered.getByText('No restaurants to show on the map')
  ).toBeTruthy();

  expect(
    rendered.queryByTestId('osm-map')
  ).toBeNull();
});

test('passes user location into the map only when it should be shown', async () => {
  const coordinates = {
    latitude: 31,
    longitude: 30,
  };

  const { rendered } = await renderMap({
    userLocation: coordinates,
    showUserLocation: true,
  });

  const actualLocation = JSON.parse(
    rendered.getByTestId('map-user-location').props.children
  );

  expect(actualLocation).toEqual(coordinates);
});

test('does not pass user location when location display is disabled', async () => {
  const coordinates = {
    latitude: 31,
    longitude: 30,
  };

  const { rendered } = await renderMap({
    userLocation: coordinates,
    showUserLocation: false,
  });

  const actualLocation = JSON.parse(
    rendered.getByTestId('map-user-location').props.children
  );

  expect(actualLocation).toBeNull();
});
