import { useEffect, useRef, useState } from 'react';
import { getGroupAccessBlocker } from '../models/group';
import { fetchGroupByCode, getGroupDetails, subscribeToGroup } from '../repositories/groupRepository';
import { validateInvitationCode } from '../utils/validation';

// Shared by the group ViewModels: loads one group by its code and keeps the
// result safe from stale or post-unmount updates.
//
// Only people in the group may open it. `getBlocker` decides who may see it and
// can be replaced for screens that need their own wording.
//
// status: 'loading' | 'ready' | 'notFound' | 'error' | 'forbidden'
export default function useLoadedGroup(
  groupCode,
  { userId, getBlocker = getGroupAccessBlocker } = {},
) {
  const [state, setState] = useState({ status: 'loading', group: null });

  // A newer load, or leaving the screen, makes older results stale.
  const requestRef = useRef(0);
  const isMountedRef = useRef(true);

  const fetchGroup = async () => {
    if (validateInvitationCode(groupCode)) return null; // missing or malformed code
    await fetchGroupByCode(groupCode, { refresh: true });
    return getGroupDetails(groupCode);
  };

  const toState = (group) =>
    group ? { status: 'ready', group } : { status: 'notFound', group: null };

  // Loads the group and shows the loading state while waiting.
  const load = async () => {
    const requestId = ++requestRef.current;
    setState({ status: 'loading', group: null });
    try {
      const group = await fetchGroup();
      if (requestId === requestRef.current) setState(toState(group));
    } catch (error) {
      console.error('Loading group failed', error);
      if (requestId === requestRef.current) setState({ status: 'error', group: null });
    }
  };

  // Re-reads the group without the loading state. Resolves to 'ok', 'failed'
  // (the read threw) or 'stale' (a newer load or leaving the screen replaced it).
  const refresh = async () => {
    const requestId = ++requestRef.current;
    try {
      const group = await fetchGroup();
      if (requestId !== requestRef.current) return 'stale';
      setState(toState(group));
      return 'ok';
    } catch (error) {
      console.error('Refreshing group failed', error);
      return requestId === requestRef.current ? 'failed' : 'stale';
    }
  };

  useEffect(() => {
    isMountedRef.current = true;
    load();
    const stopRealtime = subscribeToGroup(groupCode, () => {
      refresh().catch(() => {});
    });
    return () => {
      isMountedRef.current = false;
      requestRef.current += 1;
      stopRealtime();
    };
  }, [groupCode]);

  const blocker = state.status === 'ready' ? getBlocker(state.group, userId) : null;

  return {
    status: blocker ? 'forbidden' : state.status,
    group: blocker ? null : state.group,
    blockedMessage: blocker?.message ?? null,
    load,
    refresh,
    isMountedRef,
  };
}
