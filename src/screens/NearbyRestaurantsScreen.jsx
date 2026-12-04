import { FlatList, StyleSheet, Text, View } from 'react-native';
import AppButton from '../components/AppButton';
import EmptyState from '../components/EmptyState';
import ErrorState from '../components/ErrorState';
import LoadingState from '../components/LoadingState';
import RestaurantCard from '../components/RestaurantCard';
import ScreenContainer from '../components/ScreenContainer';
import ScreenHeader from '../components/ScreenHeader';
import { colors, spacing, typography } from '../theme/theme';
import useNearbyRestaurantsViewModel from '../viewmodels/useNearbyRestaurantsViewModel';

export default function NearbyRestaurantsScreen({ onBack }) {
  const { state, actions } = useNearbyRestaurantsViewModel({ onBack });

  return (
    <ScreenContainer className="flex-1 bg-akeela-background">
      <ScreenHeader title="Nearby restaurants" onBack={actions.goBack} />
      <View className="px-4 pb-3 gap-2">
        <Text className="text-sm text-akeela-muted">Browse restaurants around your current location. Open a listing in Google Maps for more details.</Text>
        <AppButton title={state.status === 'loading' ? 'Searching nearby...' : state.status === 'ready' ? 'Search again' : 'Use my current location'} onPress={actions.search} disabled={state.status === 'loading'} />
      </View>
      {state.status === 'idle' ? <EmptyState title="Find restaurants around you" message="Allow location access to search nearby restaurants using Google Places." /> : null}
      {state.status === 'loading' ? <LoadingState message="Finding restaurants near you..." /> : null}
      {state.status === 'error' ? <ErrorState title="Nearby search unavailable" message={state.error} onRetry={actions.retry} /> : null}
      {state.status === 'ready' ? (
        <FlatList
          data={state.rows}
          keyExtractor={(row) => row.restaurant.providerId}
          contentContainerStyle={styles.list}
          ItemSeparatorComponent={() => <View style={styles.separator} />}
          ListHeaderComponent={<Text style={styles.count}>{state.count} nearby {state.count === 1 ? 'restaurant' : 'restaurants'}</Text>}
          ListEmptyComponent={<EmptyState title="No restaurants found" message="There were no restaurant listings in this area. Try searching again from another location." />}
          renderItem={({ item }) => <RestaurantCard provider={item.restaurant} distanceLabel={item.distanceLabel} onPress={() => actions.openPlace(item.restaurant)} />}
        />
      ) : null}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  list: { padding: spacing.md, paddingBottom: spacing.xl },
  separator: { height: spacing.sm },
  count: { ...typography.label, color: colors.textMuted, marginBottom: spacing.md },
});
