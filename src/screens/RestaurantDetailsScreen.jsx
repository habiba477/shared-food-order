import { ScrollView, StyleSheet, Text, View } from 'react-native';
import AppButton from '../components/AppButton';
import FormMessage from '../components/FormMessage';
import LoadingState from '../components/LoadingState';
import { providerImages } from '../constants/images';
import ProviderThumb from '../components/ProviderThumb';
import RestaurantLoadError from '../components/RestaurantLoadError';
import RestaurantLocationMap from '../components/RestaurantLocationMap';
import ScreenContainer from '../components/ScreenContainer';
import ScreenHeader from '../components/ScreenHeader';
import StatusBadge from '../components/StatusBadge';
import { colors, radius, spacing, typography } from '../theme/theme';
import useRestaurantDetailsViewModel from '../viewmodels/useRestaurantDetailsViewModel';

function InfoRow({ label, value }) {
  return (
    <View style={styles.infoRow}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={styles.infoValue}>{value}</Text>
    </View>
  );
}

// View for Restaurant Details. It only renders the ViewModel's state and forwards user
// interactions to the ViewModel's actions. Props are unchanged.
export default function RestaurantDetailsScreen({ providerId, onBack, onViewMenu }) {
  const { state, actions } = useRestaurantDetailsViewModel({
    providerId,
    navigation: { onBack, onViewMenu },
  });
  const { restaurant } = state;

  if (state.status !== 'ready') {
    return (
      <ScreenContainer>
        <ScreenHeader title="Restaurant" onBack={actions.goBack} />
        {state.status === 'error' ? (
          <RestaurantLoadError
            error={state.error}
            onRetry={actions.retry}
            failureTitle="Could not load this restaurant"
          />
        ) : (
          <LoadingState message="Loading restaurant…" />
        )}
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer>
      <ScreenHeader title="Restaurant" onBack={actions.goBack} />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.hero}>
          <ProviderThumb
            image={providerImages[restaurant.providerId]}
            size={96}
            isAvailable={restaurant.isAvailable}
          />
          <Text style={styles.name} accessibilityRole="header">
            {restaurant.name}
          </Text>
          <Text style={styles.cuisine}>{restaurant.cuisine}</Text>
          <View style={styles.badge}>
            <StatusBadge isAvailable={restaurant.isAvailable} />
          </View>
        </View>

        {state.readOnlyNotice && <FormMessage message={state.readOnlyNotice} />}

        <Text style={styles.description}>{restaurant.description}</Text>

        <View style={styles.infoCard}>
          {state.infoRows.map((row) => (
            <InfoRow key={row.label} label={row.label} value={row.value} />
          ))}
        </View>

        {state.locationMap ? (
          <RestaurantLocationMap
            maps={state.locationMap.mapsModule}
            coordinate={state.locationMap.coordinate}
            title={state.locationMap.title}
            approximate={state.locationMap.approximate}
          />
        ) : null}

        <AppButton
          title={state.viewMenuLabel}
          variant={state.isReadOnly ? 'secondary' : 'primary'}
          onPress={actions.viewMenu}
        />
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.xl,
  },
  hero: {
    alignItems: 'center',
    paddingVertical: spacing.md,
  },
  name: {
    ...typography.title,
    color: colors.text,
    textAlign: 'center',
    marginTop: spacing.md,
  },
  cuisine: {
    ...typography.body,
    color: colors.textMuted,
    marginTop: spacing.xs,
  },
  badge: {
    marginTop: spacing.sm,
  },
  description: {
    ...typography.body,
    color: colors.text,
    marginVertical: spacing.md,
  },
  infoCard: {
    padding: spacing.md,
    marginBottom: spacing.lg,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  infoRow: {
    paddingVertical: spacing.sm,
  },
  infoLabel: {
    ...typography.eyebrow,
    color: colors.textMuted,
  },
  infoValue: {
    ...typography.body,
    color: colors.text,
    marginTop: 2,
  },
});
