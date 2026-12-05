
import { useMemo } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import useMapLoadState from '../hooks/useMapLoadState';
import { colors, radius, spacing, typography } from '../theme/theme';
import EmptyState from './EmptyState';
import ErrorState from './ErrorState';
import RestaurantCard from './RestaurantCard';
import OpenStreetMapView from './OpenStreetMapView';

const DEFAULT_REGION = {
  latitude: 30.05,
  longitude: 31.4,
  latitudeDelta: 0.5,
  longitudeDelta: 0.5,
};

export default function RestaurantMap({
  mapAvailable,
  groups = [],
  unmappedRestaurants = [],
  selectedGroup = null,
  hasApproximateLocations = false,
  unavailableMessage,
  userLocation = null,
  showUserLocation = false,
  onSelectGroup,
  onClearSelection,
  onProviderPress,
}) {
  const canRenderMap = Boolean(mapAvailable);

  const {
    status,
    attempt,
    markLoaded,
    markError,
    retry,
  } = useMapLoadState({ enabled: canRenderMap });

  const mapCenter = useMemo(() => {
    const points = groups.map((group) => group.coordinate);

    if (userLocation) {
      points.push({
        latitude: userLocation.latitude,
        longitude: userLocation.longitude,
      });
    }

    if (points.length === 0) {
      return DEFAULT_REGION;
    }

    return {
      latitude:
        points.reduce((sum, point) => sum + point.latitude, 0) /
        points.length,
      longitude:
        points.reduce((sum, point) => sum + point.longitude, 0) /
        points.length,
    };
  }, [groups, userLocation]);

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
          Your current location will appear here when location access is available.
        </Text>
      ) : null}
    </>
  );

  if (!canRenderMap) {
    return (
      <View style={styles.container}>
        <EmptyState
          title="Map not available"
          message={
            unavailableMessage ||
            'OpenStreetMap is unavailable in this build. You can still browse restaurants in List view.'
          }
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

  return (
    <View style={styles.container}>
      {renderNotice()}

      {selectedGroup && hasApproximateLocations ? (
        <Text style={styles.approx}>
          Approximate area location. Restaurant coordinates represent
          approximate area centres rather than verified venue entrances.
        </Text>
      ) : null}

      {status === 'error' ? (
        <ErrorState
          title="The map could not be loaded"
          message="Check your internet connection and try again. If the problem continues, the map service may be unavailable."
          onRetry={handleRetry}
        />
      ) : (
        <View style={styles.mapWrap}>
          <OpenStreetMapView
            key={attempt}
            center={mapCenter}
            zoom={groups.length > 1 ? 12 : 14}
            markers={groups.map((group) => ({
              id: group.key,
              coordinate: group.coordinate,
              title: group.title,
            }))}
            userLocation={showUserLocation ? userLocation : null}
            onLoad={markLoaded}
            onError={markError}
            onMarkerPress={onSelectGroup}
            onMapPress={() => onClearSelection?.()}
          />

          {status === 'loading' ? (
            <View
              style={styles.loading}
              accessibilityRole="progressbar"
              accessibilityLabel="Loading map"
            >
              <ActivityIndicator
                size="large"
                color={colors.primary}
              />
              <Text style={styles.loadingText}>Loading map…</Text>
            </View>
          ) : null}
        </View>
      )}

      {status !== 'error' && selectedGroup ? (
        <View style={styles.panel}>
          <ScrollView
            style={styles.panelList}
            keyboardShouldPersistTaps="handled"
          >
            {selectedGroup.restaurants.map(
              ({ restaurant, distanceLabel }) => (
                <View
                  key={restaurant.providerId}
                  style={styles.panelItem}
                >
                  <RestaurantCard
                    provider={restaurant}
                    distanceLabel={distanceLabel}
                    onPress={() =>
                      onProviderPress?.(restaurant.providerId)
                    }
                  />
                </View>
              )
            )}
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
  approx: {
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
  panelList: {
    maxHeight: 220,
  },
  panelItem: {
    marginBottom: spacing.sm,
  },
});
