// Run with: node --test "tests/*.test.mjs"
// How the ViewModels behave with the repository's error contract: rule violations
// are GroupRuleError (shown to the user), anything else is generic.
import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import './helpers/setup.mjs';

const { renderHook } = await import('react');
const repository = await import('../src/repositories/groupRepository.js');
const { MAX_PARTICIPANTS } = await import('../src/models/group.js');
const { default: useCreate } = await import('../src/viewmodels/useCreateGroupOrderViewModel.js');
const { default: useJoin } = await import('../src/viewmodels/useJoinGroupOrderViewModel.js');
const { default: useDetails } = await import('../src/viewmodels/useGroupOrderDetailsViewModel.js');
const { default: useParticipants } = await import(
  '../src/viewmodels/useParticipantsInvitationsViewModel.js'
);

const organizer = { userId: 'u1', displayName: 'Organizer' };
const guest = { userId: 'u2', displayName: 'Guest' };
const noName = { userId: 'u1' }; // has an id but is not a complete user
const HOUR = 60 * 60 * 1000;

const makeGroup = () =>
  repository.createGroup({
    groupName: 'Friday Lunch',
    providerId: 'p1',
    deadline: 'Soon',
    deadlineAt: new Date(Date.now() + HOUR).toISOString(),
    organizer,
  });

const person = (n) => ({ userId: `p${n}`, displayName: `Person ${n}` });
const fillTo = (group, count) => {
  for (let n = 2; n <= count; n += 1) repository.joinGroup(group.code, person(n));
};
const settle = () => new Promise((resolve) => setImmediate(resolve));

beforeEach((t) => {
  t.mock.method(console, 'error', () => {});
});

// --- Join -----------------------------------------------------------------

function joinSetup(user = guest) {
  const joined = [];
  const hook = renderHook(() => useJoin({ user, onJoined: (code) => joined.push(code) }));
  return { hook, joined };
}

async function find(hook, code) {
  hook.view.setGroupCode(code);
  await hook.view.findGroup();
}

test('join: a full group is blocked in the preview with a clear message', async () => {
  const group = makeGroup();
  fillTo(group, MAX_PARTICIPANTS);
  const { hook, joined } = joinSetup();
  await find(hook, group.code);
  assert.match(hook.view.foundGroup.blockedMessage, /full \(20 participants\)/);
  await hook.view.confirmJoin();
  assert.deepEqual(joined, []);
});

test('join: the last free slot can be taken', async () => {
  const group = makeGroup();
  fillTo(group, MAX_PARTICIPANTS - 1);
  const { hook, joined } = joinSetup();
  await find(hook, group.code);
  assert.equal(hook.view.foundGroup.blockedMessage, null);
  await hook.view.confirmJoin();
  assert.deepEqual(joined, [group.code]);
  assert.equal(repository.findGroupByCode(group.code).participants.length, MAX_PARTICIPANTS);
});

test('join: the group fills up between lookup and join', async () => {
  const group = makeGroup();
  fillTo(group, MAX_PARTICIPANTS - 1);
  const { hook, joined } = joinSetup();
  await find(hook, group.code);
  repository.joinGroup(group.code, person(50)); // someone else takes the last slot
  await hook.view.confirmJoin();
  assert.match(hook.view.foundGroup.blockedMessage, /full/);
  assert.deepEqual(joined, []);
  assert.equal(hook.view.isBusy, false);
});

test('join: an incomplete user gets the sign-in rule message, not a crash', async () => {
  const group = makeGroup();
  const { hook, joined } = joinSetup({ userId: 'u7' });
  await find(hook, group.code);
  await hook.view.confirmJoin();
  assert.match(hook.view.formError, /sign in to join/);
  assert.deepEqual(joined, []);
  assert.equal(repository.findGroupByCode(group.code).participants.length, 1);
});

test('join: an unexpected repository failure shows the generic message', async () => {
  const group = makeGroup();
  const { hook, joined } = joinSetup();
  await find(hook, group.code);
  Object.freeze(repository._storedGroupForTests(group.code).participants);
  await hook.view.confirmJoin();
  assert.match(hook.view.formError, /went wrong while joining/);
  assert.doesNotMatch(hook.view.formError, /TypeError|read only|frozen/i);
  assert.deepEqual(joined, []);
});

// --- Details ----------------------------------------------------------------

async function detailsSetup(code, user = organizer) {
  const hook = renderHook(() =>
    useDetails({ groupCode: code, user, onViewMenu() {}, onViewParticipants() {} }),
  );
  await settle();
  return hook;
}

test('details: rule messages from the repository are shown as they are', async () => {
  const group = makeGroup();
  const hook = await detailsSetup(group.code, guest);
  await hook.view.finalize();
  assert.equal(hook.view.actionError, 'Only the organizer can do this.');
  assert.equal(hook.view.isBusy, false);
});

test('details: an incomplete user gets the sign-in rule message and nothing changes', async () => {
  const group = makeGroup();
  const hook = await detailsSetup(group.code, noName);
  await hook.view.cancel();
  assert.equal(hook.view.actionError, 'Please sign in to manage this group.');
  assert.equal(repository.findGroupByCode(group.code).status, 'Open');
});

test('details: an unexpected repository failure shows the generic message', async () => {
  const group = makeGroup();
  const hook = await detailsSetup(group.code);
  Object.freeze(repository._storedGroupForTests(group.code));
  await hook.view.finalize();
  assert.match(hook.view.actionError, /went wrong while finalizing/);
  assert.doesNotMatch(hook.view.actionError, /TypeError|read only|frozen/i);
});

test('details: the loaded group is a snapshot, so storage changes do not leak in silently', async () => {
  const group = makeGroup();
  const hook = await detailsSetup(group.code);
  assert.equal(hook.view.group.participantCount, 1);

  repository.joinGroup(group.code, guest); // another device joins
  assert.equal(hook.view.group.participantCount, 1, 'unchanged until the screen reloads');

  await hook.view.retry();
  assert.equal(hook.view.group.participantCount, 2);
});

// --- Participants -----------------------------------------------------------

test('participants: a full group explains that nobody new can join', async () => {
  const group = makeGroup();
  fillTo(group, MAX_PARTICIPANTS);
  const hook = renderHook(() => useParticipants({ groupCode: group.code, user: organizer }));
  await settle();
  assert.equal(hook.view.group.participantCount, MAX_PARTICIPANTS);
  assert.match(hook.view.group.invitationNote, /full/);
});

// --- Create -----------------------------------------------------------------

function createSetup(user = organizer) {
  const created = [];
  const hook = renderHook(() =>
    useCreate({ providerId: 'p1', user, onCreated: (code) => created.push(code) }),
  );
  hook.view.setGroupName('  Friday Lunch  ');
  hook.view.setDeadline('Tomorrow at 2:00 PM');
  hook.view.setDeliveryNotes('  Gate 2  ');
  return { hook, created };
}

test('create: the stored group has the trimmed name and notes', async () => {
  const { hook, created } = createSetup();
  await hook.view.submit();
  const group = repository.findGroupByCode(created[0]);
  assert.equal(group.groupName, 'Friday Lunch');
  assert.equal(group.deliveryNotes, 'Gate 2');
});

test('create: an incomplete user gets the sign-in rule message and nothing is created', async () => {
  const { hook, created } = createSetup(noName);
  await hook.view.submit();
  assert.equal(hook.view.formError, 'Please sign in to create a group.');
  assert.deepEqual(created, []);
  assert.equal(hook.view.isSubmitting, false);
});

test('create: an unexpected repository failure shows the generic message', async (t) => {
  const { hook, created } = createSetup();
  t.mock.method(Math, 'random', () => {
    throw new TypeError('random is broken');
  });
  await hook.view.submit();
  assert.match(hook.view.formError, /went wrong while creating/);
  assert.doesNotMatch(hook.view.formError, /TypeError|broken/);
  assert.deepEqual(created, []);
});
