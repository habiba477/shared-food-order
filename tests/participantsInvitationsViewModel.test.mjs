// Run with: node --test "tests/*.test.mjs"
import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import './helpers/setup.mjs';

const { renderHook } = await import('react');
const repository = await import('../src/repositories/groupRepository.js');
const { getParticipantsBlocker } = await import('../src/models/group.js');
const { default: useViewModel } = await import(
  '../src/viewmodels/useParticipantsInvitationsViewModel.js'
);

const organizer = { userId: 'u1', displayName: 'Organizer' };
const guest = { userId: 'u2', displayName: 'Guest' };
const stranger = { userId: 'u3', displayName: 'Stranger' };
const HOUR = 60 * 60 * 1000;

// Returns the stored group itself (not a copy), so tests can simulate bad data.
const makeGroup = (offset = HOUR) => {
  const created = repository.createGroup(
    {
      groupName: 'Friday Lunch',
      providerId: 'p1',
      deadline: 'Soon',
      deadlineAt: new Date(Date.now() + offset).toISOString(),
      organizer,
    },
    new Date(Date.now() - 2 * HOUR),
  );
  return repository._storedGroupForTests(created.code);
};

const settle = () => new Promise((resolve) => setImmediate(resolve));

// Mounts the ViewModel and waits for the first load to finish.
async function setup({ code, user = organizer } = {}) {
  const props = { code };
  const hook = renderHook(() => useViewModel({ groupCode: props.code, user }));
  await settle();
  return { hook, props };
}

beforeEach((t) => {
  t.mock.method(console, 'error', () => {});
});

test('starts loading, then shows the group, invitation code and participants', async () => {
  const group = makeGroup();
  repository.joinGroup(group.code, guest);
  const hook = renderHook(() => useViewModel({ groupCode: group.code, user: organizer }));
  assert.equal(hook.view.isLoading, true);
  assert.equal(hook.view.group, null);

  await settle();
  const shown = hook.view.group;
  assert.equal(hook.view.status, 'ready');
  assert.equal(shown.code, group.code);
  assert.equal(shown.groupName, 'Friday Lunch');
  assert.equal(shown.statusLabel, 'Open');
  assert.equal(shown.isOpen, true);
  assert.equal(shown.invitationNote, null);
  assert.equal(shown.participantCount, 2);
  assert.deepEqual(
    shown.participants.map(({ name, initial, isOrganizer }) => [name, initial, isOrganizer]),
    [['Organizer', 'O', true], ['Guest', 'G', false]],
  );
});

test('missing or malformed codes show the not-found state', async () => {
  for (const code of ['ZZZZZZ', 'abc', '', undefined, null]) {
    const { hook } = await setup({ code });
    assert.equal(hook.view.status, 'notFound', `code ${String(code)}`);
    assert.equal(hook.view.group, null);
    assert.equal(hook.view.isLoading, false);
  }
});

test('a load failure shows the error state, and retry recovers', async () => {
  const group = makeGroup();
  Object.defineProperty(group, 'groupName', {
    enumerable: true,
    configurable: true,
    get() {
      throw new Error('storage down');
    },
  });
  const { hook } = await setup({ code: group.code });
  assert.equal(hook.view.status, 'error');
  assert.equal(hook.view.group, null);

  Object.defineProperty(group, 'groupName', { value: 'Friday Lunch', enumerable: true });
  await hook.view.retry();
  assert.equal(hook.view.status, 'ready');
});

test('changing the group code loads the new group', async () => {
  const first = makeGroup();
  const second = makeGroup();
  const { hook, props } = await setup({ code: first.code });
  assert.equal(hook.view.group.code, first.code);

  props.code = second.code;
  hook.view; // re-render runs the effect for the new code
  await settle();
  assert.equal(hook.view.group.code, second.code);
});

test('the organizer is flagged, a regular participant is not', async () => {
  const group = makeGroup();
  repository.joinGroup(group.code, guest);
  assert.equal((await setup({ code: group.code })).hook.view.group.isOrganizer, true);
  assert.equal((await setup({ code: group.code, user: guest })).hook.view.group.isOrganizer, false);
});

test('people outside the group cannot see its participants', async () => {
  const group = makeGroup();
  const cases = [
    [stranger, /Only people in this group/],
    [null, /sign in/],
  ];
  for (const [user, message] of cases) {
    const { hook } = await setup({ code: group.code, user });
    assert.equal(hook.view.status, 'forbidden');
    assert.equal(hook.view.group, null);
    assert.match(hook.view.blockedMessage, message);
  }
});

test('the permission rule in the model', () => {
  const group = makeGroup();
  assert.equal(getParticipantsBlocker(group, organizer.userId), null);
  assert.match(getParticipantsBlocker(null, organizer.userId).message, /not found/);
  assert.match(getParticipantsBlocker(group, undefined).message, /sign in/);
  assert.match(getParticipantsBlocker(group, 'u9').message, /Only people in this group/);
  assert.match(getParticipantsBlocker({ participants: undefined }, 'u9').message, /Only people/);
});

test('a closed or expired group explains that nobody new can join', async () => {
  const closed = makeGroup();
  repository.cancelGroup(closed.code, organizer);
  const { hook: closedHook } = await setup({ code: closed.code });
  assert.equal(closedHook.view.group.statusLabel, 'Cancelled');
  assert.equal(closedHook.view.group.isOpen, false);
  assert.match(closedHook.view.group.invitationNote, /cancelled/);

  const expired = makeGroup(-HOUR);
  const { hook: expiredHook } = await setup({ code: expired.code });
  assert.match(expiredHook.view.group.invitationNote, /deadline has passed/);
});

test('incomplete participant data is handled', async () => {
  const group = makeGroup();
  group.participants = [{ id: 'u1' }, { id: 'u1', name: ' zed ' }];
  const { hook } = await setup({ code: group.code });
  assert.deepEqual(
    hook.view.group.participants.map(({ name, initial }) => [name, initial]),
    [['Unknown participant', 'U'], ['zed', 'Z']],
  );
  const keys = hook.view.group.participants.map((participant) => participant.key);
  assert.equal(new Set(keys).size, 2, 'keys stay unique even with duplicate ids');
});

test('a group with no participants cannot be viewed, and does not crash', async () => {
  const group = makeGroup();
  group.participants = [];
  // Nobody is in the group, so even the organizer is treated as outside it.
  const { hook } = await setup({ code: group.code });
  assert.equal(hook.view.status, 'forbidden');

  group.participants = undefined;
  await hook.view.retry();
  assert.equal(hook.view.status, 'forbidden');
});

test('results that arrive after leaving the screen are ignored', async () => {
  const group = makeGroup();
  const hook = renderHook(() => useViewModel({ groupCode: group.code, user: organizer }));
  hook.unmount();
  await settle();
  assert.equal(hook.view.status, 'loading');
});
