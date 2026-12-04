import { StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing, typography } from '../theme/theme';
import { loadMapsModule } from '../services/mapsConfig';

function coordinateFrom(value) {
  const latitude = Number(value?.latitude);
  const longitude = Number(value?.longitude);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) return null;
  return { latitude, longitude };
}

export default function DeliveryRouteMap({ restaurant, address }) {
  const maps = loadMapsModule();
  const origin = coordinateFrom(restaurant);
  const destination = coordinateFrom(address);
  const points = [origin, destination].filter(Boolean);

  if (!maps) {
    return (
      <View style={styles.fallback}>
        <Text style={styles.message}>The delivery map is not available right now. You can still view the delivery address below.</Text>
      </View>
    );
  }

  if (!points.length) {
    return (
      <View style={styles.fallback}>
        <Text style={styles.message}>A map pin is not available for this restaurant or delivery address yet.</Text>
      </View>
    );
  }

  const { default: MapView, Marker, Polyline, PROVIDER_GOOGLE } = maps;
  const center = points.length === 2
    ? { latitude: (origin.latitude + destination.latitude) / 2, longitude: (origin.longitude + destination.longitude) / 2 }
    : points[0];
  const latitudeDelta = points.length === 2 ? Math.max(0.025, Math.abs(origin.latitude - destination.latitude) * 1.8) : 0.045;
  const longitudeDelta = points.length === 2 ? Math.max(0.025, Math.abs(origin.longitude - destination.longitude) * 1.8) : 0.045;

  return (
    <View style={styles.container}>
      <View style={styles.mapWrap}>
        <MapView
          style={styles.map}
          provider={PROVIDER_GOOGLE}
          initialRegion={{ ...center, latitudeDelta, longitudeDelta }}
          toolbarEnabled={false}
          showsCompass
          zoomEnabled
          scrollEnabled
        >
          {origin ? <Marker coordinate={origin} title={restaurant?.name || 'Restaurant'} description="Restaurant area (approximate demo location)" pinColor={colors.primary} /> : null}
          {destination ? <Marker coordinate={destination} title="Delivery destination" description="Saved delivery location" pinColor="#16834A" /> : null}
          {origin && destination ? <Polyline coordinates={[origin, destination]} strokeColor={colors.primary} strokeWidth={4} /> : null}
        </MapView>
      </View>
      <Text style={styles.note}>
        {origin && destination
          ? 'Route shown between the restaurant area and your saved delivery pin. Restaurant coordinates are approximate demo locations.'
          : destination
            ? 'Your saved delivery pin is shown. This restaurant does not have a precise venue coordinate.'
            : 'The restaurant area is shown. Add a current-location pin to your saved address to display the delivery route.'}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.xs },
  mapWrap: { height: 230, borderRadius: radius.md, overflow: 'hidden', borderWidth: 1, borderColor: colors.border },
  map: { flex: 1 },
  fallback: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: spacing.md },
  message: { ...typography.label, color: colors.textMuted, lineHeight: 19 },
  note: { ...typography.label, color: colors.textMuted, lineHeight: 18 },
});
