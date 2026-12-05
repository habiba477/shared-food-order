
import { useCallback, useState } from 'react';
import { searchNearbyRestaurants } from '../repositories/placesRepository';
import { getCurrentCoordinates } from '../services/locationService';
import { openPlaceInMaps } from '../services/placeNavigationService';
import { withDistances, getDistanceLabel } from '../utils/geo';

export default function useNearbyRestaurantsViewModel({ onBack } = {}) {
  const [status, setStatus] = useState('idle');
  const [rows, setRows] = useState([]);
  const [error, setError] = useState(null);
  const [location, setLocation] = useState(null);
  const [openingPlaceId, setOpeningPlaceId] = useState(null);

  const search = useCallback(async () => {
    if (status === 'loading') return;

    setStatus('loading');
    setError(null);

    try {
      const locationResult = await getCurrentCoordinates();

      if (locationResult.error) {
        throw new Error(
          locationResult.error.message ||
            'Location is unavailable. Allow location access and try again.',
        );
      }

      const currentLocation = locationResult.data;

      setLocation(currentLocation);

      const places = await searchNearbyRestaurants(currentLocation);

      const sortedPlaces = withDistances(places, currentLocation);

      const nearbyRows = sortedPlaces
        .filter(Boolean)
        .map((restaurant) => ({
          restaurant,
          distanceLabel: getDistanceLabel(restaurant),
        }));

      setRows(nearbyRows);
      setStatus('ready');
    } catch (searchError) {
      setError(
        searchError?.message ||
          'Nearby restaurants could not be loaded. Please try again.',
      );
      setStatus('error');
    }
  }, [status]);

  const openPlace = useCallback(
    async (restaurant) => {
      if (!restaurant?.mapUri || openingPlaceId) return;

      setOpeningPlaceId(restaurant.providerId);

      try {
        await openPlaceInMaps(restaurant.mapUri);
      } catch {
        setError('The map link could not be opened on this device.');
      } finally {
        setOpeningPlaceId(null);
      }
    },
    [openingPlaceId],
  );

  return {
    state: {
      status,
      rows,
      error,
      location,
      openingPlaceId,
      count: rows.length,
    },
    actions: {
      search,
      retry: search,
      openPlace,
      goBack: () => onBack?.(),
    },
  };
}
