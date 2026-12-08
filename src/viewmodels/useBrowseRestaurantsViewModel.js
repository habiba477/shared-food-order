
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import useAsyncData from '../hooks/useAsyncData';
import useDebouncedValue from '../hooks/useDebouncedValue';
import useUserLocation from '../hooks/useUserLocation';
import { fetchCuisines, fetchRestaurants } from '../repositories/restaurantRepository';
import { openAppSettings } from '../services/deviceSettings';
import { ERROR_CODES, isRetryable } from '../utils/errors';
import {
  filterWithinDistance,
  getDistanceLabel,
  groupByLocation,
  MAX_NEAREST_DISTANCE_KM,
  withDistances,
} from '../utils/geo';
import {
  MAX_SEARCH_LENGTH,
  normalizeSearchQuery,
  validateSearchQuery,
} from '../utils/validation';

const SEARCH_DEBOUNCE_MS = 300;
const EMPTY_MAP = { groups: [], withoutCoordinates: [] };

export default function useBrowseRestaurantsViewModel({
  initialCuisine = null,
  navigation = {},
} = {}) {
  const { onBack, onProviderPress } = navigation;

  const [query, setQuery] = useState('');
  const [cuisine, setCuisine] = useState(initialCuisine);

  const queryError = validateSearchQuery(query);
  const debouncedQuery = useDebouncedValue(query, SEARCH_DEBOUNCE_MS);
  const lastValidQuery = useRef('');

  if (!validateSearchQuery(debouncedQuery)) {
    lastValidQuery.current = normalizeSearchQuery(debouncedQuery);
  }

  const activeQuery = lastValidQuery.current;

  const { data: cuisineData } = useAsyncData(() => fetchCuisines(), []);
  const cuisines = cuisineData ?? [];

  const {
    data: results,
    error: latestError,
    loading,
    reload,
    isFor,
  } = useAsyncData(
    () => fetchRestaurants({ query: activeQuery, cuisine }),
    [activeQuery, cuisine],
  );

  const resultIsCurrent = isFor(activeQuery, cuisine);
  const error = resultIsCurrent ? latestError : null;

  const {
    location,
    locating,
    error: locationError,
    locate,
    clearError,
  } = useUserLocation();

  const [nearest, setNearest] = useState(false);
  const nearestRequestPending = useRef(false);

  // Sorting and the 15 km geographic filter are applied only when
  // Nearest to you is active and actual device coordinates exist.
  const displayed = useMemo(() => {
    if (!results || !nearest || !location) {
      return results;
    }

    const sorted = withDistances(results, location);

    return filterWithinDistance(
      sorted,
      MAX_NEAREST_DISTANCE_KM,
    );
  }, [results, nearest, location]);

  const handleNearestPress = async () => {
    if (locating) return;

    if (nearest) {
      nearestRequestPending.current = false;
      setNearest(false);
      clearError();
      return;
    }

    // Reuse coordinates already obtained when the map opened.
    if (location) {
      nearestRequestPending.current = false;
      setNearest(true);
      clearError();
      return;
    }

    nearestRequestPending.current = true;

    const located = await locate();

    if (located) {
      setNearest(true);
      nearestRequestPending.current = false;
    }
  };

  const handleLocationRetry = async () => {
    const located = await locate();

    // Only enable distance filtering if the original request was
    // made by the Nearest to you action.
    if (located && nearestRequestPending.current) {
      setNearest(true);
      nearestRequestPending.current = false;
    }
  };

  const [view, setView] = useState('list');
  const [selectedGroupKey, setSelectedGroupKey] = useState(null);
  const mapLocationAttempted = useRef(false);

  // Retrieve the device's real coordinates when the Map view opens.
  useEffect(() => {
    if (view !== 'map') {
      mapLocationAttempted.current = false;
      return;
    }

    if (!location && !mapLocationAttempted.current) {
      mapLocationAttempted.current = true;
      locate();
    }
  }, [view, location, locate]);

  const mapAvailable = true;

  const { groups: rawGroups, withoutCoordinates } = useMemo(
    () =>
      view === 'map' && displayed
        ? groupByLocation(displayed)
        : EMPTY_MAP,
    [view, displayed],
  );

  const mapGroups = useMemo(
    () =>
      rawGroups.map((group) => ({
        key: group.key,
        coordinate: group.coordinate,
        title: group.providers
          .map((restaurant) => restaurant.name)
          .join(', '),
        isApproximate: group.providers.some(
          (restaurant) =>
            restaurant.locationSource === 'demo-district',
        ),
        restaurants: group.providers.map((restaurant) => ({
          restaurant,
          distanceLabel: getDistanceLabel(restaurant),
        })),
      })),
    [rawGroups],
  );

  const selectedGroup =
    mapGroups.find((group) => group.key === selectedGroupKey) ?? null;

  useEffect(() => {
    if (selectedGroupKey !== null && !selectedGroup) {
      setSelectedGroupKey(null);
    }
  }, [selectedGroupKey, selectedGroup]);

  const setViewMode = useCallback(
    (mode) => setView(mode === 'map' ? 'map' : 'list'),
    [],
  );

  const clearFilters = () => {
    setQuery('');
    setCuisine(null);
  };

  const status = error ? 'error' : results ? 'ready' : 'loading';

  // Count reflects the restaurants actually displayed, not the
  // unfiltered repository result.
  const count = displayed?.length ?? 0;

  const locationAction = !locationError
    ? null
    : locationError.code === ERROR_CODES.LOCATION_PERMISSION_BLOCKED
      ? 'openSettings'
      : isRetryable(locationError)
        ? 'retry'
        : null;

  return {
    state: {
      query,
      queryError,
      maxQueryLength: MAX_SEARCH_LENGTH,
      cuisine,
      cuisines,
      hasFilters: query.trim().length > 0 || cuisine !== null,

      status,
      error,
      canRetry: Boolean(error) && isRetryable(error),
      count,
      isRefreshing: Boolean(results) && (loading || !resultIsCurrent),

      rows: (displayed ?? []).map((restaurant) => ({
        restaurant,
        distanceLabel: getDistanceLabel(restaurant),
      })),

      nearest,
      maxNearestDistanceKm: MAX_NEAREST_DISTANCE_KM,
      locating,
      locationError,
      locationAction,

      viewMode: view,
      showMap: view === 'map' && count > 0,

      map: {
        available: mapAvailable,
        unavailableMessage: null,
        groups: mapGroups,
        unmappedRestaurants: withoutCoordinates.map(
          (restaurant) => restaurant.name,
        ),
        selectedGroup,
        hasApproximateLocations: mapGroups.some(
          (group) => group.isApproximate,
        ),
        userLocation: location,

        // Only display the blue marker when real coordinates exist.
        showUserLocation: Boolean(location),
      },
    },

    actions: {
      setQuery,
      selectCuisine: (name) => setCuisine(name ?? null),
      clearFilters,
      retry: reload,

      toggleNearest: () => {
        handleNearestPress();
      },

      retryLocation: handleLocationRetry,

      openLocationSettings: () => {
        try {
          Promise.resolve(openAppSettings()).catch(() => {});
        } catch {
          // Ignore errors if the device cannot open application settings.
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
