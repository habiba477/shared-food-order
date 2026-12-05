
import { FlatList, ScrollView, StyleSheet, Text, View } from 'react-native';
import AppButton from '../components/AppButton';
import CuisineChip from '../components/CuisineChip';
import EmptyState from '../components/EmptyState';
import ErrorState from '../components/ErrorState';
import FormMessage from '../components/FormMessage';
import LoadingState from '../components/LoadingState';
import RestaurantCard from '../components/RestaurantCard';
import RestaurantMap from '../components/RestaurantMap';
import ScreenContainer from '../components/ScreenContainer';
import ScreenHeader from '../components/ScreenHeader';
import SearchBar from '../components/SearchBar';
import { cuisineImages } from '../constants/images';
import { colors, spacing, typography } from '../theme/theme';
import useBrowseRestaurantsViewModel from '../viewmodels/useBrowseRestaurantsViewModel';

export default function BrowseRestaurantsScreen({
  initialCuisine = null,
  autoFocusSearch = false,
  onBack,
  onProviderPress,
  onNearbyPress,
}) {
  const { state, actions } = useBrowseRestaurantsViewModel({
    initialCuisine,
    navigation: { onBack, onProviderPress },
  });

  const renderBody = () => {
    if (state.status === 'error') {
      return (
        <ErrorState
          title="Could not load restaurants"
          message={state.error.message}
          onRetry={state.canRetry ? actions.retry : undefined}
        />
      );
    }

    if (state.status === 'loading') {
      return <LoadingState message="Loading restaurants…" />;
    }

    return (
      <>
        <Text style={styles.count} accessibilityLiveRegion="polite">
          {state.count}{' '}
          {state.count === 1 ? 'restaurant' : 'restaurants'}
        </Text>

        {state.showMap ? (
          <RestaurantMap
            mapAvailable={state.map.available}
            groups={state.map.groups}
            unmappedRestaurants={state.map.unmappedRestaurants}
            selectedGroup={state.map.selectedGroup}
            hasApproximateLocations={state.map.hasApproximateLocations}
            unavailableMessage={state.map.unavailableMessage}
            userLocation={state.map.userLocation}
            showUserLocation={state.map.showUserLocation}
            onSelectGroup={actions.selectMapGroup}
            onClearSelection={actions.clearMapSelection}
            onProviderPress={actions.openRestaurant}
          />
        ) : (
          <FlatList
            data={state.rows}
            style={state.isRefreshing ? styles.refreshing : null}
            keyExtractor={(row) => row.restaurant.providerId}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.list}
            ItemSeparatorComponent={() => (
              <View style={styles.separator} />
            )}
            ListEmptyComponent={
              <EmptyState
                title={
                  state.nearest
                    ? `No restaurants within ${state.maxNearestDistanceKm} km`
                    : 'No restaurants found'
                }
                message={
                  state.nearest
                    ? `No restaurants with usable coordinates were found within ${state.maxNearestDistanceKm} km of your current location. You can turn off Nearest to you to see all restaurants.`
                    : 'Try a different name or cuisine.'
                }
                actionLabel={
                  state.nearest
                    ? 'Show all restaurants'
                    : state.hasFilters
                      ? 'Clear search and filters'
                      : undefined
                }
                onAction={
                  state.nearest
                    ? actions.toggleNearest
                    : actions.clearFilters
                }
              />
            }
            renderItem={({ item }) => (
              <RestaurantCard
                provider={item.restaurant}
                distanceLabel={item.distanceLabel}
                onPress={() =>
                  actions.openRestaurant(item.restaurant.providerId)
                }
              />
            )}
          />
        )}
      </>
    );
  };

  return (
    <ScreenContainer className="flex-1">
      <ScreenHeader title="Restaurants" onBack={actions.goBack} />

      <View style={styles.controls}>
        <SearchBar
          value={state.query}
          onChangeText={actions.setQuery}
          autoFocus={autoFocusSearch}
          maxLength={state.maxQueryLength}
        />

        {state.queryError ? (
          <View style={styles.validation}>
            <FormMessage message={state.queryError} />
          </View>
        ) : null}
      </View>

      <View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.chips}
        >
          <CuisineChip
            label="All"
            selected={state.cuisine === null}
            onPress={() => actions.selectCuisine(null)}
          />

          {state.cuisines.map((item) => (
            <CuisineChip
              key={item.name}
              label={item.name}
              image={cuisineImages[item.name]}
              selected={state.cuisine === item.name}
              onPress={() => actions.selectCuisine(item.name)}
            />
          ))}
        </ScrollView>
      </View>

      <View style={styles.sortRow}>
        <CuisineChip
          label={state.locating ? 'Locating…' : 'Nearest to you'}
          selected={state.nearest}
          onPress={actions.toggleNearest}
        />

        <CuisineChip
          label="List"
          selected={state.viewMode === 'list'}
          onPress={() => actions.setViewMode('list')}
        />

        <CuisineChip
          label="Map"
          selected={state.viewMode === 'map'}
          onPress={() => actions.setViewMode('map')}
        />

        {state.nearest ? (
          <Text style={styles.sortNote}>
            Sorted by distance · within {state.maxNearestDistanceKm} km
            of your location.
          </Text>
        ) : null}
      </View>

      <View style={styles.nearbyButton}>
        <AppButton
          title="Find nearby restaurants"
          variant="secondary"
          onPress={onNearbyPress}
        />
      </View>

      {state.locationError ? (
        <View style={styles.locationError}>
          <FormMessage message={state.locationError.message} />

          {state.locationAction === 'openSettings' ? (
            <AppButton
              title="Open settings"
              variant="secondary"
              onPress={actions.openLocationSettings}
            />
          ) : state.locationAction === 'retry' ? (
            <AppButton
              title="Try again"
              variant="secondary"
              onPress={actions.retryLocation}
            />
          ) : null}
        </View>
      ) : null}

      {renderBody()}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  controls: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.xs,
  },
  validation: {
    marginTop: spacing.sm,
  },
  chips: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    gap: spacing.sm,
  },
  sortRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.md,
  },
  sortNote: {
    ...typography.label,
    flexBasis: '100%',
    fontWeight: '500',
    color: colors.textMuted,
  },
  nearbyButton: {
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
  },
  locationError: {
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
  },
  count: {
    ...typography.label,
    color: colors.textMuted,
    paddingHorizontal: spacing.md,
    marginBottom: spacing.sm,
  },
  refreshing: {
    opacity: 0.6,
  },
  list: {
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.xl,
    flexGrow: 1,
  },
  separator: {
    height: spacing.sm + 2,
  },
});
