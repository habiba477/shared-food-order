import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import ProviderThumb from '../components/ProviderThumb';
import ScreenContainer from '../components/ScreenContainer';
import { providerImages } from '../constants/images';
import { colors, radius, spacing, typography } from '../theme/theme';
import useOrderHistoryViewModel from '../viewmodels/useOrderHistoryViewModel';

export default function OrderHistoryScreen({ onReorder, onOpenOrder, orders = [] }) {
  const { state, actions } = useOrderHistoryViewModel({ orders, onReorder, onOpenOrder });

  return (
    <ScreenContainer className="flex-1">
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.title}>Order History</Text>
          <Text style={styles.subtitle}>Orders placed from this account</Text>
        </View>

        <ScrollView
          horizontal
          style={styles.filtersViewport}
          contentContainerStyle={styles.filterRow}
          showsHorizontalScrollIndicator={false}
        >
          {state.filters.map((filter) => {
            const selected = state.filter === filter;
            return (
              <TouchableOpacity
                key={filter}
                onPress={() => actions.setFilter(filter)}
                style={[styles.filterButton, selected && styles.selectedFilter]}
                accessibilityRole="button"
                accessibilityState={{ selected }}
              >
                <Text style={[styles.filterText, selected && styles.selectedFilterText]}>{filter}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        <ScrollView style={styles.orderScroll} showsVerticalScrollIndicator={false} contentContainerStyle={styles.orderList}>
          {state.orders.length === 0 ? (
            <View style={styles.emptyState}>
              <Text style={styles.emptyTitle}>No orders found</Text>
              <Text style={styles.emptyText}>Orders from this account will appear here after checkout.</Text>
            </View>
          ) : state.orders.map((order) => (
            <View key={order.id} style={styles.orderCard}>
              <TouchableOpacity style={styles.orderTop} onPress={() => actions.openOrder(order)} activeOpacity={0.85}>
                <ProviderThumb image={providerImages[order.restaurantId]} size={50} />
                <View style={styles.restaurantInfo}>
                  <Text style={styles.restaurantName} numberOfLines={1}>{order.restaurant}</Text>
                  <Text style={styles.orderId}>{order.displayId}</Text>
                </View>
                <View style={[styles.statusBadge, order.displayStatus === 'Completed' ? styles.completedBadge : order.displayStatus === 'Cancelled' ? styles.cancelledBadge : styles.processingBadge]}>
                  <Text style={[styles.statusText, order.displayStatus === 'Completed' ? styles.completedText : order.displayStatus === 'Cancelled' ? styles.cancelledText : styles.processingText]}>{order.displayStatus}</Text>
                </View>
              </TouchableOpacity>

              <TouchableOpacity style={styles.orderDetails} onPress={() => actions.openOrder(order)} activeOpacity={0.85}>
                <View style={styles.divider} />
                <Text style={styles.items} numberOfLines={2}>{order.itemsText || 'Order items unavailable'}</Text>
                <Text style={styles.date}>{order.dateText}</Text>
              </TouchableOpacity>

              <View style={styles.orderBottom}>
                <View>
                  <Text style={styles.totalLabel}>Total</Text>
                  <Text style={styles.total}>EGP {(Number(order.total || 0) / 100).toFixed(2)}</Text>
                </View>
                <TouchableOpacity style={styles.reorderButton} onPress={() => actions.reorder(order)} accessibilityRole="button">
                  <Text style={styles.reorderText}>Reorder</Text>
                </TouchableOpacity>
              </View>
            </View>
          ))}
        </ScrollView>
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: spacing.md, paddingTop: spacing.md },
  header: { marginBottom: spacing.md },
  title: { ...typography.title, color: colors.text },
  subtitle: { ...typography.body, color: colors.textMuted, marginTop: spacing.xs },
  filtersViewport: { height: 52, flexGrow: 0, flexShrink: 0, marginBottom: spacing.md },
  filterRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: 4, paddingRight: spacing.xs },
  filterButton: { minHeight: 38, paddingVertical: 8, paddingHorizontal: 16, borderRadius: radius.pill, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, justifyContent: 'center', alignItems: 'center' },
  selectedFilter: { backgroundColor: colors.primary, borderColor: colors.primary },
  filterText: { color: colors.textMuted, fontSize: 14, fontWeight: '600' },
  selectedFilterText: { color: colors.onPrimary },
  orderScroll: { flex: 1 },
  orderList: { paddingBottom: spacing.xl, gap: spacing.md },
  orderCard: { backgroundColor: colors.surface, borderRadius: radius.md, padding: spacing.md, borderWidth: 1, borderColor: colors.border },
  orderTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 54 },
  restaurantInfo: { flex: 1, minWidth: 0 },
  restaurantName: { fontSize: 16, fontWeight: '700', color: colors.text },
  orderId: { fontSize: 12, color: colors.textMuted, marginTop: 4 },
  statusBadge: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.pill, flexShrink: 0 },
  processingBadge: { backgroundColor: colors.primaryTint },
  processingText: { color: colors.primary },
  completedBadge: { backgroundColor: colors.successTint },
  completedText: { color: colors.success },
  cancelledBadge: { backgroundColor: colors.dangerTint },
  cancelledText: { color: colors.danger },
  statusText: { fontSize: 11, fontWeight: '700' },
  orderDetails: { marginTop: spacing.sm },
  divider: { height: 1, backgroundColor: colors.border, marginBottom: spacing.md },
  items: { fontSize: 14, color: colors.text, lineHeight: 21 },
  date: { fontSize: 12, color: colors.textMuted, marginTop: spacing.xs },
  orderBottom: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: spacing.md },
  totalLabel: { fontSize: 12, color: colors.textMuted },
  total: { fontSize: 17, fontWeight: '700', color: colors.text, marginTop: 3 },
  reorderButton: { backgroundColor: colors.primary, paddingHorizontal: spacing.lg, paddingVertical: 12, minHeight: 44, borderRadius: radius.md, justifyContent: 'center', alignItems: 'center' },
  reorderText: { color: colors.onPrimary, fontSize: 14, fontWeight: '700' },
  emptyState: { alignItems: 'center', padding: spacing.xl },
  emptyTitle: { fontSize: 18, fontWeight: '700', color: colors.text },
  emptyText: { fontSize: 14, color: colors.textMuted, textAlign: 'center', marginTop: spacing.sm },
});
