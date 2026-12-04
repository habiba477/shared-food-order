import { ScrollView, StyleSheet, Text, View } from 'react-native';

import AppButton from '../components/AppButton';
import CuisineChip from '../components/CuisineChip';
import EmptyState from '../components/EmptyState';
import ErrorState from '../components/ErrorState';
import FeaturedCard from '../components/FeaturedCard';
import IconButton from '../components/IconButton';
import LoadingState from '../components/LoadingState';
import ScreenContainer from '../components/ScreenContainer';
import SearchBar from '../components/SearchBar';
import { cuisineImages, icons } from '../constants/images';
import { colors, spacing, typography } from '../theme/theme';
import useHomeViewModel from '../viewmodels/useHomeViewModel';

export default function HomeScreen({
  user,
  cartCount,
  onSearchPress,
  onCuisinePress,
  onBrowsePress,
  onProviderPress,
  onGroupOrderPress,
  onCartPress,
  onNotificationsPress,
  onProfilePress,
  onMyGroupsPress,
}) {
  const { state, actions } = useHomeViewModel({
    displayName: user?.displayName,
    navigation: {
      onSearchPress,
      onCuisinePress,
      onBrowsePress,
      onProviderPress,
      onGroupOrderPress,
      onCartPress,
      onNotificationsPress,
      onProfilePress,
      onMyGroupsPress,
    },
  });

  const renderCuisines = () => {
    const { status, items, error, canRetry, isEmpty } = state.cuisines;

    if (status === 'loading') return <LoadingState message="Loading cuisines…" />;
    if (status === 'error') {
      return (
        <ErrorState
          title="Could not load cuisines"
          message={error.message}
          onRetry={canRetry ? actions.retryCuisines : undefined}
        />
      );
    }
    if (isEmpty) {
      return (
        <EmptyState
          title="No cuisines yet"
          message="Cuisines will appear here once restaurants are available."
        />
      );
    }

    return (
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
      >
        {items.map((cuisine) => (
          <CuisineChip
            key={cuisine.name}
            variant="tile"
            label={cuisine.name}
            image={cuisineImages[cuisine.name]}
            onPress={() => actions.openCuisine(cuisine.name)}
          />
        ))}
      </ScrollView>
    );
  };

  const renderFeatured = () => {
    const { status, items, error, canRetry, isEmpty } = state.featured;

    if (status === 'loading') return <LoadingState message="Loading restaurants…" />;
    if (status === 'error') {
      return (
        <ErrorState
          title="Could not load restaurants"
          message={error.message}
          onRetry={canRetry ? actions.retryFeatured : undefined}
        />
      );
    }
    if (isEmpty) {
      return (
        <EmptyState
          title="No restaurants available right now"
          message="Check back soon, or browse all restaurants below."
        />
      );
    }

    return (
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
      >
        {items.map((restaurant) => (
          <FeaturedCard
            key={restaurant.providerId}
            provider={restaurant}
            onPress={() => actions.openRestaurant(restaurant.providerId)}
          />
        ))}
      </ScrollView>
    );
  };

  return (
    <ScreenContainer className="flex-1">
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.padded}>
          <View style={styles.topRow}>
            <Text style={styles.eyebrow}>AKEELA</Text>

            <View style={styles.iconRow}>
              <IconButton source={icons.cart} label="Cart" count={cartCount} onPress={actions.openCart} />
              <IconButton
                source={icons.notification}
                label="Notifications"
                onPress={actions.openNotifications}
              />
              <IconButton source={icons.profile} label="My profile" onPress={actions.openProfile} />
            </View>
          </View>

          <Text style={styles.greeting}>{state.greeting}</Text>
          <Text style={styles.subtitle}>What are we ordering today?</Text>

          <View style={styles.search}>
            <SearchBar onPress={actions.openSearch} />
          </View>
        </View>

        <Text style={[styles.sectionTitle, styles.padded]}>Explore cuisines</Text>

        {renderCuisines()}

        <Text style={[styles.sectionTitle, styles.padded]}>Featured restaurants</Text>

        {renderFeatured()}

        <View style={styles.padded}>
          <AppButton title="Browse All Restaurants" onPress={actions.openBrowse} />

          <View style={styles.groupLink}>
            <Text style={styles.groupText}>Ordering with friends?</Text>
            <AppButton title="Start or Join a Group" variant="text" onPress={actions.openGroupOrder} />
            <AppButton title="My Groups" variant="text" onPress={actions.openMyGroups} />
          </View>
        </View>
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingTop: spacing.md,
    paddingBottom: spacing.xl,
  },
  padded: {
    paddingHorizontal: spacing.md,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  iconRow: {
    flexDirection: 'row',
    gap: spacing.sm + 2,
  },
  eyebrow: {
    ...typography.eyebrow,
    color: colors.primary,
  },
  greeting: {
    ...typography.title,
    color: colors.text,
    marginTop: spacing.sm,
  },
  subtitle: {
    ...typography.body,
    color: colors.textMuted,
    marginTop: spacing.xs,
  },
  search: {
    marginTop: spacing.lg,
  },
  sectionTitle: {
    ...typography.heading,
    color: colors.text,
    marginTop: spacing.lg,
    marginBottom: spacing.md,
  },
  row: {
    paddingHorizontal: spacing.md,
    gap: spacing.sm + 2,
  },
  groupLink: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
    marginTop: spacing.sm,
  },
  groupText: {
    ...typography.body,
    color: colors.textMuted,
  },
});
