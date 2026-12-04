import { useCallback, useEffect, useMemo, useState } from 'react';
import { listGroupsForUser } from '../repositories/groupRepository';
import { getProviderById } from '../repositories/restaurantRepository';

function presentGroup(group, userId) {
  const deadline = group.deadlineAt ? new Date(group.deadlineAt) : null;
  const isActive = group.status === 'Open' && deadline && deadline.getTime() > Date.now();
  const provider = getProviderById(group.providerId);
  return {
    ...group,
    providerName: provider?.name || 'Restaurant',
    participantCount: (group.participants || []).length,
    role: group.organizerId === userId ? 'Organizer' : 'Participant',
    isActive: Boolean(isActive),
    deadlineText: deadline && !Number.isNaN(deadline.getTime()) ? deadline.toLocaleString() : 'No deadline available',
  };
}

export default function useMyGroupsViewModel({ user, onOpenGroup } = {}) {
  const [groups, setGroups] = useState([]);
  const [filter, setFilter] = useState('All');
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (pullToRefresh = false) => {
    if (!user?.userId) {
      setGroups([]);
      setStatus('ready');
      return;
    }
    setRefreshing(pullToRefresh);
    setError(null);
    if (!pullToRefresh) setStatus('loading');
    try {
      const result = await listGroupsForUser(user.userId);
      setGroups(result.map((group) => presentGroup(group, user.userId)));
      setStatus('ready');
    } catch (loadError) {
      setError('Your groups could not be loaded. Check your connection and try again.');
      setStatus('error');
    } finally {
      setRefreshing(false);
    }
  }, [user?.userId]);

  useEffect(() => { load(); }, [load]);

  const visibleGroups = useMemo(() => groups.filter((group) => {
    if (filter === 'Active') return group.isActive;
    if (filter === 'Closed') return !group.isActive;
    return true;
  }), [filter, groups]);

  return {
    state: { status, error, refreshing, filter, groups: visibleGroups, totalCount: groups.length },
    actions: {
      setFilter,
      refresh: () => load(true),
      retry: () => load(false),
      openGroup: (code) => onOpenGroup?.(code),
    },
  };
}
