import { providers } from '../data/mockData';

// Maps database rows without dropping the location and display metadata used by
// the restaurant list and map. Seeded p1-p7 demo locations remain approximate.
export function mapSupabaseRestaurantRow(row) {
  if (!row) return null;
  const demo = providers.find((provider) => provider.providerId === row.id) || {};
  const rawLatitude = row.latitude ?? row.lat;
  const rawLongitude = row.longitude ?? row.lng;
  const latitude = Number(rawLatitude);
  const longitude = Number(rawLongitude);
  const hasCoordinateValues = rawLatitude !== null && rawLatitude !== undefined && rawLatitude !== ''
    && rawLongitude !== null && rawLongitude !== undefined && rawLongitude !== '';
  const hasStoredCoordinates = hasCoordinateValues
    && Number.isFinite(latitude) && latitude >= -90 && latitude <= 90
    && Number.isFinite(longitude) && longitude >= -180 && longitude <= 180;

  return {
    providerId: row.id,
    name: row.name || demo.name || 'Restaurant',
    cuisine: row.cuisine || demo.cuisine || 'Restaurant',
    description: row.description || demo.description || '',
    address: row.address || demo.address || '',
    imagePath: row.image_path || null,
    deliveryTime: row.delivery_time || demo.deliveryTime || null,
    openingHours: row.opening_hours || demo.openingHours || null,
    latitude: hasStoredCoordinates ? latitude : demo.latitude,
    longitude: hasStoredCoordinates ? longitude : demo.longitude,
    locationSource: hasStoredCoordinates ? (row.location_source || 'restaurant-record') : demo.locationSource,
    deliveryFee: row.delivery_fee === null || row.delivery_fee === undefined ? undefined : Number(row.delivery_fee),
    serviceFee: row.service_fee === null || row.service_fee === undefined ? undefined : Number(row.service_fee),
    isAvailable: row.is_available === true,
  };
}
