import { useRef } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import useMapLoadState from '../hooks/useMapLoadState';
import { colors, radius, spacing, typography } from '../theme/theme';
import EmptyState from './EmptyState';
import ErrorState from './ErrorState';
import RestaurantCard from './RestaurantCard';

// Default view (Greater Cairo) when there is nothing to fit.
const DEFAULT_REGION = { latitude: 30.05, longitude: 31.4, latitudeDelta: 0.5, longitudeDelta: 0.5 };
const EDGE_PADDING = { top: 60, right: 60, bottom: 60, left: 60 };

// Pure View: renders an interactive Google Map from the props the ViewModel provides.
// It fetches nothing and decides nothing about restaurants, availability or selection.
//
//   maps                     the react-native-maps module, or null when maps are unavailable
//   groups                   [{ key, coordinate, title, restaurants: [{ restaurant, distanceLabel }] }]
//   unmappedRestaurants      names of restaurants without a map location
//   selectedGroup            the group whose restaurants are listed in the panel, or null
//   hasApproximateLocations  true when marker positions are approximate demo areas
//   userLocation / showUserLocation   the blue dot (only when location is allowed)
//   onSelectGroup(key) / onClearSelection() / onProviderPress(providerId)
//
// Its only own state is the map widget's load lifecycle (useMapLoadState).
export default function RestaurantMap({
  maps,
  groups,
  unmappedRestaurants = [],
  selectedGroup = null,
  hasApproximateLocations = false,
  userLocation = null,
  showUserLocation = false,
  onSelectGroup,
  onClearSelection,
  onProviderPress,
}) {
  const mapRef = useRef(null);
  const canRenderMap = Boolean(maps);
  const { status, attempt, markLoaded, retry } = useMapLoadState({ enabled: canRenderMap });

  const fitToRestaurants = () => {
    const points = groups.map((group) => group.coordinate);
    if (userLocation) points.push({ latitude: userLocation.latitude, longitude: userLocation.longitude });
    if (points.length === 0 || !mapRef.current) return;
    mapRef.current.fitToCoordinates(points, { edgePadding: EDGE_PADDING, animated: false });
  };

  const handleRetry = () => {
    onClearSelection?.();
    retry();
  };

  const renderNotice = () => (
    <>
      {unmappedRestaurants.length > 0 ? (
        <Text style={styles.notice}>
          {unmappedRestaurants.length === 1
            ? '1 restaurant has no map location'
            : `${unmappedRestaurants.length} restaurants have no map location`}{' '}
          ({unmappedRestaurants.join(', ')}). They are still available in List view.
        </Text>
      ) : null}
      {canRenderMap && !showUserLocation ? (
        <Text style={styles.notice}>
          Tap "Nearest to you" to share your location and see yourself on the map.
        </Text>
      ) : null}
    </>
  );

  if (!canRenderMap) {
    return (
      <View style={styles.container}>
        <EmptyState
          title="Map not available"
          message="Maps are not set up in this version of the app. You can still browse restaurants in List view."
        />
        {renderNotice()}
      </View>
    );
  }

  if (groups.length === 0) {
    return (
      <View style={styles.container}>
        <EmptyState
          title="No restaurants to show on the map"
          message="None of the matching restaurants has a map location. Switch to List view to see them."
        />
        {renderNotice()}
      </View>
    );
  }

  const { default: MapView, Marker, PROVIDER_GOOGLE } = maps;

  return (
    <View style={styles.container}>
      {renderNotice()}

      {status === 'error' ? (
        <ErrorState
          title="The map could not be loaded"
          message="Check your internet connection and try again. If the problem continues, the map service may be unavailable."
          onRetry={handleRetry}
        />
      ) : (
        <View style={styles.mapWrap}>
          <MapView
            key={attempt}
            ref={mapRef}
            style={styles.map}
            provider={PROVIDER_GOOGLE}
            initialRegion={DEFAULT_REGION}
            showsUserLocation={showUserLocation}
            showsMyLocationButton={showUserLocation}
            toolbarEnabled={false}
            onMapReady={fitToRestaurants}
            onMapLoaded={markLoaded}
            onPress={() => onClearSelection?.()}
          >
            {groups.map((group) => (
              <Marker
                key={group.key}
                coordinate={group.coordinate}
                title={group.title}
                pinColor={colors.primary}
                onPress={() => onSelectGroup?.(group.key)}
              />
            ))}
          </MapView>

          {status === 'loading' ? (
            <View style={styles.loading} accessibilityRole="progressbar" accessibilityLabel="Loading map">
              <ActivityIndicator size="large" color={colors.primary} />
              <Text style={styles.loadingText}>Loading map…</Text>
            </View>
          ) : null}
        </View>
      )}

      {status !== 'error' && selectedGroup ? (
        <View style={styles.panel}>
          {hasApproximateLocations ? (
            <Text style={styles.approx}>
              Approximate area location (demo data), not the exact restaurant address.
            </Text>
          ) : null}
          <ScrollView style={styles.panelList} keyboardShouldPersistTaps="handled">
            {selectedGroup.restaurants.map(({ restaurant, distanceLabel }) => (
              <View key={restaurant.providerId} style={styles.panelItem}>
                <RestaurantCard
                  provider={restaurant}
                  distanceLabel={distanceLabel}
                  onPress={() => onProviderPress(restaurant.providerId)}
                />
              </View>
            ))}
          </ScrollView>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  notice: {
    ...typography.label,
    fontWeight: '500',
    color: colors.textMuted,
    paddingHorizontal: spacing.md,
    marginBottom: spacing.sm,
  },
  mapWrap: {
    flex: 1,
    marginHorizontal: spacing.md,
    marginBottom: spacing.md,
    borderRadius: radius.md,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.border,
  },
  map: {
    flex: 1,
  },
  loading: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
  },
  loadingText: {
    ...typography.body,
    color: colors.textMuted,
    marginTop: spacing.md,
  },
  panel: {
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.md,
  },
  approx: {
    ...typography.label,
    fontWeight: '500',
    color: colors.textMuted,
    marginBottom: spacing.sm,
  },
  panelList: {
    maxHeight: 220,
  },
  panelItem: {
    marginBottom: spacing.sm,
  },
});
