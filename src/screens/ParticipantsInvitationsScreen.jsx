import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import AppButton from '../components/AppButton';
import EmptyState from '../components/EmptyState';
import FormMessage from '../components/FormMessage';
import ScreenContainer from '../components/ScreenContainer';
import ScreenHeader from '../components/ScreenHeader';
import { colors, radius, spacing, typography } from '../theme/theme';
import useParticipantsInvitationsViewModel from '../viewmodels/useParticipantsInvitationsViewModel';

export default function ParticipantsInvitationsScreen({ groupCode, user, onBack }) {
  const {
    status,
    group,
    blockedMessage,
    isSharing,
    shareError,
    shareInvitation,
    retry,
  } = useParticipantsInvitationsViewModel({
    groupCode,
    user,
  });

  if (status === 'loading') {
    return (
      <ScreenContainer className="flex-1">
        <ScreenHeader title="Participants" onBack={onBack} />
        <View style={styles.loading}>
          <ActivityIndicator color={colors.primary} accessibilityLabel="Loading participants" />
        </View>
      </ScreenContainer>
    );
  }

  if (status === 'error') {
    return (
      <ScreenContainer className="flex-1">
        <ScreenHeader title="Participants" onBack={onBack} />
        <EmptyState
          title="Could not load participants"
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
        <ScreenHeader title="Participants" onBack={onBack} />
        <EmptyState title="Participants unavailable" message={blockedMessage} />
      </ScreenContainer>
    );
  }

  if (!group) {
    return (
      <ScreenContainer className="flex-1">
        <ScreenHeader title="Participants" onBack={onBack} />
        <EmptyState title="Group not found" message="Group information could not be found." />
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer className="flex-1">
      <ScreenHeader title="Participants & Invitations" onBack={onBack} />

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Text style={styles.subtitle}>
          See who's joining your order and invite others to participate.
        </Text>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Group Information</Text>
          <Text style={styles.groupName}>{group.groupName}</Text>
          <Text style={styles.restaurantName}>{group.restaurantName}</Text>

          <View style={styles.statusRow}>
            <Text style={styles.label}>Group status</Text>
            <View style={[styles.statusBadge, group.isOpen ? styles.openBadge : styles.closedBadge]}>
              <Text style={[styles.statusText, !group.isOpen && styles.closedText]}>
                {group.statusLabel}
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Invite Friends</Text>
          <Text style={styles.description}>
            Share this code with anyone who wants to join your group order.
          </Text>
          {group.invitationNote && <Text style={styles.invitationNote}>{group.invitationNote}</Text>}

          <View style={styles.codeBox}>
            <Text style={styles.codeLabel}>INVITATION CODE</Text>
            <Text style={styles.codeText}>{group.code}</Text>
          </View>

          <FormMessage message={shareError} />
          <AppButton
            title={isSharing ? 'Opening...' : 'Share Invitation'}
            onPress={shareInvitation}
            disabled={isSharing || !group.canShare}
            style={styles.shareButton}
          />
        </View>

        <View style={styles.card}>
          <View style={styles.participantsHeader}>
            <Text style={styles.sectionTitle}>Participants</Text>
            <View style={styles.countBadge}>
              <Text style={styles.countText}>{group.participantCount}</Text>
            </View>
          </View>

          {group.participants.length === 0 && (
            <Text style={styles.emptyParticipants}>No participants yet.</Text>
          )}

          {group.participants.map((participant) => (
            <View key={participant.key} style={styles.participantRow}>
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>{participant.initial}</Text>
              </View>

              <View style={styles.participantInfo}>
                <Text style={styles.participantName}>{participant.name}</Text>
                {participant.isOrganizer && <Text style={styles.organizerLabel}>Organizer</Text>}
              </View>
            </View>
          ))}

          {group.isOrganizer && (
            <Text style={styles.organizerNote}>You are the organizer of this group.</Text>
          )}
        </View>

        <AppButton title="Back to Group Details" variant="secondary" onPress={onBack} />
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
    lineHeight: 22,
    marginBottom: spacing.lg,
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
  },
  groupName: {
    ...typography.heading,
    fontSize: 20,
    color: colors.text,
    marginTop: spacing.md,
  },
  restaurantName: {
    ...typography.body,
    color: colors.textMuted,
    marginTop: spacing.xs,
    marginBottom: spacing.md,
  },
  statusRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  label: {
    ...typography.body,
    color: colors.textMuted,
  },
  statusBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radius.pill,
  },
  openBadge: {
    backgroundColor: colors.successTint,
  },
  closedBadge: {
    backgroundColor: colors.dangerTint,
  },
  statusText: {
    ...typography.label,
    color: colors.success,
  },
  closedText: {
    color: colors.danger,
  },
  description: {
    ...typography.body,
    color: colors.textMuted,
    lineHeight: 21,
    marginTop: spacing.sm,
    marginBottom: spacing.md,
  },
  invitationNote: {
    ...typography.label,
    color: colors.danger,
    marginBottom: spacing.md,
  },
  emptyParticipants: {
    ...typography.body,
    color: colors.textMuted,
  },
  codeBox: {
    backgroundColor: colors.primaryTint,
    borderRadius: radius.md,
    padding: spacing.lg,
    alignItems: 'center',
  },
  codeLabel: {
    ...typography.eyebrow,
    color: colors.primary,
    marginBottom: spacing.sm,
  },
  codeText: {
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: 4,
    color: colors.text,
  },
  shareButton: {
    marginTop: spacing.md,
  },
  participantsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  countBadge: {
    backgroundColor: colors.primaryTint,
    borderRadius: radius.pill,
    minWidth: 30,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
  },
  countText: {
    color: colors.primary,
    fontWeight: '700',
  },
  participantRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.sm + 4,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.primaryTint,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.md,
  },
  avatarText: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.primary,
  },
  participantInfo: {
    flex: 1,
  },
  participantName: {
    ...typography.body,
    fontWeight: '600',
    color: colors.text,
  },
  organizerLabel: {
    ...typography.label,
    color: colors.primary,
    marginTop: 2,
  },
  organizerNote: {
    ...typography.label,
    fontWeight: '400',
    color: colors.textMuted,
    marginTop: spacing.md,
  },
});
