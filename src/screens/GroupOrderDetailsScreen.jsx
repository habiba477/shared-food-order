import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import AppButton from '../components/AppButton';
import EmptyState from '../components/EmptyState';
import FormMessage from '../components/FormMessage';
import InvitationQrCode from '../components/InvitationQrCode';
import ScreenContainer from '../components/ScreenContainer';
import ScreenHeader from '../components/ScreenHeader';
import { colors, radius, spacing, typography } from '../theme/theme';
import useGroupOrderDetailsViewModel from '../viewmodels/useGroupOrderDetailsViewModel';

export default function GroupOrderDetailsScreen({
  groupCode,
  user,
  onBack,
  onViewMenu,
  onViewParticipants,
  onViewSummary,
}) {
  const {
    status,
    group,
    blockedMessage,
    actionError,
    isSharing,
    shareInvitation,
    isFinalizing,
    isCancelling,
    isBusy,
    retry,
    finalize,
    cancel,
    openMenu,
    openParticipants,
    openSummary,
  } = useGroupOrderDetailsViewModel({ groupCode, user, onViewMenu, onViewParticipants, onViewSummary });

  if (status === 'loading') {
    return (
      <ScreenContainer className="flex-1">
        <ScreenHeader title="Group Order" onBack={onBack} />
        <View style={styles.loading}>
          <ActivityIndicator color={colors.primary} accessibilityLabel="Loading group" />
        </View>
      </ScreenContainer>
    );
  }

  if (status === 'error') {
    return (
      <ScreenContainer className="flex-1">
        <ScreenHeader title="Group Order" onBack={onBack} />
        <EmptyState
          title="Could not load group"
          message="Something went wrong while loading this group order."
          actionLabel="Try again"
          onAction={retry}
        />
      </ScreenContainer>
    );
  }

  if (status === 'forbidden') {
    return (
      <ScreenContainer className="flex-1">
        <ScreenHeader title="Group Order" onBack={onBack} />
        <EmptyState title="Group unavailable" message={blockedMessage} />
      </ScreenContainer>
    );
  }

  if (!group) {
    return (
      <ScreenContainer className="flex-1">
        <ScreenHeader title="Group Order" onBack={onBack} />
        <EmptyState title="Group not found" message="We couldn't find this group order." />
      </ScreenContainer>
    );
  }

  const handleFinalize = () => {
    Alert.alert('Finalize Group Order', 'Are you sure you want to finalize this group order?', [
      { text: 'Keep Open', style: 'cancel' },
      { text: 'Finalize', onPress: finalize },
    ]);
  };

  const handleCancel = () => {
    Alert.alert('Cancel Group Order', 'Are you sure you want to cancel this group order?', [
      { text: 'Keep Open', style: 'cancel' },
      { text: 'Cancel Group', style: 'destructive', onPress: cancel },
    ]);
  };

  return (
    <ScreenContainer className="flex-1">
      <ScreenHeader title={group.groupName} onBack={onBack} />

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Text style={styles.subtitle}>{group.restaurantName}</Text>

        <FormMessage message={actionError} />

        <View style={styles.statusRow}>
          <Text style={styles.statusLabel}>Group status</Text>
          <View style={[styles.statusBadge, !group.isOpen && styles.closedBadge]}>
            <Text style={styles.statusText}>{group.statusLabel}</Text>
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Invitation Code</Text>
          <Text style={styles.code}>{group.code}</Text>
          {group.invitationQr && <InvitationQrCode qr={group.invitationQr} label={group.code} />}
          {group.invitationNote && <Text style={styles.invitationNote}>{group.invitationNote}</Text>}
          <AppButton
            title={isSharing ? 'Opening...' : 'Share Invitation Code'}
            onPress={shareInvitation}
            disabled={isSharing || !group.canShare}
            style={styles.shareButton}
          />
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Group Information</Text>

          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Restaurant</Text>
            <Text style={styles.infoValue}>{group.restaurantName}</Text>
          </View>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Deadline</Text>
            <Text style={styles.infoValue}>{group.deadline}</Text>
          </View>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Participants</Text>
            <Text style={styles.infoValue}>{group.participantCount}</Text>
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Participants</Text>

          {group.participants.length === 0 && (
            <Text style={styles.emptyParticipants}>No participants yet.</Text>
          )}

          {group.participants.map((participant) => (
            <View key={participant.id} style={styles.participantRow}>
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>{participant.initial}</Text>
              </View>
              <Text style={styles.participantName}>{participant.name}</Text>
            </View>
          ))}
        </View>

        <AppButton
          title="View Group Cart"
          variant="secondary"
          onPress={openSummary}
        />
        <AppButton
          title="Participants & Invitations"
          variant="secondary"
          onPress={openParticipants}
        />
        <AppButton
          title="View Restaurant Menu"
          variant="secondary"
          onPress={openMenu}
          disabled={!group.canViewMenu}
        />

        {group.canManage && (
          <>
            <AppButton
              title={isFinalizing ? 'Finalizing...' : 'Finalize Order'}
              onPress={handleFinalize}
              disabled={isBusy}
            />
            <AppButton
              title={isCancelling ? 'Cancelling...' : 'Cancel Group'}
              variant="outline"
              onPress={handleCancel}
              disabled={isBusy}
            />
          </>
        )}
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.xl,
  },
  subtitle: {
    ...typography.body,
    color: colors.textMuted,
    marginBottom: spacing.md,
  },
  statusRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  statusLabel: {
    ...typography.body,
    color: colors.textMuted,
  },
  statusBadge: {
    backgroundColor: colors.successTint,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radius.pill,
  },
  closedBadge: {
    backgroundColor: colors.disabled,
  },
  statusText: {
    ...typography.label,
    color: colors.text,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  sectionTitle: {
    ...typography.heading,
    color: colors.text,
    marginBottom: spacing.md,
  },
  code: {
    color: colors.primary,
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: 3,
    textAlign: 'center',
    marginVertical: spacing.sm,
  },
  invitationNote: {
    ...typography.label,
    color: colors.danger,
    textAlign: 'center',
    marginTop: spacing.sm,
  },
  shareButton: {
    marginTop: spacing.sm,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.md,
    marginBottom: spacing.md,
  },
  infoLabel: {
    ...typography.body,
    color: colors.textMuted,
    flex: 1,
  },
  infoValue: {
    ...typography.body,
    fontWeight: '600',
    color: colors.text,
    flex: 1,
    textAlign: 'right',
  },
  participantRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.primaryTint,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.md,
  },
  avatarText: {
    color: colors.primary,
    fontWeight: '700',
    fontSize: 16,
  },
  emptyParticipants: {
    ...typography.body,
    color: colors.textMuted,
  },
  participantName: {
    ...typography.body,
    color: colors.text,
  },
});
