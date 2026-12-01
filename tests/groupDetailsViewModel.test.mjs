// Run with: node --test "tests/*.test.mjs"
import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import './helpers/setup.mjs';

const { renderHook } = await import('react');
const repository = await import('../src/repositories/groupRepository.js');
const { default: useViewModel } = await import(
  '../src/viewmodels/useGroupOrderDetailsViewModel.js'
);

const organizer = { userId: 'u1', displayName: 'Organizer' };
const guest = { userId: 'u2', displayName: 'Guest' };
const HOUR = 60 * 60 * 1000;

// Returns the stored group itself (not a copy), so tests can simulate bad data.
const makeGroup = () => {
  const created = repository.createGroup({
    groupName: 'Friday Lunch',
    providerId: 'p1',
    deadline: 'Soon',
    deadlineAt: new Date(Date.now() + HOUR).toISOString(),
    organizer,
  });
  return repository._storedGroupForTests(created.code);
};

const settle = () => new Promise((resolve) => setImmediate(resolve));

// Mounts the ViewModel and waits for the first load to finish.
async function setup({ code, user = organizer, onViewMenu, onViewParticipants } = {}) {
  const calls = { menu: [], participants: 0 };
  const props = { code };
  const hook = renderHook(() =>
    useViewModel({
      groupCode: props.code,
      user,
      onViewMenu: onViewMenu ?? ((providerId) => calls.menu.push(providerId)),
      onViewParticipants: onViewParticipants ?? (() => (calls.participants += 1)),
    }),
  );
  await settle();
  return { hook, calls, props };
}

beforeEach((t) => {
  t.mock.method(console, 'error', () => {});
});

test('starts in the loading state, then shows the group', async () => {
  const group = makeGroup();
  const props = { code: group.code };
  const hook = renderHook(() =>
    useViewModel({ groupCode: props.code, user: organizer, onViewMenu() {}, onViewParticipants() {} }),
  );
  assert.equal(hook.view.isLoading, true);
  assert.equal(hook.view.group, null);

  await settle();
  const { status, group: shown } = hook.view;
  assert.equal(status, 'ready');
  assert.equal(shown.code, group.code);
  assert.equal(shown.groupName, 'Friday Lunch');
  assert.equal(shown.restaurantName.length > 0, true);
  assert.equal(shown.statusLabel, 'Open');
  assert.equal(shown.participantCount, 1);
  assert.deepEqual(shown.participants[0], { id: 'u1', name: 'Organizer', initial: 'O' });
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

test('organizer sees manage actions only while the group is open', async () => {
  const group = makeGroup();
  repository.joinGroup(group.code, guest); // only members can open the screen
  assert.equal((await setup({ code: group.code })).hook.view.group.canManage, true);
  assert.equal((await setup({ code: group.code, user: guest })).hook.view.group.canManage, false);
  // Signed-out users cannot open the group at all.
  const signedOut = (await setup({ code: group.code, user: null })).hook.view;
  assert.equal(signedOut.status, 'forbidden');
  assert.equal(signedOut.group, null);
});

test('finalize updates the group and ignores a double tap', async () => {
  const group = makeGroup();
  const { hook } = await setup({ code: group.code });

  const first = hook.view.finalize();
  assert.equal(hook.view.isFinalizing, true);
  assert.equal(hook.view.isBusy, true);
  await Promise.all([first, hook.view.finalize()]);

  assert.equal(hook.view.group.statusLabel, 'Finalized');
  assert.equal(hook.view.group.isOpen, false);
  assert.equal(hook.view.group.canManage, false);
  assert.equal(hook.view.actionError, null);
  assert.equal(hook.view.isBusy, false);
});

test('cancel updates the group', async () => {
  const group = makeGroup();
  const { hook } = await setup({ code: group.code });
  await hook.view.cancel();
  assert.equal(hook.view.group.statusLabel, 'Cancelled');
  assert.equal(hook.view.isCancelling, false);
});

test('a non-organizer cannot finalize and sees the rule message', async () => {
  const group = makeGroup();
  const { hook } = await setup({ code: group.code, user: guest });
  await hook.view.finalize();
  assert.match(hook.view.actionError, /Only the organizer/);
  assert.equal(repository.findGroupByCode(group.code).status, 'Open');
});

test('a group closed elsewhere refreshes and explains why the action failed', async () => {
  const group = makeGroup();
  const { hook } = await setup({ code: group.code });
  repository.cancelGroup(group.code, organizer);
  await hook.view.finalize();
  assert.equal(hook.view.group.statusLabel, 'Cancelled');
  assert.match(hook.view.actionError, /already cancelled/);
});

test('signed-out user gets a sign-in message and nothing changes', async () => {
  const group = makeGroup();
  const { hook } = await setup({ code: group.code, user: null });
  await hook.view.finalize();
  assert.match(hook.view.actionError, /sign in/);
  assert.equal(repository.findGroupByCode(group.code).status, 'Open');
});

test('an unexpected action failure shows a friendly message and allows a retry', async () => {
  const group = makeGroup();
  // Freezing the stored group makes the repository throw when it closes it.
  const { hook } = await setup({ code: group.code });
  Object.freeze(group);
  await hook.view.cancel();
  assert.match(hook.view.actionError, /went wrong while cancelling/);
  assert.equal(hook.view.isBusy, false);
});

test('menu and participants links call the navigation callbacks', async () => {
  const group = makeGroup();
  const { hook, calls } = await setup({ code: group.code });
  assert.equal(hook.view.group.canViewMenu, true);
  hook.view.openMenu();
  hook.view.openParticipants();
  assert.deepEqual(calls.menu, ['p1']);
  assert.equal(calls.participants, 1);
});

test('a group whose restaurant is gone cannot open the menu', async () => {
  const group = makeGroup();
  group.providerId = 'gone';
  const { hook, calls } = await setup({ code: group.code });
  assert.equal(hook.view.group.restaurantName, 'Unknown restaurant');
  assert.equal(hook.view.group.canViewMenu, false);
  hook.view.openMenu();
  assert.match(hook.view.actionError, /menu is unavailable/);
  assert.deepEqual(calls.menu, []);
});

test('navigation failures are reported instead of crashing', async () => {
  const group = makeGroup();
  const boom = () => {
    throw new Error('navigation');
  };
  const { hook } = await setup({ code: group.code, onViewMenu: boom, onViewParticipants: boom });
  hook.view.openMenu();
  assert.match(hook.view.actionError, /could not open the menu/);
  hook.view.openParticipants();
  assert.match(hook.view.actionError, /could not open the participants/);
});

test('empty and incomplete participant lists are handled', async () => {
  const group = makeGroup();
  group.participants = [];
  const { hook } = await setup({ code: group.code });
  // Nobody is in the group, so even the organizer is treated as outside it.
  assert.equal(hook.view.status, 'forbidden');
  assert.equal(hook.view.group, null);

  group.participants = [{ id: 'u1' }, { id: 'u8', name: ' zed ' }];
  await hook.view.retry();
  assert.deepEqual(
    hook.view.group.participants.map((participant) => [participant.name, participant.initial]),
    [['Unknown participant', 'U'], ['zed', 'Z']],
  );
});

test('no state updates or refresh after the screen is left during an action', async () => {
  const group = makeGroup();
  const { hook } = await setup({ code: group.code });
  const pending = hook.view.finalize();
  hook.unmount();
  await pending;
  assert.equal(repository.findGroupByCode(group.code).status, 'Finalized');
});
