// Group model: data structure, statuses, invitation codes and the rules for
// creating, joining and closing groups. No storage and no UI.

export const GROUP_STATUS = {
  open: 'Open',
  finalized: 'Finalized',
  cancelled: 'Cancelled',
};

// Characters that are easy to confuse (I, O, 0, 1) are left out of codes.
export const CODE_CHARACTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const CODE_LENGTH = 6;

export const GROUP_NAME_MIN_LENGTH = 3;
export const GROUP_NAME_MAX_LENGTH = 40;
export const DELIVERY_NOTES_MAX_LENGTH = 200;
// Includes the organizer.
export const MAX_PARTICIPANTS = 20;

export const JOIN_BLOCKER = {
  notFound: 'not_found',
  closed: 'closed',
  expired: 'expired',
  duplicate: 'duplicate',
  full: 'full',
  signedOut: 'signed_out',
  unavailableProvider: 'unavailable_provider',
};

export const CLOSE_BLOCKER = {
  signedOut: 'signed_out',
  notFound: 'not_found',
  notOrganizer: 'not_organizer',
  alreadyClosed: 'already_closed',
};

export const CREATE_BLOCKER = {
  signedOut: 'signed_out',
  noProvider: 'no_provider',
  unavailableProvider: 'unavailable_provider',
  invalidName: 'invalid_name',
  invalidNotes: 'invalid_notes',
  invalidDeadline: 'invalid_deadline',
  pastDeadline: 'past_deadline',
};

// Thrown when a business rule forbids an action. `message` is safe to show users.
export class GroupRuleError extends Error {
  constructor({ reason, message }) {
    super(message);
    this.name = 'GroupRuleError';
    this.reason = reason;
  }
}

// Thrown by the repository when something unexpected fails (not a rule). The
// original error is kept in `cause`; `message` is safe to show users.
export class GroupRepositoryError extends Error {
  constructor(cause) {
    super('Something went wrong while working with this group. Please try again.');
    this.name = 'GroupRepositoryError';
    this.cause = cause;
  }
}

// A user is valid when it has an id and a display name.
export function isValidUser(user) {
  if (user === null || typeof user !== 'object') return false;
  const { userId, displayName } = user;
  return (
    typeof userId === 'string' &&
    userId.trim() !== '' &&
    typeof displayName === 'string' &&
    displayName.trim() !== ''
  );
}

// Returns a message if the group name breaks the rules, or null if it is fine.
// The name is judged after trimming.
export function getGroupNameError(groupName) {
  const value = typeof groupName === 'string' ? groupName.trim() : '';
  if (!value) return 'Please enter a group name.';
  if (value.length < GROUP_NAME_MIN_LENGTH) {
    return `Group name should be at least ${GROUP_NAME_MIN_LENGTH} characters.`;
  }
  if (value.length > GROUP_NAME_MAX_LENGTH) {
    return `Group name should be ${GROUP_NAME_MAX_LENGTH} characters or fewer.`;
  }
  return null;
}

// Delivery notes are optional, so missing notes are fine.
export function getDeliveryNotesError(deliveryNotes) {
  if (deliveryNotes === undefined || deliveryNotes === null) return null;
  if (typeof deliveryNotes !== 'string') return 'Delivery notes must be text.';
  if (deliveryNotes.trim().length > DELIVERY_NOTES_MAX_LENGTH) {
    return `Delivery notes should be ${DELIVERY_NOTES_MAX_LENGTH} characters or fewer.`;
  }
  return null;
}

export function normalizeCode(code) {
  return String(code ?? '').trim().toUpperCase();
}

export function generateCode(isTaken, random = Math.random) {
  let code;
  do {
    code = Array.from(
      { length: CODE_LENGTH },
      () => CODE_CHARACTERS[Math.floor(random() * CODE_CHARACTERS.length)],
    ).join('');
  } while (isTaken(code));
  return code;
}

// Returns why this group cannot be created, or null if it can.
export function getCreateBlocker(
  { organizer, provider, deadlineAt, groupName, deliveryNotes },
  now = new Date(),
) {
  if (!isValidUser(organizer)) {
    return { reason: CREATE_BLOCKER.signedOut, message: 'Please sign in to create a group.' };
  }
  if (!provider) {
    return {
      reason: CREATE_BLOCKER.noProvider,
      message: 'No restaurant selected. Go back and choose a restaurant first.',
    };
  }
  if (!provider.isAvailable) {
    return {
      reason: CREATE_BLOCKER.unavailableProvider,
      message: 'This restaurant is unavailable right now. Go back and choose another one.',
    };
  }
  const nameError = getGroupNameError(groupName);
  if (nameError) {
    return { reason: CREATE_BLOCKER.invalidName, message: nameError };
  }
  const notesError = getDeliveryNotesError(deliveryNotes);
  if (notesError) {
    return { reason: CREATE_BLOCKER.invalidNotes, message: notesError };
  }
  if (!deadlineAt || Number.isNaN(new Date(deadlineAt).getTime())) {
    return {
      reason: CREATE_BLOCKER.invalidDeadline,
      message: 'Please enter a valid order deadline.',
    };
  }
  if (isGroupExpired({ deadlineAt }, now)) {
    return {
      reason: CREATE_BLOCKER.pastDeadline,
      message: 'The deadline must be in the future. Choose a later time.',
    };
  }
  return null;
}

// The shape of a new group. The organizer is its first participant.
// `deadline` is the display text; `deadlineAt` is the ISO time used by the rules.
export function buildGroup({
  code,
  groupName,
  providerId,
  deadline,
  deadlineAt,
  deliveryNotes = '',
  organizer,
}) {
  return {
    code,
    groupName: groupName.trim(),
    providerId,
    deadline,
    deadlineAt,
    deliveryNotes: (deliveryNotes ?? '').trim(),
    organizerId: organizer.userId,
    organizerName: organizer.displayName.trim(),
    status: GROUP_STATUS.open,
    participants: [{ id: organizer.userId, name: organizer.displayName.trim() }],
  };
}

// Returns why this user cannot finalize or cancel the group, or null if they can.
export function getCloseBlocker(group, user) {
  if (!isValidUser(user)) {
    return {
      reason: CLOSE_BLOCKER.signedOut,
      message: 'Please sign in to manage this group.',
    };
  }
  if (!group) return { reason: CLOSE_BLOCKER.notFound, message: 'Group not found.' };
  if (group.organizerId !== user.userId) {
    return { reason: CLOSE_BLOCKER.notOrganizer, message: 'Only the organizer can do this.' };
  }
  if (group.status !== GROUP_STATUS.open) {
    return {
      reason: CLOSE_BLOCKER.alreadyClosed,
      message: `This group is already ${group.status.toLowerCase()}.`,
    };
  }
  return null;
}

// A group without a stored deadline never expires.
export function isGroupExpired(group, now = new Date()) {
  if (!group?.deadlineAt) return false;
  return new Date(group.deadlineAt).getTime() <= now.getTime();
}

// Only people in the group may open it or see who is in it.
function getMemberBlocker(group, userId, messages) {
  if (!group) return { message: 'Group not found.' };
  if (!userId) return { message: messages.signedOut };
  if (!(group.participants ?? []).some((participant) => participant?.id === userId)) {
    return { message: messages.notMember };
  }
  return null;
}

// Returns why this user cannot open the group's screens, or null if they can.
export function getGroupAccessBlocker(group, userId) {
  return getMemberBlocker(group, userId, {
    signedOut: 'Please sign in to view this group.',
    notMember: 'Only people in this group can view it.',
  });
}

// Returns why this user cannot see who is in the group, or null if they can.
export function getParticipantsBlocker(group, userId) {
  return getMemberBlocker(group, userId, {
    signedOut: "Please sign in to view this group's participants.",
    notMember: 'Only people in this group can see its participants.',
  });
}

// What to show as the group's status. An open group whose deadline has passed
// is shown as expired everywhere, matching the rule that blocks new joins.
export function getGroupStatusLabel(group, now = new Date()) {
  if (group.status === GROUP_STATUS.open && isGroupExpired(group, now)) return 'Expired';
  return group.status;
}

// True while a group is open and its deadline has not passed.
export function isGroupAcceptingMembers(group, now = new Date()) {
  return group.status === GROUP_STATUS.open && !isGroupExpired(group, now);
}

// Returns why this user cannot join the group, or null if they can.
// `provider` is the group's restaurant. When it is left out, the restaurant is
// not checked; when it is null, the restaurant no longer exists.
export function getJoinBlocker(group, userId, now = new Date(), provider = group?.provider) {
  if (!group) {
    return {
      reason: JOIN_BLOCKER.notFound,
      message: 'Group not found. Check the code and try again.',
    };
  }
  if (group.status !== GROUP_STATUS.open) {
    return {
      reason: JOIN_BLOCKER.closed,
      message: `This group is ${group.status.toLowerCase()} and can no longer be joined.`,
    };
  }
  if (isGroupExpired(group, now)) {
    return {
      reason: JOIN_BLOCKER.expired,
      message: "This group's order deadline has passed, so it can no longer be joined.",
    };
  }
  if (provider !== undefined && !provider?.isAvailable) {
    return {
      reason: JOIN_BLOCKER.unavailableProvider,
      message: "This group's restaurant is unavailable right now, so it can't be joined.",
    };
  }
  const participantIds = new Set((group.participants ?? []).map((participant) => participant?.id));
  if (userId != null && participantIds.has(userId)) {
    return {
      reason: JOIN_BLOCKER.duplicate,
      message:
        group.organizerId === userId
          ? 'You created this group, so you are already in it.'
          : 'You have already joined this group.',
    };
  }
  // Counting unique ids means a repeated id never uses up a second slot.
  if (participantIds.size >= MAX_PARTICIPANTS) {
    return {
      reason: JOIN_BLOCKER.full,
      message: `This group is full (${MAX_PARTICIPANTS} participants), so it can no longer be joined.`,
    };
  }
  return null;
}
