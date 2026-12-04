// Run with: node --test "tests/*.test.mjs"
// Expiry, membership and restaurant-availability rules, and that every screen's
// ViewModel applies them the same way.
import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import './helpers/setup.mjs';

const { renderHook } = await import('react');
const model = await import('../src/models/group.js');
const repository = await import('../src/repositories/groupRepository.js');
const { getProviders } = await import('../src/repositories/restaurantRepository.js');
const { default: useJoin } = await import('../src/viewmodels/useJoinGroupOrderViewModel.js');
const { default: useDetails } = await import('../src/viewmodels/useGroupOrderDetailsViewModel.js');
const { default: useParticipants } = await import(
  '../src/viewmodels/useParticipantsInvitationsViewModel.js'
);

const {
  getGroupAccessBlocker,
  getGroupStatusLabel,
  getJoinBlocker,
  GroupRuleError,
  isGroupAcceptingMembers,
  JOIN_BLOCKER,
} = model;

const organizer = { userId: 'u1', displayName: 'Organizer' };
const guest = { userId: 'u2', displayName: 'Guest' };
const outsider = { userId: 'u3', displayName: 'Outsider' };
const HOUR = 60 * 60 * 1000;
const settle = () => new Promise((resolve) => setImmediate(resolve));

// offset < 0 makes a group whose deadline has already passed (created earlier).
const makeGroup = (offset = HOUR) =>
  repository.createGroup(
    {
      groupName: 'Friday Lunch',
      providerId: 'p1',
      deadline: 'Soon',
      deadlineAt: new Date(Date.now() + offset).toISOString(),
      organizer,
    },
    new Date(Date.now() - 2 * HOUR),
  );

// Makes the group's restaurant unavailable while `action` runs.
async function withRestaurantUnavailable(action) {
  const provider = getProviders().find((candidate) => candidate.providerId === 'p1');
  provider.isAvailable = false;
  try {
    return await action();
  } finally {
    provider.isAvailable = true;
  }
}

const isRule = (reason) => (error) => error instanceof GroupRuleError && error.reason === reason;

beforeEach((t) => {
  t.mock.method(console, 'error', () => {});
});

// --- Expiry -------------------------------------------------------------------

test('status label: an open group past its deadline is Expired, others keep their status', () => {
  const NOW = new Date(2026, 11, 1, 12, 0, 0);
  const open = (deadlineAt, status = 'Open') => ({ status, deadlineAt });
  const later = new Date(2026, 11, 1, 14, 0, 0).toISOString();
  const earlier = new Date(2026, 11, 1, 10, 0, 0).toISOString();

  assert.equal(getGroupStatusLabel(open(later), NOW), 'Open');
  assert.equal(getGroupStatusLabel(open(earlier), NOW), 'Expired');
  assert.equal(getGroupStatusLabel(open(NOW.toISOString()), NOW), 'Expired', 'exact deadline');
  assert.equal(getGroupStatusLabel(open(null), NOW), 'Open', 'no deadline never expires');
  assert.equal(getGroupStatusLabel(open(earlier, 'Finalized'), NOW), 'Finalized');
  assert.equal(getGroupStatusLabel(open(earlier, 'Cancelled'), NOW), 'Cancelled');

  assert.equal(isGroupAcceptingMembers(open(later), NOW), true);
  assert.equal(isGroupAcceptingMembers(open(earlier), NOW), false);
  assert.equal(isGroupAcceptingMembers(open(later, 'Finalized'), NOW), false);
});

test('all four screens treat an expired group the same way', async () => {
  const group = makeGroup(-HOUR);

  // Joining: blocked in the preview and rejected by the repository.
  const join = renderHook(() => useJoin({ user: guest, onJoined() {} }));
  join.view.setGroupCode(group.code);
  await join.view.findGroup();
  assert.equal(join.view.foundGroup.statusLabel, 'EXPIRED');
  assert.match(join.view.foundGroup.blockedMessage, /deadline has passed/);
  await join.view.confirmJoin();
  assert.throws(() => repository.joinGroup(group.code, guest), isRule(JOIN_BLOCKER.expired));

  // Details and Participants, for a member.
  const details = renderHook(() =>
    useDetails({ groupCode: group.code, user: organizer, onViewMenu() {}, onViewParticipants() {} }),
  );
  const participants = renderHook(() => useParticipants({ groupCode: group.code, user: organizer }));
  await settle();
  assert.equal(details.view.group.statusLabel, 'Expired');
  assert.equal(details.view.group.isOpen, false);
  assert.equal(participants.view.group.statusLabel, 'Expired');
  assert.equal(participants.view.group.isOpen, false);
  assert.match(participants.view.group.invitationNote, /deadline has passed/);

  // Nobody joined.
  assert.equal(repository.findGroupByCode(group.code).participants.length, 1);
});

test('an expired group can still be finalized or cancelled by its organizer', async () => {
  const group = makeGroup(-HOUR);
  const details = renderHook(() =>
    useDetails({ groupCode: group.code, user: organizer, onViewMenu() {}, onViewParticipants() {} }),
  );
  await settle();
  assert.equal(details.view.group.canManage, true);
  await details.view.finalize();
  assert.equal(details.view.group.statusLabel, 'Finalized');
});

test('a group that is still open shows Open on every screen', async () => {
  const group = makeGroup();
  const details = renderHook(() =>
    useDetails({ groupCode: group.code, user: organizer, onViewMenu() {}, onViewParticipants() {} }),
  );
  const participants = renderHook(() => useParticipants({ groupCode: group.code, user: organizer }));
  await settle();
  assert.equal(details.view.group.statusLabel, 'Open');
  assert.equal(details.view.group.isOpen, true);
  assert.equal(participants.view.group.statusLabel, 'Open');
  assert.equal(participants.view.group.isOpen, true);
});

// --- Membership ---------------------------------------------------------------

test('the access rule: only members, and signed-in users, may open a group', () => {
  const group = makeGroup();
  assert.equal(getGroupAccessBlocker(group, 'u1'), null);
  assert.match(getGroupAccessBlocker(null, 'u1').message, /not found/);
  assert.match(getGroupAccessBlocker(group, undefined).message, /sign in/);
  assert.match(getGroupAccessBlocker(group, 'u9').message, /Only people in this group/);
});

test('Details and Participants both block non-members and signed-out users', async () => {
  const group = makeGroup();
  const open = (user) => ({
    details: renderHook(() =>
      useDetails({ groupCode: group.code, user, onViewMenu() {}, onViewParticipants() {} }),
    ),
    participants: renderHook(() => useParticipants({ groupCode: group.code, user })),
  });

  for (const user of [outsider, null]) {
    const screens = open(user);
    await settle();
    for (const screen of [screens.details, screens.participants]) {
      assert.equal(screen.view.status, 'forbidden');
      assert.equal(screen.view.group, null);
      assert.ok(screen.view.blockedMessage.length > 0);
    }
  }

  const members = open(organizer);
  await settle();
  assert.equal(members.details.view.status, 'ready');
  assert.equal(members.participants.view.status, 'ready');
});

test('a person who joins can then open both screens', async () => {
  const group = makeGroup();
  const open = () => {
    const details = renderHook(() =>
      useDetails({ groupCode: group.code, user: outsider, onViewMenu() {}, onViewParticipants() {} }),
    );
    const participants = renderHook(() => useParticipants({ groupCode: group.code, user: outsider }));
    return { details, participants };
  };

  const before = open();
  await settle();
  assert.equal(before.details.view.status, 'forbidden');
  assert.equal(before.participants.view.status, 'forbidden');

  repository.joinGroup(group.code, outsider);
  const after = open();
  await settle();
  assert.equal(after.details.view.status, 'ready');
  assert.equal(after.participants.view.status, 'ready');
});

test('the organizer is a member, so creating a group opens its Details screen', async () => {
  const group = makeGroup();
  const details = renderHook(() =>
    useDetails({ groupCode: group.code, user: organizer, onViewMenu() {}, onViewParticipants() {} }),
  );
  await settle();
  assert.equal(details.view.status, 'ready');
  assert.equal(details.view.group.canManage, true);
});

// --- Restaurant availability ----------------------------------------------------

test('the join blocker: unavailable restaurant, with the rule order kept', () => {
  const group = { ...makeGroup(), participants: [{ id: 'u1', name: 'O' }] };
  const reason = (provider, userId = 'u2', now = new Date()) =>
    getJoinBlocker(group, userId, now, provider)?.reason;

  assert.equal(reason({ isAvailable: true }), undefined);
  assert.equal(reason({ isAvailable: false }), JOIN_BLOCKER.unavailableProvider);
  assert.equal(reason(null), JOIN_BLOCKER.unavailableProvider, 'restaurant no longer exists');
  assert.equal(reason(undefined), undefined, 'not checked when no restaurant data is given');

  // Group-level problems come first, then the restaurant, then the person.
  const afterDeadline = new Date(Date.now() + 2 * HOUR);
  assert.equal(reason({ isAvailable: false }, 'u2', afterDeadline), JOIN_BLOCKER.expired);
  assert.equal(
    getJoinBlocker({ ...group, status: 'Cancelled' }, 'u2', new Date(), { isAvailable: false })
      .reason,
    JOIN_BLOCKER.closed,
  );
  assert.equal(reason({ isAvailable: false }, 'u1'), JOIN_BLOCKER.unavailableProvider);
});

test('the repository refuses to join a group whose restaurant is unavailable', async () => {
  const group = makeGroup();
  await withRestaurantUnavailable(() => {
    assert.throws(
      () => repository.joinGroup(group.code, guest),
      (error) => isRule(JOIN_BLOCKER.unavailableProvider)(error) && /unavailable/.test(error.message),
    );
  });
  assert.equal(repository.findGroupByCode(group.code).participants.length, 1);

  // Once the restaurant is back, the same person can join.
  assert.equal(repository.joinGroup(group.code, guest).participants.length, 2);
});

test('a group whose restaurant no longer exists cannot be joined', () => {
  const group = makeGroup();
  repository._storedGroupForTests(group.code).providerId = 'gone';
  assert.throws(
    () => repository.joinGroup(group.code, guest),
    isRule(JOIN_BLOCKER.unavailableProvider),
  );
});

test('the join screen shows the restaurant problem in the preview and does not join', async () => {
  const group = makeGroup();
  const joined = [];
  const join = renderHook(() => useJoin({ user: guest, onJoined: (code) => joined.push(code) }));
  await withRestaurantUnavailable(async () => {
    join.view.setGroupCode(group.code);
    await join.view.findGroup();
    assert.match(join.view.foundGroup.blockedMessage, /restaurant is unavailable/);
    await join.view.confirmJoin();
  });
  assert.deepEqual(joined, []);
  assert.equal(repository.findGroupByCode(group.code).participants.length, 1);
});

test('the restaurant becomes unavailable between lookup and join', async () => {
  const group = makeGroup();
  const joined = [];
  const join = renderHook(() => useJoin({ user: guest, onJoined: (code) => joined.push(code) }));
  join.view.setGroupCode(group.code);
  await join.view.findGroup();
  assert.equal(join.view.foundGroup.blockedMessage, null);

  await withRestaurantUnavailable(() => join.view.confirmJoin());
  assert.match(join.view.foundGroup.blockedMessage, /restaurant is unavailable/);
  assert.deepEqual(joined, []);
  assert.equal(join.view.isBusy, false);
});

test('the invitation note on Participants explains an unavailable restaurant', async () => {
  const group = makeGroup();
  const participants = renderHook(() => useParticipants({ groupCode: group.code, user: organizer }));
  await withRestaurantUnavailable(async () => {
    await participants.view.retry();
    assert.match(participants.view.group.invitationNote, /restaurant is unavailable/);
  });
});

test('regression: an available restaurant still allows joining', () => {
  const group = makeGroup();
  assert.equal(repository.joinGroup(group.code, guest).participants.length, 2);
});
