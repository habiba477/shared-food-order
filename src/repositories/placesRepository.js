import { isSupabaseConfigured, supabase } from '../services/supabase';
import { createRestaurant } from '../models/Restaurant';

export async function searchNearbyRestaurants({ latitude, longitude, radius = 5000, languageCode = 'en' } = {}) {
  if (!isSupabaseConfigured) {
    throw new Error('Nearby restaurants are temporarily unavailable. Please try again shortly.');
  }
  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 || !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
    throw new Error('Your current location is not valid. Please try again.');
  }

  const { data, error } = await supabase.functions.invoke('nearby-restaurants', {
    body: { latitude, longitude, radius, languageCode },
  });
  if (error) {
    console.warn('Nearby restaurant search could not be completed:', error?.message || error?.name || 'unknown error');
    throw new Error('We could not find nearby restaurants right now. Please try again.');
  }
  if (data?.error) {
    console.warn('Nearby restaurant service reported an error:', data.error);
    throw new Error('Nearby restaurants are temporarily unavailable. Please try again later.');
  }

  const records = Array.isArray(data?.places) ? data.places : [];
  return records.map((place) => createRestaurant({
    providerId: `google-${place.id}`,
    placeId: place.id,
    name: place.name,
    cuisine: place.type || 'Restaurant',
    description: 'Nearby place from Google Maps. Ordering is not connected to this listing.',
    address: place.address || '',
    deliveryTime: 'Nearby place',
    isAvailable: true,
    isOrderable: false,
    isExternalPlace: true,
    googleMapsUri: place.mapsUri || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${place.name} ${place.address || ''}`)}`,
    latitude: place.latitude,
    longitude: place.longitude,
    locationSource: 'google-places',
  })).filter(Boolean);
}
