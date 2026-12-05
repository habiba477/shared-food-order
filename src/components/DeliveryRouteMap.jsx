
import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing, typography } from '../theme/theme';
import OpenStreetMapView from './OpenStreetMapView';

function isValidCoordinateInput(value) {
  if (typeof value === 'number') {
    return Number.isFinite(value);
  }

  return (
    typeof value === 'string' &&
    value.trim() !== '' &&
    Number.isFinite(Number(value))
  );
}

function coordinateFrom(value) {
  if (!value || typeof value !== 'object') {
    return null;
  }

  const rawLatitude = value.latitude;
  const rawLongitude = value.longitude;

  if (
    !isValidCoordinateInput(rawLatitude) ||
    !isValidCoordinateInput(rawLongitude)
  ) {
    return null;
  }

  const latitude = Number(rawLatitude);
  const longitude = Number(rawLongitude);

  if (
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    return null;
  }

  return { latitude, longitude };
}

function formatDistance(distanceMeters) {
  if (!Number.isFinite(distanceMeters)) return null;

  return distanceMeters >= 1000
    ? `${(distanceMeters / 1000).toFixed(1)} km`
    : `${Math.round(distanceMeters)} m`;
}

function formatDuration(durationSeconds) {
  if (!Number.isFinite(durationSeconds)) return null;

  const minutes = Math.max(1, Math.round(durationSeconds / 60));
  return `${minutes} min`;
}

export default function DeliveryRouteMap({
  restaurant,
  address,
  route,
  onDeliveryArrived,
  animateDeliveryRider = false,
  deliveryDurationMs = 10000,
}) {
  const origin = useMemo(
    () => coordinateFrom(restaurant),
    [restaurant?.latitude, restaurant?.longitude],
  );

  const destination = useMemo(
    () => coordinateFrom(address),
    [address?.latitude, address?.longitude],
  );

  const hasBothPoints = Boolean(origin && destination);

  const routeCoordinates =
    route?.status === 'success' && Array.isArray(route.coordinates)
      ? route.coordinates
      : [];

  const shouldAnimateDeliveryRider =
    Boolean(animateDeliveryRider) &&
    routeCoordinates.length > 1;

  const center = useMemo(
    () =>
      hasBothPoints
        ? {
            latitude: (origin.latitude + destination.latitude) / 2,
            longitude: (origin.longitude + destination.longitude) / 2,
          }
        : origin || destination,
    [hasBothPoints, origin, destination],
  );

  const markers = useMemo(
    () => [
      ...(origin
        ? [
            {
              id: 'restaurant',
              coordinate: origin,
              title: restaurant?.name || 'Restaurant',
            },
          ]
        : []),

      ...(destination
        ? [
            {
              id: 'destination',
              coordinate: destination,
              title: 'Delivery destination',
              kind: 'destination',
            },
          ]
        : []),
    ],
    [origin, destination, restaurant?.name],
  );

  if (!origin && !destination) {
    return (
      <View style={styles.fallback}>
        <Text style={styles.message}>
          A map pin is not available for this restaurant or delivery address yet.
        </Text>
      </View>
    );
  }

  const distanceLabel = formatDistance(route?.distanceMeters);
  const durationLabel = formatDuration(route?.durationSeconds);

  const routeDetails = [distanceLabel, durationLabel]
    .filter(Boolean)
    .join(' · ');

  let routeMessage;

  if (!origin || !destination) {
    routeMessage = destination
      ? 'Your saved delivery address is shown. The restaurant location is not available.'
      : 'The restaurant location is shown. Add a delivery address to calculate a road route.';
  } else if (route?.status === 'loading') {
    routeMessage = 'Calculating a road-following route…';
  } else if (route?.status === 'success') {
    routeMessage = routeDetails
      ? `Road route · ${routeDetails}`
      : 'Road-following route loaded.';
  } else if (route?.status === 'error') {
    routeMessage =
      'Road route unavailable. The restaurant and delivery pins are still shown.';
  } else {
    routeMessage = 'Preparing the road route…';
  }

  return (
    <View style={styles.container}>
      <View style={styles.mapWrap}>
        <OpenStreetMapView
          center={center}
          zoom={hasBothPoints ? 12 : 15}
          markers={markers}
          routeCoordinates={routeCoordinates}
          routeColor="#2563eb"
          animateDeliveryRider={shouldAnimateDeliveryRider}
          deliveryDurationMs={deliveryDurationMs}
          onDeliveryArrived={
            shouldAnimateDeliveryRider ? onDeliveryArrived : undefined
          }
        />
      </View>

      <Text style={styles.note}>{routeMessage}</Text>

      {shouldAnimateDeliveryRider ? (
        <Text style={styles.simulationNote}>
          Motorcycle movement is simulated for this demo.
        </Text>
      ) : null}

      {route?.status === 'error' && route.error ? (
        <Text style={styles.error}>{route.error}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.xs,
  },
  mapWrap: {
    height: 230,
    borderRadius: radius.md,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.border,
  },
  fallback: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  message: {
    ...typography.label,
    color: colors.textMuted,
    lineHeight: 19,
  },
  note: {
    ...typography.label,
    color: colors.textMuted,
    lineHeight: 18,
  },
  simulationNote: {
    ...typography.label,
    color: colors.textMuted,
    lineHeight: 18,
  },
  error: {
    ...typography.label,
    color: colors.danger,
    lineHeight: 18,
  },
});
