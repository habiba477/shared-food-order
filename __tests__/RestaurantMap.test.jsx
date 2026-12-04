// RestaurantMap as a PURE VIEW (MVVM Stage 4): everything arrives through props.
// Rewritten from the Phase 2 version (14 tests). Every behaviour is still covered:
//   - selection used to be internal state; now the View is checked to CALL onSelectGroup /
//     onClearSelection and to RENDER the selectedGroup it is given (the state lives in the ViewModel);
//   - "no key" and "native module missing" both mean `maps={null}` for the View. The difference
//     between the two causes is tested where it now lives (useBrowseRestaurantsViewModel tests).
// A FAKE map module is used: this verifies our logic, NOT that Google Maps renders on a device.
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { forwardRef, useImperativeHandle } from 'react';
import { Pressable, View } from 'react-native';
import RestaurantMap from '../src/components/RestaurantMap';
import { providers } from '../src/data/mockData';
import { MAP_LOAD_TIMEOUT_MS } from '../src/hooks/useMapLoadState';
import { getDistanceLabel, groupByLocation } from '../src/utils/geo';

let mapProps;
let fitToCoordinates;

function makeFakeMaps() {
  const FakeMapView = forwardRef(function FakeMapView(props, ref) {
    mapProps = props;
    useImperativeHandle(ref, () => ({ fitToCoordinates }));
    return <View testID="fake-map">{props.children}</View>;
  });
  const FakeMarker = ({ title, onPress }) => <Pressable testID={`marker-${title}`} onPress={onPress} />;
  return { __esModule: true, default: FakeMapView, Marker: FakeMarker, PROVIDER_GOOGLE: 'google' };
}

// Builds the same group shape the ViewModel hands to the View.
function toGroups(list) {
  const { groups, withoutCoordinates } = groupByLocation(list);
  return {
    groups: groups.map((group) => ({
      key: group.key,
      coordinate: group.coordinate,
      title: group.providers.map((p) => p.name).join(', '),
      restaurants: group.providers.map((restaurant) => ({ restaurant, distanceLabel: getDistanceLabel(restaurant) })),
    })),
    unmappedRestaurants: withoutCoordinates.map((p) => p.name),
  };
}

async function renderMap(props = {}, list = providers) {
  const handlers = { onSelectGroup: jest.fn(), onClearSelection: jest.fn(), onProviderPress: jest.fn() };
  const { groups, unmappedRestaurants } = toGroups(list);
  await render(
    <RestaurantMap
      maps={makeFakeMaps()}
      groups={groups}
      unmappedRestaurants={unmappedRestaurants}
      hasApproximateLocations
      {...handlers}
      {...props}
    />
  );
  return { ...handlers, groups };
}

beforeEach(() => {
  jest.useFakeTimers();
  fitToCoordinates = jest.fn();
  mapProps = undefined;
});
afterEach(() => jest.useRealTimers());

describe('availability', () => {
  test('when maps are unavailable the map is replaced by a friendly message (no crash)', async () => {
    await renderMap({ maps: null });

    expect(screen.getByText('Map not available')).toBeTruthy();
    expect(screen.getByText(/still browse restaurants in List view/)).toBeTruthy();
    expect(screen.queryByTestId('fake-map')).toBeNull();
    expect(screen.queryByText('Loading map…')).toBeNull(); // no timer / spinner for a map that is not rendered
  });
});

describe('markers and selection', () => {
  test('one marker per group, using the Google provider', async () => {
    await renderMap();

    expect(mapProps.provider).toBe('google');
    expect(screen.getAllByTestId(/^marker-/)).toHaveLength(4);
    expect(screen.getByTestId('marker-Nile Grill, Burger Yard')).toBeTruthy();
    expect(screen.getByTestId('marker-Cairo Koshary House, Sushi Garden')).toBeTruthy();
  });

  test('fits the map to the markers (and the user, when known) once the map is ready', async () => {
    await renderMap({ userLocation: { latitude: 31, longitude: 30 } });
    await act(async () => mapProps.onMapReady());

    expect(fitToCoordinates).toHaveBeenCalledTimes(1);
    expect(fitToCoordinates.mock.calls[0][0]).toHaveLength(5); // 4 locations + the user
  });

  test('pressing a marker reports its group key to the ViewModel', async () => {
    const { onSelectGroup } = await renderMap();

    await fireEvent.press(screen.getByTestId('marker-Nile Grill, Burger Yard'));
    expect(onSelectGroup).toHaveBeenCalledTimes(1);
    expect(onSelectGroup).toHaveBeenCalledWith('30.1,31.64');
  });

  test('renders the selected group with the approximate-location note; a card opens details', async () => {
    const { groups, onProviderPress } = await (async () => {
      const handlers = { onSelectGroup: jest.fn(), onClearSelection: jest.fn(), onProviderPress: jest.fn() };
      const { groups: g, unmappedRestaurants } = toGroups(providers);
      const madinaty = g.find((group) => group.key === '30.1,31.64');
      await render(
        <RestaurantMap maps={makeFakeMaps()} groups={g} unmappedRestaurants={unmappedRestaurants}
          selectedGroup={madinaty} hasApproximateLocations {...handlers} />
      );
      return { groups: g, ...handlers };
    })();

    expect(groups).toHaveLength(4);
    expect(screen.getByText(/Approximate area location \(demo data\)/)).toBeTruthy();
    expect(screen.getByText('Nile Grill')).toBeTruthy();
    expect(screen.getByText('Burger Yard')).toBeTruthy();
    expect(screen.queryByText('Green Bowl')).toBeNull();

    await fireEvent.press(screen.getByText('Burger Yard'));
    expect(onProviderPress).toHaveBeenCalledWith('p5');
  });

  test('no panel and no note while nothing is selected', async () => {
    await renderMap();
    expect(screen.queryByText(/Approximate area location/)).toBeNull();
  });

  test('the approximate note is shown only when the locations are approximate', async () => {
    const { groups } = toGroups(providers);
    await render(
      <RestaurantMap maps={makeFakeMaps()} groups={groups} selectedGroup={groups[0]}
        hasApproximateLocations={false} onProviderPress={jest.fn()} />
    );
    expect(screen.getByText(groups[0].restaurants[0].restaurant.name)).toBeTruthy();
    expect(screen.queryByText(/Approximate area location/)).toBeNull();
  });

  test('tapping the empty map asks the ViewModel to clear the selection', async () => {
    const { onClearSelection } = await renderMap();

    await act(async () => mapProps.onPress());
    expect(onClearSelection).toHaveBeenCalledTimes(1);
  });

  test('selected restaurants show their distance label', async () => {
    const withDistance = providers.map((p) => ({ ...p, distanceKm: p.providerId === 'p2' ? 3.24 : 10 }));
    const { groups, unmappedRestaurants } = toGroups(withDistance);
    const madinaty = groups.find((group) => group.key === '30.1,31.64');
    await render(
      <RestaurantMap maps={makeFakeMaps()} groups={groups} unmappedRestaurants={unmappedRestaurants}
        selectedGroup={madinaty} hasApproximateLocations onProviderPress={jest.fn()} />
    );

    expect(screen.getByText(/~3\.2 km/)).toBeTruthy();
  });
});

describe('restaurants without coordinates', () => {
  test('are listed in a notice and not drawn on the map', async () => {
    const data = [
      ...providers.filter((p) => p.providerId === 'p2'),
      { ...providers[0], providerId: 'x1', name: 'Ghost Kitchen', latitude: undefined, longitude: undefined },
    ];
    await renderMap({}, data);

    expect(screen.getAllByTestId(/^marker-/)).toHaveLength(1);
    expect(screen.getByText(/1 restaurant has no map location \(Ghost Kitchen\)/)).toBeTruthy();
  });

  test('if none has coordinates, an explanatory empty state replaces the map', async () => {
    const data = providers.map((p) => ({ ...p, latitude: undefined, longitude: undefined }));
    await renderMap({}, data);

    expect(screen.getByText('No restaurants to show on the map')).toBeTruthy();
    expect(screen.queryByTestId('fake-map')).toBeNull();
    expect(screen.getByText(/7 restaurants have no map location/)).toBeTruthy();
  });
});

describe('user location', () => {
  test('without permission the blue dot is off and a hint is shown', async () => {
    await renderMap({ showUserLocation: false });
    expect(mapProps.showsUserLocation).toBe(false);
    expect(screen.getByText(/Tap "Nearest to you"/)).toBeTruthy();
  });

  test('with permission the map shows the user and hides the hint', async () => {
    await renderMap({ showUserLocation: true });
    expect(mapProps.showsUserLocation).toBe(true);
    expect(mapProps.showsMyLocationButton).toBe(true);
    expect(screen.queryByText(/Tap "Nearest to you"/)).toBeNull();
  });
});

describe('loading and API errors', () => {
  test('shows "Loading map…" until the map tiles have loaded', async () => {
    await renderMap();
    expect(screen.getByText('Loading map…')).toBeTruthy();

    await act(async () => mapProps.onMapLoaded());
    expect(screen.queryByText('Loading map…')).toBeNull();
  });

  test('a loaded map is not turned into an error by the timeout', async () => {
    await renderMap();
    await act(async () => mapProps.onMapLoaded());
    await act(async () => jest.advanceTimersByTime(MAP_LOAD_TIMEOUT_MS + 1000));

    expect(screen.queryByText('The map could not be loaded')).toBeNull();
    expect(screen.getByTestId('fake-map')).toBeTruthy();
  });

  test('a map that never loads (bad key / no internet) shows an error with Retry, and Retry works', async () => {
    const { onClearSelection } = await renderMap();
    await act(async () => jest.advanceTimersByTime(MAP_LOAD_TIMEOUT_MS + 1));

    expect(screen.getByText('The map could not be loaded')).toBeTruthy();
    expect(screen.queryByTestId('fake-map')).toBeNull();

    await fireEvent.press(screen.getByText('Try again'));
    expect(onClearSelection).toHaveBeenCalledTimes(1); // retry also clears the selection
    expect(screen.getByTestId('fake-map')).toBeTruthy();
    expect(screen.getByText('Loading map…')).toBeTruthy();

    await act(async () => mapProps.onMapLoaded());
    expect(screen.queryByText('Loading map…')).toBeNull();
    expect(screen.queryByText('The map could not be loaded')).toBeNull();
  });

  test('the error panel hides the selection panel', async () => {
    const { groups, unmappedRestaurants } = toGroups(providers);
    await render(
      <RestaurantMap maps={makeFakeMaps()} groups={groups} unmappedRestaurants={unmappedRestaurants}
        selectedGroup={groups[0]} hasApproximateLocations onClearSelection={jest.fn()} onProviderPress={jest.fn()} />
    );
    expect(screen.getByText(/Approximate area location/)).toBeTruthy();

    await act(async () => jest.advanceTimersByTime(MAP_LOAD_TIMEOUT_MS + 1));
    expect(screen.getByText('The map could not be loaded')).toBeTruthy();
    expect(screen.queryByText(/Approximate area location/)).toBeNull();
  });
});
