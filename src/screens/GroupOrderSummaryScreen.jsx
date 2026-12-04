import { ScrollView, StyleSheet, Text, View } from 'react-native';
import AppButton from '../components/AppButton';
import ScreenContainer from '../components/ScreenContainer';
import ScreenHeader from '../components/ScreenHeader';
import { colors, radius, spacing, typography } from '../theme/theme';
import useGroupOrderSummaryViewModel from '../viewmodels/useGroupOrderSummaryViewModel';

export default function GroupOrderSummaryScreen({
  cartItems = [],
  groupCartItems = [],
  isGroupOrder = false,
  userId,
  userName = 'You',
  restaurant = null,
  restaurantName = 'Your restaurant',
  onBack,
  onContinue,
  readOnly = false,
  canCheckout = true,
}) {
  const { state } = useGroupOrderSummaryViewModel({ cartItems, groupCartItems, isGroupOrder, userId, userName, restaurant });

  return (
    <ScreenContainer className="flex-1">
      <ScreenHeader title="Order summary" onBack={onBack} />
      <ScrollView className="flex-1" contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.hero}>
          <Text style={styles.eyebrow}>ORDER REVIEW</Text>
          <Text style={styles.title}>{restaurantName}</Text>
          <Text style={styles.subtitle}>{isGroupOrder ? (readOnly ? 'Saved selections from this group.' : 'Review each member’s saved selection before checkout.') : 'Review your order before checkout.'}</Text>
          {isGroupOrder ? <View style={styles.groupPill}><Text style={styles.groupPillText}>GROUP ORDER</Text></View> : null}
        </View>

        {state.participants.map((person) => (
          <View key={person.id} style={styles.card}>
            <View style={styles.personHeader}>
              <Text style={styles.personName}>{person.name}</Text>
              <Text style={styles.personTotal}>{person.totalLabel}</Text>
            </View>
            {person.items.length === 0 ? <Text style={styles.muted}>No items added yet.</Text> : person.items.map((item) => (
              <View key={item.cartItemId} style={styles.itemRow}>
                <Text style={styles.itemName}>{item.quantity} × {item.name}</Text>
                <Text style={styles.itemPrice}>{item.lineTotalLabel}</Text>
              </View>
            ))}
          </View>
        ))}

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Payment breakdown</Text>
          <View style={styles.priceRow}>
            <Text style={styles.muted}>Food subtotal</Text>
            <Text style={styles.value}>{state.subtotalLabel}</Text>
          </View>
          <View style={styles.priceRow}>
            <Text style={styles.muted}>Delivery fee</Text>
            <Text style={styles.value}>{state.deliveryFeeLabel}</Text>
          </View>
          <View style={styles.priceRow}>
            <Text style={styles.muted}>Service fee</Text>
            <Text style={styles.value}>{state.serviceFeeLabel}</Text>
          </View>
          <View style={[styles.priceRow, styles.grandTotal]}>
            <Text style={styles.grandLabel}>Total</Text>
            <Text style={styles.grandValue}>{state.totalLabel}</Text>
          </View>
        </View>
        {canCheckout && !readOnly ? (
          <AppButton title="Add delivery address" onPress={onContinue} />
        ) : (
          <Text style={styles.feeNote}>{readOnly ? 'This is a read-only view of the saved group cart.' : 'Only the group organizer can continue to checkout while the group is open.'}</Text>
        )}
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.md, paddingBottom: spacing.xl, gap: spacing.md },
  hero: { paddingVertical: spacing.sm },
  eyebrow: { ...typography.eyebrow, color: colors.primary, marginBottom: spacing.xs },
  title: { ...typography.title, color: colors.text },
  subtitle: { ...typography.body, color: colors.textMuted, marginTop: spacing.xs, lineHeight: 22 },
  groupPill: {
    alignSelf: 'flex-start',
    marginTop: spacing.md,
    backgroundColor: colors.primaryTint,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  groupPillText: { ...typography.label, color: colors.primary },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
  },
  personHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  personName: { ...typography.heading, color: colors.text },
  personTotal: { ...typography.label, color: colors.primary },
  itemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  itemName: { ...typography.body, color: colors.text, flex: 1 },
  itemPrice: { ...typography.label, color: colors.text },
  sectionTitle: { ...typography.heading, color: colors.text, marginBottom: spacing.md },
  priceRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: spacing.xs },
  muted: { ...typography.body, color: colors.textMuted },
  value: { ...typography.body, color: colors.text, fontWeight: '600' },
  grandTotal: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    marginTop: spacing.sm,
    paddingTop: spacing.md,
  },
  grandLabel: { ...typography.heading, color: colors.text, flex: 1 },
  grandValue: { ...typography.heading, color: colors.primary, fontSize: 20 },
  feeNote: { ...typography.label, color: colors.textMuted, lineHeight: 18, marginTop: spacing.sm },
});
