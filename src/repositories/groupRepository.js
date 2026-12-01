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
    return copyGroup(group);
  });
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
