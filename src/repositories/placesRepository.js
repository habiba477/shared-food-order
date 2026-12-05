
import { isSupabaseConfigured, supabase } from '../services/supabase';
import { createRestaurant } from '../models/Restaurant';

export async function searchNearbyRestaurants({
  latitude,
  longitude,
  radius = 5000,
  languageCode = 'en',
} = {}) {
  if (!isSupabaseConfigured) {
    throw new Error(
      'Nearby restaurants are temporarily unavailable. Please try again shortly.',
    );
  }
  if (
    !Number.isFinite(latitude) ||
    latitude < -90 ||
    latitude > 90 ||
    !Number.isFinite(longitude) ||
    longitude < -180 ||
    longitude > 180
  ) {
    throw new Error(
      'Your current location is not valid. Please try again.',
    );
  }
  const { data, error } = await supabase.functions.invoke(
    'hyper-function',
    {
      body: {
        latitude,
        longitude,
        radius,
        languageCode,
      },
    },
  );
  if (error) {
    let responseDetails = '';
    let status = null;

    try {
      if (error.context instanceof Response) {
        const response = error.context.clone();

        status = response.status;
        responseDetails = await response.text();
      } else if (error.context) {
        responseDetails = JSON.stringify(error.context);
      }
    } catch (detailsError) {
      responseDetails =
        detailsError?.message || String(detailsError);
    }

    console.warn('Nearby restaurant search failed:', {
      name: error.name,
      message: error.message,
      status,
      responseDetails,
      latitude,
      longitude,
      radius,
    });

    throw new Error(
      'We could not find nearby restaurants right now. Please try again.',
    );
  }
  if (data?.error) {
    console.warn(
      'Nearby restaurant service reported an error:',
      data,
    );

    throw new Error(
      'Nearby restaurants are temporarily unavailable. Please try again later.',
    );
  }
  const records = Array.isArray(data?.places)
    ? data.places
    : [];

  return records
    .map((place) =>
      createRestaurant({
        providerId: `osm-${place.id}`,
        placeId: place.id,
        name: place.name,
        cuisine: place.type || 'Restaurant',
        description:
          'Nearby place from OpenStreetMap. Ordering is not connected to this listing.',
        address: place.address || '',
        deliveryTime: 'Nearby place',
        isAvailable: true,
        isOrderable: false,
        isExternalPlace: true,
        mapUri:
          place.mapsUri ||
          `https://www.openstreetmap.org/?mlat=${place.latitude}&mlon=${place.longitude}#map=17/${place.latitude}/${place.longitude}`,
        latitude: place.latitude,
        longitude: place.longitude,
        locationSource: 'openstreetmap',
      }),
    )
    .filter(Boolean);
}
