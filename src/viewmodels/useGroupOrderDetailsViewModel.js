import { useEffect, useRef, useState } from 'react';
import {
  getGroupStatusLabel,
  getJoinBlocker,
  GROUP_STATUS,
  GroupRuleError,
  isGroupAcceptingMembers,
} from '../models/group';
import { cancelGroup, finalizeGroup, flushGroupPersistence } from '../repositories/groupRepository';
import { buildInvitationQrPayload } from '../utils/invitationQr';
import { buildQrRuns } from '../utils/qrMatrix';
import useLoadedGroup from '../hooks/useLoadedGroup';
import useShareInvitation from '../hooks/useShareInvitation';

const REFRESH_ERROR = 'We could not refresh this group. Go back and open it again.';
const SIGN_IN_ERROR = 'Please sign in to manage this group.';
const MENU_ERROR = 'The restaurant menu is unavailable for this group right now.';
const OPEN_MENU_ERROR = 'We could not open the menu. Please try again.';
const OPEN_PARTICIPANTS_ERROR = 'We could not open the participants list. Please try again.';
const ACTION_ERRORS = {
  finalize: 'Something went wrong while finalizing this group. Please try again.',
  cancel: 'Something went wrong while cancelling this group. Please try again.',
};

function presentGroup(group, userId) {
  const isOrganizer = Boolean(userId) && userId === group.organizerId;
  const participants = (group.participants ?? []).map((participant) => {
    const name = String(participant?.name ?? '').trim() || 'Unknown participant';
    return { id: participant?.id ?? name, name, initial: name.charAt(0).toUpperCase() };
  });

  const joinBlocker = getJoinBlocker(group, null);
  const qrPayload = isOrganizer && !joinBlocker ? buildInvitationQrPayload(group.code) : null;
  const qr = qrPayload ? buildQrRuns(qrPayload) : null;

  return {
    code: group.code,
    groupName: group.groupName,
    restaurantName: group.provider?.name ?? 'Unknown restaurant',
    deadline: group.deadline,
    statusLabel: getGroupStatusLabel(group),
    isOpen: isGroupAcceptingMembers(group),
    participants,
    participantCount: participants.length,

    canManage: isOrganizer && group.status === GROUP_STATUS.open,
    canViewMenu: Boolean(group.provider) && isGroupAcceptingMembers(group),
    canViewSummary: true,
    providerId: group.providerId,
    canShare: !joinBlocker,
    invitationNote: joinBlocker?.message ?? null,

    invitationQr: qr ? { value: qrPayload, size: qr.size, rows: qr.rows } : null,
  };
}

export default function useGroupOrderDetailsViewModel({
  groupCode,
  user,
  onViewMenu,
  onViewParticipants,
  onViewSummary,
}) {
  const { status, group, blockedMessage, load, refresh, isMountedRef } = useLoadedGroup(
    groupCode,
    { userId: user?.userId },
  );
  const [pendingAction, setPendingAction] = useState(null); // 'finalize' | 'cancel'
  const [actionError, setActionError] = useState(null);

  const invitation = useShareInvitation();

  const busyRef = useRef(false);

  useEffect(() => {
    setActionError(null);
  }, [groupCode]);

  const closeGroup = async (action, repositoryAction) => {
    if (busyRef.current) return;
    setActionError(null);

    if (!user?.userId) {
      setActionError(SIGN_IN_ERROR);
      return;
    }

    busyRef.current = true;
    setPendingAction(action);
    try {
      let ruleMessage = null;
      try {
        await repositoryAction(groupCode, user);
        await flushGroupPersistence();
      } catch (error) {
        if (!(error instanceof GroupRuleError)) throw error;
        ruleMessage = error.message;
      }
      if (!isMountedRef.current) return;

      const refreshed = await refresh();
      if (refreshed === 'failed') setActionError(REFRESH_ERROR);
      else if (ruleMessage) setActionError(ruleMessage);
    } catch (error) {
      console.error(`Group ${action} failed`, error);
      if (isMountedRef.current) setActionError(ACTION_ERRORS[action]);
    } finally {
      busyRef.current = false;
      if (isMountedRef.current) setPendingAction(null);
    }
  };

  const openMenu = () => {
    if (!group?.provider) {
      setActionError(MENU_ERROR);
      return;
    }
    setActionError(null);
    try {
      onViewMenu(group.providerId);
    } catch (error) {
      console.error('Opening menu failed', error);
      setActionError(OPEN_MENU_ERROR);
    }
  };

  const openSummary = () => {
    setActionError(null);
    try {
      onViewSummary?.();
    } catch (error) {
      console.error('Opening group summary failed', error);
      setActionError('We could not open the group summary. Please try again.');
    }
  };

  const openParticipants = () => {
    setActionError(null);
    try {
      onViewParticipants();
    } catch (error) {
      console.error('Opening participants failed', error);
      setActionError(OPEN_PARTICIPANTS_ERROR);
    }
  };

  const shown = group ? presentGroup(group, user?.userId) : null;

  return {
    status,
    isLoading: status === 'loading',
    group: shown,
    blockedMessage,
    actionError: actionError ?? invitation.shareError,
    isSharing: invitation.isSharing,
    shareInvitation: () => (shown?.canShare ? invitation.share(shown) : undefined),
    isFinalizing: pendingAction === 'finalize',
    isCancelling: pendingAction === 'cancel',
    isBusy: pendingAction !== null,
    retry: load,
    finalize: () => closeGroup('finalize', finalizeGroup),
    cancel: () => closeGroup('cancel', cancelGroup),
    openMenu,
    openParticipants,
    openSummary,
  };
}
