import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import useAsyncData from '../hooks/useAsyncData';
import useDebouncedValue from '../hooks/useDebouncedValue';
import useUserLocation from '../hooks/useUserLocation';
import { fetchCuisines, fetchRestaurants } from '../repositories/restaurantRepository';
import { openAppSettings } from '../services/deviceSettings';
import { hasLocationPermission } from '../services/locationService';
import { isGoogleMapsConfigured, loadMapsModule } from '../services/mapsConfig';
import { ERROR_CODES, isRetryable } from '../utils/errors';
import { diag, round2 } from '../utils/diag'; // TEMP-DIAG
import { getDistanceLabel, groupByLocation, withDistances } from '../utils/geo';
import {
  MAX_SEARCH_LENGTH,
  normalizeSearchQuery,
  validateSearchQuery,
} from '../utils/validation';

// ViewModel for Browse Restaurants (UC1): search, cuisine filters, "Nearest to you" (GPS),
// and the List / Map views.
//
//   View --(actions)--> ViewModel --> Repository --> Data source
//   View <--(state)---  ViewModel --> Services (GPS permission/location, maps availability, settings)
//
// Knows nothing about React Native components or styling.
//
// `navigation` holds the callbacks the app already passes to the screen:
//   { onBack, onProviderPress(providerId) }

const SEARCH_DEBOUNCE_MS = 300;
const EMPTY_MAP = { groups: [], withoutCoordinates: [] };

export default function useBrowseRestaurantsViewModel({ initialCuisine = null, navigation = {} } = {}) {
  const { onBack, onProviderPress } = navigation;

  const [query, setQuery] = useState('');
  const [cuisine, setCuisine] = useState(initialCuisine);

  // Search text is validated as typed, but only sent to the repository after
  // the user pauses typing. If the text is invalid we keep the last valid query.
  const queryError = validateSearchQuery(query);
  const debouncedQuery = useDebouncedValue(query, SEARCH_DEBOUNCE_MS);
  const lastValidQuery = useRef('');
  if (!validateSearchQuery(debouncedQuery)) {
    lastValidQuery.current = normalizeSearchQuery(debouncedQuery);
  }
  const activeQuery = lastValidQuery.current;

  // Cuisine chips are optional: if they fail to load, the list still works.
  const { data: cuisineData } = useAsyncData(() => fetchCuisines(), []);
  const cuisines = cuisineData ?? [];

  // useAsyncData ignores stale responses, so an older search can never
  // overwrite the results of a newer one.
  const { data: results, error: latestError, loading, reload, isFor } = useAsyncData(
    () => fetchRestaurants({ query: activeQuery, cuisine }),
    [activeQuery, cuisine]
  );

  // The previous results are kept (dimmed) while a new search is loading, but an error that
  // belongs to the previous search/filter is never shown for the new one.
  const resultIsCurrent = isFor(activeQuery, cuisine);
  const error = resultIsCurrent ? latestError : null;

  // "Nearest to you": location is only read when the user taps the chip.
  const { location, locating, error: locationError, locate, clearError } = useUserLocation();
  const [nearest, setNearest] = useState(false);

  // Distances are recomputed only when the results or the user's location change.
  const displayed = useMemo(
    () => (results && nearest && location ? withDistances(results, location) : results),
    [results, nearest, location]
  );

  const handleNearestPress = async () => {
    diag('2 handleNearestPress entered', { locating, nearest }); // TEMP-DIAG
    if (locating) return;
    if (nearest) {
      setNearest(false);
      clearError();
      return;
    }
    const located = await locate();
    diag('3 locate() resolved in screen', { located }); // TEMP-DIAG
    if (located) {
      setNearest(true);
    }
  };

  // TEMP-DIAG: log every change of the values that drive the sorted list
  useEffect(() => {
    diag('R state', {
      nearest,
      locating,
      hasLocation: Boolean(location),
      user: location && { lat: round2(location.latitude), lng: round2(location.longitude) },
      locationError: locationError?.code ?? null,
      results: results?.length ?? null,
      firstThree: displayed?.slice(0, 3).map((p) => [p.providerId, p.distanceKm === undefined ? 'no-distanceKm' : round2(p.distanceKm)]),
    });
  }, [nearest, locating, location, locationError, results, displayed]);

  // List / Map views share the same search, cuisine filters and sorting.
  const [view, setView] = useState('list');
  const [selectedGroupKey, setSelectedGroupKey] = useState(null);
  const [permissionGranted, setPermissionGranted] = useState(false);

  // Checking permission status never prompts and never reads the position.
  useEffect(() => {
    if (view !== 'map') return undefined;
    let active = true;
    Promise.resolve()
      .then(() => hasLocationPermission())
      .then((granted) => active && setPermissionGranted(Boolean(granted)))
      .catch(() => active && setPermissionGranted(false));
    return () => {
      active = false;
    };
  }, [view, location]);

  // Map: one marker per distinct location. Restaurants sharing a point share a marker, and
  // restaurants without a valid point are reported separately (never drawn as if located).
  const mapsModule = loadMapsModule();
  const mapAvailable = isGoogleMapsConfigured() && Boolean(mapsModule);

  const { groups: rawGroups, withoutCoordinates } = useMemo(
    () => (view === 'map' && displayed ? groupByLocation(displayed) : EMPTY_MAP),
    [view, displayed]
  );
  const mapGroups = useMemo(
    () =>
      rawGroups.map((group) => ({
        key: group.key,
        coordinate: group.coordinate,
        title: group.providers.map((restaurant) => restaurant.name).join(', '),
        // Demo coordinates are approximate area centres, never exact venues.
        isApproximate: group.providers.some((restaurant) => restaurant.locationSource === 'demo-district'),
        restaurants: group.providers.map((restaurant) => ({
          restaurant,
          distanceLabel: getDistanceLabel(restaurant),
        })),
      })),
    [rawGroups]
  );
  const selectedGroup = mapGroups.find((group) => group.key === selectedGroupKey) ?? null;

  // A selection that no longer exists is dropped: the filters changed, or the map was closed
  // (in List view no groups are built, so the selected group vanishes).
  useEffect(() => {
    if (selectedGroupKey !== null && !selectedGroup) setSelectedGroupKey(null);
  }, [selectedGroupKey, selectedGroup]);

  const setViewMode = useCallback((mode) => setView(mode === 'map' ? 'map' : 'list'), []);

  const clearFilters = () => {
    setQuery('');
    setCuisine(null);
  };

  const status = error ? 'error' : results ? 'ready' : 'loading';
  const count = results?.length ?? 0;

  const locationAction = !locationError
    ? null
    : locationError.code === ERROR_CODES.LOCATION_PERMISSION_BLOCKED
      ? 'openSettings'
      : isRetryable(locationError)
        ? 'retry'
        : null;

  return {
    state: {
      // search and filters
      query,
      queryError,
      maxQueryLength: MAX_SEARCH_LENGTH,
      cuisine,
      cuisines,
      hasFilters: query.trim().length > 0 || cuisine !== null,

      // restaurants
      status, // 'loading' | 'ready' | 'error'
      error,
      canRetry: Boolean(error) && isRetryable(error),
      count,
      isRefreshing: Boolean(results) && (loading || !resultIsCurrent),
      rows: (displayed ?? []).map((restaurant) => ({
        restaurant,
        distanceLabel: getDistanceLabel(restaurant),
      })),

      // nearest (GPS)
      nearest,
      locating,
      locationError,
      locationAction, // 'openSettings' | 'retry' | null

      // list / map
      viewMode: view,
      showMap: view === 'map' && count > 0,
      map: {
        available: mapAvailable,
        mapsModule: mapAvailable ? mapsModule : null,
        groups: mapGroups,
        unmappedRestaurants: withoutCoordinates.map((restaurant) => restaurant.name),
        selectedGroup,
        hasApproximateLocations: mapGroups.some((group) => group.isApproximate),
        userLocation: location,
        showUserLocation: permissionGranted || Boolean(location),
      },
    },
    actions: {
      setQuery,
      selectCuisine: (name) => setCuisine(name ?? null),
      clearFilters,
      retry: reload,
      toggleNearest: () => {
        diag('1 chip onPress FIRED'); // TEMP-DIAG
        handleNearestPress();
      },
      retryLocation: () => {
        handleNearestPress();
      },
      openLocationSettings: () => {
        try {
          Promise.resolve(openAppSettings()).catch(() => {});
        } catch {
          // opening Settings is best effort; nothing to show if the platform refuses
        }
      },
      setViewMode,
      selectMapGroup: (key) => setSelectedGroupKey(key),
      clearMapSelection: () => setSelectedGroupKey(null),
      openRestaurant: (providerId) => onProviderPress?.(providerId),
      goBack: () => onBack?.(),
    },
  };
}
