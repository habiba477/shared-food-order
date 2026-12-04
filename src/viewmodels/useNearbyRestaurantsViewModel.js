import { useCallback, useState } from 'react';
import { searchNearbyRestaurants } from '../repositories/placesRepository';
import { getCurrentCoordinates } from '../services/locationService';
import { openPlaceInMaps } from '../services/placeNavigationService';
import { withDistances } from '../utils/geo';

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
        throw new Error(locationResult.error.message || 'Location is unavailable. Allow location access and try again.');
      }
      setLocation(locationResult.data);
      const places = await searchNearbyRestaurants(locationResult.data);
      setRows(withDistances(places, locationResult.data));
      setStatus('ready');
    } catch (searchError) {
      setError(searchError?.message || 'Nearby restaurants could not be loaded. Please try again.');
      setStatus('error');
    }
  }, [status]);

  const openPlace = useCallback(async (restaurant) => {
    if (!restaurant?.googleMapsUri || openingPlaceId) return;
    setOpeningPlaceId(restaurant.providerId);
    try {
      await openPlaceInMaps(restaurant.googleMapsUri);
    } catch {
      setError('Google Maps could not be opened on this device.');
    } finally {
      setOpeningPlaceId(null);
    }
  }, [openingPlaceId]);

  return {
    state: { status, rows, error, location, openingPlaceId, count: rows.length },
    actions: { search, retry: search, openPlace, goBack: () => onBack?.() },
  };
}
