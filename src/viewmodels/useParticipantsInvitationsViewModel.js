import {
  getGroupStatusLabel,
  getJoinBlocker,
  getParticipantsBlocker,
  isGroupAcceptingMembers,
} from '../models/group';
import useLoadedGroup from '../hooks/useLoadedGroup';
import useShareInvitation from '../hooks/useShareInvitation';

// Turns a stored group into exactly what the screen displays.
function presentGroup(group, userId) {
  const participants = (group.participants ?? []).map((participant, index) => {
    const name = String(participant?.name ?? '').trim() || 'Unknown participant';
    return {
      key: `${participant?.id ?? name}-${index}`,
      name,
      initial: name.charAt(0).toUpperCase(),
      isOrganizer: participant?.id === group.organizerId,
    };
  });

  // New people can only join an open group whose deadline has not passed.
  const joinBlocker = getJoinBlocker(group, null);

  return {
    code: group.code,
    groupName: group.groupName,
    restaurantName: group.provider?.name ?? 'Unknown restaurant',
    statusLabel: getGroupStatusLabel(group),
    isOpen: isGroupAcceptingMembers(group),
    invitationNote: joinBlocker?.message ?? null,
    canShare: !joinBlocker,
    participants,
    participantCount: participants.length,
    isOrganizer: Boolean(userId) && userId === group.organizerId,
  };
}

// ViewModel for ParticipantsInvitationsScreen: owns loading the group and the
// permission check. Only people in the group can see its participants.
// status: 'loading' | 'ready' | 'notFound' | 'error' | 'forbidden'
export default function useParticipantsInvitationsViewModel({ groupCode, user }) {
  const { status, group, blockedMessage, load } = useLoadedGroup(groupCode, {
    userId: user?.userId,
    getBlocker: getParticipantsBlocker,
  });

  const invitation = useShareInvitation();
  const shown = group ? presentGroup(group, user?.userId) : null;

  return {
    status,
    isLoading: status === 'loading',
    group: shown,
    blockedMessage,
    isSharing: invitation.isSharing,
    shareError: invitation.shareError,
    shareInvitation: () => (shown?.canShare ? invitation.share(shown) : undefined),
    retry: load,
  };
}
