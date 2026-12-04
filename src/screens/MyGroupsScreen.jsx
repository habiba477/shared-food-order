import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import AppButton from '../components/AppButton';
import EmptyState from '../components/EmptyState';
import ErrorState from '../components/ErrorState';
import LoadingState from '../components/LoadingState';
import ScreenContainer from '../components/ScreenContainer';
import ScreenHeader from '../components/ScreenHeader';
import { colors, radius, spacing, typography } from '../theme/theme';
import useMyGroupsViewModel from '../viewmodels/useMyGroupsViewModel';

const FILTERS = ['All', 'Active', 'Closed'];

export default function MyGroupsScreen({ user, onBack, onOpenGroup }) {
  const { state, actions } = useMyGroupsViewModel({ user, onOpenGroup });

  return (
    <ScreenContainer className="flex-1 bg-akeela-background">
      <ScreenHeader title="My Groups" onBack={onBack} />
      <ScrollView className="flex-1" contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View className="gap-1">
          <Text className="text-2xl font-bold text-akeela-text">Your group orders</Text>
          <Text className="text-sm text-akeela-muted">Groups you created or joined appear here after signing in.</Text>
        </View>
        <View style={styles.filters}>
          {FILTERS.map((filter) => (
            <TouchableOpacity key={filter} onPress={() => actions.setFilter(filter)} style={[styles.filter, state.filter === filter && styles.selectedFilter]}>
              <Text style={[styles.filterText, state.filter === filter && styles.selectedFilterText]}>{filter}</Text>
            </TouchableOpacity>
          ))}
        </View>
        {state.status === 'loading' ? <LoadingState message="Loading your groups..." /> : null}
        {state.status === 'error' ? <ErrorState title="Could not load groups" message={state.error} onRetry={actions.retry} /> : null}
        {state.status === 'ready' && state.groups.length === 0 ? (
          <EmptyState title="No groups yet" message="Create a group or join one with an invitation code. Your groups will stay here." />
        ) : null}
        {state.groups.map((group) => (
          <TouchableOpacity key={group.code} style={styles.card} activeOpacity={0.85} onPress={() => actions.openGroup(group.code)}>
            <View style={styles.cardTop}>
              <View style={styles.cardCopy}>
                <Text style={styles.groupName}>{group.groupName}</Text>
                <Text style={styles.restaurant}>{group.providerName}</Text>
              </View>
              <View style={[styles.badge, group.isActive ? styles.activeBadge : styles.closedBadge]}>
                <Text style={[styles.badgeText, group.isActive ? styles.activeText : styles.closedText]}>{group.isActive ? 'Active' : 'Closed'}</Text>
              </View>
            </View>
            <Text style={styles.detail}>{group.role} · {group.participantCount} participant{group.participantCount === 1 ? '' : 's'}</Text>
            <Text style={styles.detail}>Deadline: {group.deadlineText}</Text>
            <View style={styles.footer}>
              <Text style={styles.code}>Code {group.code}</Text>
              <Text style={styles.openText}>View group</Text>
            </View>
          </TouchableOpacity>
        ))}
        {state.status === 'ready' ? (
          <AppButton title={state.refreshing ? 'Refreshing...' : 'Refresh groups'} variant="secondary" onPress={actions.refresh} disabled={state.refreshing} />
        ) : null}
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.md, paddingBottom: spacing.xl, gap: spacing.md },
  filters: { flexDirection: 'row', gap: spacing.sm },
  filter: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.pill, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, backgroundColor: colors.surface },
  selectedFilter: { backgroundColor: colors.primary, borderColor: colors.primary },
  filterText: { ...typography.label, color: colors.textMuted },
  selectedFilterText: { color: colors.onPrimary },
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: spacing.md, gap: spacing.xs },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  cardCopy: { flex: 1 },
  groupName: { ...typography.heading, color: colors.text },
  restaurant: { ...typography.body, color: colors.textMuted, marginTop: 2 },
  badge: { borderRadius: radius.pill, paddingHorizontal: spacing.sm, paddingVertical: 5 },
  activeBadge: { backgroundColor: colors.successTint },
  closedBadge: { backgroundColor: colors.disabled },
  badgeText: { ...typography.label, fontSize: 11 },
  activeText: { color: colors.success },
  closedText: { color: colors.disabledText },
  detail: { ...typography.label, color: colors.textMuted },
  footer: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderTopWidth: 1, borderTopColor: colors.border, paddingTop: spacing.sm, marginTop: spacing.xs },
  code: { ...typography.label, color: colors.text },
  openText: { ...typography.label, color: colors.primary },
});
