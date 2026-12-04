import {
  buildGroup,
  generateCode,
  getCloseBlocker,
  getCreateBlocker,
  getJoinBlocker,
  GroupRepositoryError,
  GroupRuleError,
  GROUP_STATUS,
  isValidUser,
  JOIN_BLOCKER,
  normalizeCode,
} from '../models/group';
import { getProviderById } from './restaurantRepository';

export { GROUP_STATUS, normalizeCode };

// Error contract
//   - Reads (`findGroupByCode`, `getGroupDetails`) return null when the group
//     does not exist.
//   - Writes (`createGroup`, `joinGroup`, `finalizeGroup`, `cancelGroup`) return
//     a copy of the updated group on success and throw `GroupRuleError` when a
//     business rule forbids the action. Its `message` is safe to show users and
//     its `reason` says which rule failed.
//   - Anything unexpected is thrown as `GroupRepositoryError`. Raw errors such
//     as a TypeError never leave this module.
//
// Every group handed out is a copy, so callers cannot change stored data.

const groups = [];
let persistenceQueue = Promise.resolve();

function persistGroup(group) {
  if (!process.env.EXPO_PUBLIC_SUPABASE_URL) return Promise.resolve();
  const task = persistenceQueue.catch(() => {}).then(async () => {
    const { saveGroupLocally } = await import('../services/database');
    const { syncPending } = await import('../services/syncService');
    await saveGroupLocally(group);
    try {
      await syncPending();
    } catch (error) {
      console.warn('Group saved on this device and will sync when the cloud is available.', error?.code);
    }
  });
  persistenceQueue = task;
  task.catch(() => {});
  return task;
}

export function flushGroupPersistence() {
  return persistenceQueue;
}

export async function initializeGroupRepository() {
  const { getLocalGroups } = await import('../services/database');
  const stored = await getLocalGroups();
  for (const group of stored) {
    const index = groups.findIndex((item) => item.code === group.code);
    if (index >= 0) groups[index] = group;
    else groups.push(group);
  }
  return groups.length;
}

export async function listGroupsForUser(userId) {
  if (!userId) return [];
  try {
    const { isSupabaseConfigured } = await import('../services/supabase');
    if (isSupabaseConfigured) {
      const { pullGroupsForUser } = await import('../services/syncService');
      await pullGroupsForUser(userId);
    }
  } catch (error) {
    console.warn('Group list refresh failed. Showing saved groups.', error?.code);
  }
  await initializeGroupRepository();
  const { getLocalGroups } = await import('../services/database');
  const stored = await getLocalGroups();
  return stored
    .filter((group) => group.organizerId === userId || (group.participants || []).some((member) => member.id === userId))
    .sort((a, b) => new Date(b.deadlineAt || 0).getTime() - new Date(a.deadlineAt || 0).getTime());
}

function wrapUnexpected(action) {
  try {
    return action();
  } catch (error) {
    if (error instanceof GroupRuleError || error instanceof GroupRepositoryError) throw error;
    throw new GroupRepositoryError(error);
  }
}

function copyGroup(group) {
  return {
    ...group,
    participants: (group.participants ?? []).map((participant) => ({ ...participant })),
  };
}

function findStoredGroup(code) {
  const normalized = normalizeCode(code);
  return groups.find((group) => group.code === normalized) ?? null;
}

export function createGroup(details, now = new Date()) {
  return wrapUnexpected(() => {
    const input = details ?? {};
    const blocker = getCreateBlocker(
      {
        organizer: input.organizer,
        provider: getProviderById(input.providerId),
        deadlineAt: input.deadlineAt,
        groupName: input.groupName,
        deliveryNotes: input.deliveryNotes,
      },
      now,
    );
    if (blocker) {
      throw new GroupRuleError(blocker);
    }
    const code = generateCode((candidate) => findStoredGroup(candidate) !== null);
    const group = buildGroup({ ...input, code });
    groups.push(group);
    persistGroup(group);
    return copyGroup(group);
  });
}

export async function fetchGroupByCode(code, { refresh = false } = {}) {
  const local = findGroupByCode(code);
  if (local && !refresh) return local;
  if (!process.env.EXPO_PUBLIC_SUPABASE_URL) return local;
  if (local) {
    const { hasPendingGroup } = await import('../services/database');
    if (await hasPendingGroup(local.code)) return local;
  }

  const { isSupabaseConfigured, supabase } = await import('../services/supabase');
  if (!isSupabaseConfigured) return local;
  const normalized = normalizeCode(code);
  const { data: authData } = await supabase.auth.getUser();
  const currentUserId = authData.user?.id;

  let row = null;
  if (currentUserId) {
    const { data: membership, error: membershipError } = await supabase
      .from('group_members')
      .select('group_id')
      .eq('group_id', normalized)
      .eq('user_id', currentUserId)
      .maybeSingle();
    if (membershipError && !local) throw membershipError;

    if (membership) {
      const { data, error } = await supabase
        .from('group_orders')
        .select('*, group_members(user_id, display_name)')
        .eq('id', normalized)
        .maybeSingle();
      if (error) { if (local) return local; throw error; }
      row = data;
    }
  }

  if (!row) {
    const { data, error } = await supabase.rpc('lookup_group_by_code', { target_code: normalized });
    if (error) { if (local) return local; throw error; }
    row = Array.isArray(data) ? data[0] : data;
  }
  if (!row) return local;

  const group = {
    code: row.invitation_code,
    groupName: row.group_name,
    providerId: row.provider_id,
    deadline: row.deadline,
    deadlineAt: row.deadline_at,
    createdAt: row.created_at || local?.createdAt || null,
    updatedAt: row.updated_at || null,
    deliveryNotes: row.delivery_notes || '',
    organizerId: row.organizer_id,
    organizerName: row.organizer_name,
    status: row.status,
    participants: (row.group_members || []).map((member) => ({ id: member.user_id, name: member.display_name })),
  };
  const index = groups.findIndex((item) => item.code === group.code);
  if (index >= 0) groups[index] = group;
  else groups.push(group);
  const { cacheGroupLocally } = await import('../services/database');
  await cacheGroupLocally(group);
  return copyGroup(group);
}

export function findGroupByCode(code) {
  return wrapUnexpected(() => {
    const group = findStoredGroup(code);
    return group ? copyGroup(group) : null;
  });
}

export function getGroupDetails(code) {
  return wrapUnexpected(() => {
    const group = findStoredGroup(code);
    if (!group) {
      return null;
    }
    const provider = getProviderById(group.providerId);
    return { ...copyGroup(group), provider: provider ? { ...provider } : null };
  });
}

export function joinGroup(code, user, now = new Date()) {
  return wrapUnexpected(() => {
    if (!isValidUser(user)) {
      throw new GroupRuleError({
        reason: JOIN_BLOCKER.signedOut,
        message: 'Please sign in to join a group.',
      });
    }
    const group = findStoredGroup(code);
    const blocker = getJoinBlocker(
      group,
      user.userId,
      now,
      group ? getProviderById(group.providerId) : undefined,
    );
    if (blocker) {
      throw new GroupRuleError(blocker);
    }
    group.participants.push({ id: user.userId, name: user.displayName.trim() });
    persistGroup(group);
    return copyGroup(group);
  });
}

function closeGroup(code, user, status) {
  return wrapUnexpected(() => {
    const group = findStoredGroup(code);
    const blocker = getCloseBlocker(group, user);
    if (blocker) {
      throw new GroupRuleError(blocker);
    }
    group.status = status;
    persistGroup(group);
    return copyGroup(group);
  });
}

export function finalizeGroup(code, user) {
  return closeGroup(code, user, GROUP_STATUS.finalized);
}

export function cancelGroup(code, user) {
  return closeGroup(code, user, GROUP_STATUS.cancelled);
}

// Test support only: the real stored object, so tests can simulate corrupted or
// failing storage. Application code must never use this.
export function _storedGroupForTests(code) {
  return findStoredGroup(code);
}

export function subscribeToGroup(groupCode, onChange) {
  if (!process.env.EXPO_PUBLIC_SUPABASE_URL) return () => {};
  let activeChannel = null;
  let cancelled = false;
  import('../services/supabase').then(({ isSupabaseConfigured, supabase }) => {
    if (!isSupabaseConfigured || cancelled) return;
    activeChannel = supabase
      .channel(`group-${normalizeCode(groupCode)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'group_orders', filter: `id=eq.${normalizeCode(groupCode)}` }, onChange)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'group_members', filter: `group_id=eq.${normalizeCode(groupCode)}` }, onChange)
      .subscribe();
  });
  return () => {
    cancelled = true;
    if (activeChannel) import('../services/supabase').then(({ supabase }) => supabase.removeChannel(activeChannel));
  };
}
