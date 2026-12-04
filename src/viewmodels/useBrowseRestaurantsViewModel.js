import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import useAsyncData from '../hooks/useAsyncData';
import useDebouncedValue from '../hooks/useDebouncedValue';
import useUserLocation from '../hooks/useUserLocation';
import { fetchCuisines, fetchRestaurants } from '../repositories/restaurantRepository';
import { openAppSettings } from '../services/deviceSettings';
import { hasLocationPermission } from '../services/locationService';
import { getMapsUnavailableMessage, isGoogleMapsConfigured, loadMapsModule } from '../services/mapsConfig';
import { ERROR_CODES, isRetryable } from '../utils/errors';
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

  const queryError = validateSearchQuery(query);
  const debouncedQuery = useDebouncedValue(query, SEARCH_DEBOUNCE_MS);
  const lastValidQuery = useRef('');
  if (!validateSearchQuery(debouncedQuery)) {
    lastValidQuery.current = normalizeSearchQuery(debouncedQuery);
  }
  const activeQuery = lastValidQuery.current;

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

  const { location, locating, error: locationError, locate, clearError } = useUserLocation();
  const [nearest, setNearest] = useState(false);

  const displayed = useMemo(
    () => (results && nearest && location ? withDistances(results, location) : results),
    [results, nearest, location]
  );

  const handleNearestPress = async () => {
    if (locating) return;
    if (nearest) {
      setNearest(false);
      clearError();
      return;
    }
    const located = await locate();
    if (located) {
      setNearest(true);
    }
  };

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

      query,
      queryError,
      maxQueryLength: MAX_SEARCH_LENGTH,
      cuisine,
      cuisines,
      hasFilters: query.trim().length > 0 || cuisine !== null,

      status, // 'loading' | 'ready' | 'error'
      error,
      canRetry: Boolean(error) && isRetryable(error),
      count,
      isRefreshing: Boolean(results) && (loading || !resultIsCurrent),
      rows: (displayed ?? []).map((restaurant) => ({
        restaurant,
        distanceLabel: getDistanceLabel(restaurant),
      })),

      nearest,
      locating,
      locationError,
      locationAction, // 'openSettings' | 'retry' | null

      viewMode: view,
      showMap: view === 'map' && count > 0,
      map: {
        available: mapAvailable,
        unavailableMessage: mapAvailable ? null : getMapsUnavailableMessage(),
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
        handleNearestPress();
      },
      retryLocation: () => {
        handleNearestPress();
      },
      openLocationSettings: () => {
        try {
          Promise.resolve(openAppSettings()).catch(() => {});
        } catch {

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
