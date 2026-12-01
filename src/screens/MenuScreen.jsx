import { Alert, SectionList, StyleSheet, Text, View } from 'react-native';

import EmptyState from '../components/EmptyState';
import FoodDetailsModal from '../components/FoodDetailsModal';
import FormMessage from '../components/FormMessage';
import IconButton from '../components/IconButton';
import LoadingState from '../components/LoadingState';
import MenuItemRow from '../components/MenuItemRow';
import RestaurantLoadError from '../components/RestaurantLoadError';
import ScreenContainer from '../components/ScreenContainer';
import ScreenHeader from '../components/ScreenHeader';

import { icons } from '../constants/images';
import useMenuViewModel from '../viewmodels/useMenuViewModel';
import { colors, spacing, typography } from '../theme/theme';

// View for UC2 - View Menu. It only renders the ViewModel's state and forwards
// user interactions to the ViewModel's actions. Props are unchanged.
export default function MenuScreen({
  providerId,
  onBack,
  cartCount = 0,
  onAddToCart,
  onViewCart,
}) {
  const { state, actions } = useMenuViewModel({
    providerId,
    navigation: { onBack, onAddToCart, onViewCart },
  });

  const handleAddToCart = (item) => {
    const result = actions.addToCart(item);
    if (!result.ok) {
      Alert.alert('Item unavailable', result.message);
    }
  };

  return (
    <ScreenContainer>
      <ScreenHeader
        title={state.title}
        onBack={actions.goBack}
        right={
          <IconButton
            source={icons.cart}
            label="Cart"
            count={cartCount}
            onPress={actions.viewCart}
          />
        }
      />

      {state.status === 'error' && (
        <RestaurantLoadError
          error={state.error}
          onRetry={actions.retry}
          failureTitle="Could not load the menu"
        />
      )}

      {state.status === 'loading' && <LoadingState message="Loading menu…" />}

      {state.showUnavailableBanner && (
        <View style={styles.banner}>
          <FormMessage message="This restaurant is unavailable right now. This menu is read-only, and items can't be ordered." />
        </View>
      )}

      {state.status === 'ready' && (
        <SectionList
          sections={state.sections}
          keyExtractor={(item) => item.menuItemId}
          stickySectionHeadersEnabled={false}
          contentContainerStyle={styles.list}
          ItemSeparatorComponent={() => <View style={styles.separator} />}
          renderSectionHeader={({ section }) => (
            <Text style={styles.sectionTitle} accessibilityRole="header">
              {section.title}
            </Text>
          )}
          renderItem={({ item }) => (
            <MenuItemRow item={item} onPress={() => actions.selectItem(item)} />
          )}
          ListEmptyComponent={
            state.isEmpty ? (
              <EmptyState title="No menu yet" message="This restaurant has not added any items." />
            ) : null
          }
        />
      )}

      <FoodDetailsModal
        item={state.selectedItem}
        restaurantAvailable={state.restaurantAvailable}
        orderable={state.selectedItemOrderable}
        onClose={actions.closeItem}
        onAddToCart={handleAddToCart}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  banner: {
    paddingHorizontal: spacing.md,
  },
  list: {
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.xl,
  },
  sectionTitle: {
    ...typography.heading,
    color: colors.text,
    marginTop: spacing.lg,
    marginBottom: spacing.sm,
  },
  separator: {
    height: spacing.sm + 2,
  },
});
