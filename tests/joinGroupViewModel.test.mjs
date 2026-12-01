// Run with: node --test "tests/*.test.mjs"
import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import './helpers/setup.mjs';

const { renderHook } = await import('react');
const { camera } = await import('expo-camera');
const { native } = await import('react-native');
const repository = await import('../src/repositories/groupRepository.js');
const { INVALID_QR_ERROR } = await import('../src/utils/invitationQr.js');
const { default: useViewModel } = await import('../src/viewmodels/useJoinGroupOrderViewModel.js');

const organizer = { userId: 'u1', displayName: 'Organizer' };
const guest = { userId: 'u2', displayName: 'Guest' };
const HOUR = 60 * 60 * 1000;

// A negative offset gives an already-expired group, so it is created as of an
// earlier time, before that deadline passed.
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
  // The stored group itself, so tests can check what was really saved.
  return repository._storedGroupForTests(created.code);
};

function setup({ user = guest, onJoined } = {}) {
  const joined = [];
  const hook = renderHook(() =>
    useViewModel({ user, onJoined: onJoined ?? ((code) => joined.push(code)) }),
  );
  return { hook, joined };
}

async function find(hook, code) {
  hook.view.setGroupCode(code);
  await hook.view.findGroup();
}

beforeEach((t) => {
  t.mock.method(console, 'error', () => {});
  Object.assign(camera, {
    permission: { granted: true, canAskAgain: true },
    requests: 0,
    checks: 0,
    request: async () => {},
  });
  native.openSettings = async () => {};
});

test('invalid code shows a field error, and editing clears it', async () => {
  const { hook } = setup();
  await find(hook, 'abc');
  assert.match(hook.view.errors.groupCode, /6 characters/);
  assert.equal(hook.view.foundGroup, null);
  hook.view.setGroupCode('abcd');
  assert.deepEqual(hook.view.errors, {});
});

test('nonexistent group', async () => {
  const { hook } = setup();
  await find(hook, 'ZZZZZZ');
  assert.match(hook.view.errors.groupCode, /Group not found/);
  assert.equal(hook.view.isBusy, false);
});

test('find then join calls onJoined once, even on a double tap', async () => {
  const group = makeGroup();
  const { hook, joined } = setup();
  await find(hook, group.code);
  assert.equal(hook.view.foundGroup.blockedMessage, null);
  assert.equal(hook.view.foundGroup.statusLabel, 'OPEN');

  const { confirmJoin } = hook.view;
  const first = confirmJoin();
  assert.equal(hook.view.isJoining, true);
  await Promise.all([first, confirmJoin()]);
  await hook.view.confirmJoin();

  assert.deepEqual(joined, [group.code]);
  assert.equal(group.participants.length, 2);
  assert.equal(hook.view.formError, null);
});

test('a second search is ignored while one is running', async () => {
  const group = makeGroup();
  const { hook } = setup();
  hook.view.setGroupCode(group.code);
  const first = hook.view.findGroup();
  assert.equal(hook.view.isSearching, true);
  hook.view.setGroupCode('CHANGED');
  await Promise.all([first, hook.view.findGroup()]);
  assert.equal(hook.view.groupCode, group.code);
  assert.equal(hook.view.isSearching, false);
});

test('expired, closed and duplicate groups are blocked in the preview', async () => {
  const expired = makeGroup(-HOUR);
  const closed = makeGroup();
  repository.cancelGroup(closed.code, organizer);
  const own = makeGroup();

  const cases = [
    [expired, guest, 'EXPIRED', /deadline has passed/],
    [closed, guest, 'CANCELLED', /cancelled/],
    [own, organizer, 'OPEN', /You created this group/],
  ];
  for (const [group, user, label, message] of cases) {
    const { hook, joined } = setup({ user });
    await find(hook, group.code);
    assert.equal(hook.view.foundGroup.statusLabel, label);
    assert.match(hook.view.foundGroup.blockedMessage, message);
    await hook.view.confirmJoin();
    assert.deepEqual(joined, []);
  }
});

test('group closed between lookup and join updates the card', async () => {
  const group = makeGroup();
  const { hook, joined } = setup();
  await find(hook, group.code);
  repository.finalizeGroup(group.code, organizer);
  await hook.view.confirmJoin();
  assert.equal(hook.view.foundGroup.statusLabel, 'FINALIZED');
  assert.match(hook.view.foundGroup.blockedMessage, /finalized/);
  assert.deepEqual(joined, []);
});

test('unexpected join failure shows a friendly message and allows retry', async () => {
  const group = makeGroup();
  const user = { userId: 'u3', get displayName() { throw new Error('boom'); } };
  const { hook } = setup({ user });
  await find(hook, group.code);
  await hook.view.confirmJoin();
  assert.match(hook.view.formError, /went wrong while joining/);
  assert.equal(hook.view.isBusy, false);
});

test('navigation failure after joining is reported', async () => {
  const group = makeGroup();
  const { hook } = setup({
    onJoined: () => {
      throw new Error('navigation');
    },
  });
  await find(hook, group.code);
  await hook.view.confirmJoin();
  assert.match(hook.view.formError, /You joined the group/);
});

test('no navigation if the screen was left during the join', async () => {
  const group = makeGroup();
  const { hook, joined } = setup();
  await find(hook, group.code);
  const pending = hook.view.confirmJoin();
  hook.unmount();
  await pending;
  assert.deepEqual(joined, []);
});

test('signed-out user cannot search', async () => {
  const { hook } = setup({ user: null });
  await find(hook, 'ABC234');
  assert.match(hook.view.formError, /sign in/);
});

test('valid scan fills the code and looks up the group without joining', async () => {
  const group = makeGroup();
  const { hook, joined } = setup();
  await hook.view.openScanner();
  assert.equal(camera.requests, 0);

  const { onBarcodeScanned } = hook.view.scanner;
  await Promise.all([
    onBarcodeScanned({ data: `akeela://join/${group.code}` }),
    onBarcodeScanned({ data: 'junk' }),
  ]);

  assert.equal(hook.view.scanner.visible, false);
  assert.equal(hook.view.scanner.scanError, null);
  assert.equal(hook.view.groupCode, group.code);
  assert.equal(hook.view.foundGroup.code, group.code);
  assert.deepEqual(joined, []);
});

test('invalid QR keeps the scanner open until retry', async () => {
  const group = makeGroup();
  const { hook } = setup();
  await hook.view.openScanner();
  await hook.view.scanner.onBarcodeScanned({ data: 'https://example.com' });
  assert.equal(hook.view.scanner.scanError, INVALID_QR_ERROR);
  await hook.view.scanner.onBarcodeScanned({ data: group.code });
  assert.equal(hook.view.scanner.visible, true);

  hook.view.scanner.onRetry();
  await hook.view.scanner.onBarcodeScanned({ data: group.code });
  assert.equal(hook.view.scanner.visible, false);
});

test('scan events after closing the scanner are ignored', async () => {
  const { hook } = setup();
  await hook.view.openScanner();
  hook.view.scanner.onClose();
  await hook.view.scanner.onBarcodeScanned({ data: 'ABC234' });
  assert.equal(hook.view.groupCode, '');
});

test('camera start failure can be retried', async () => {
  const { hook } = setup();
  await hook.view.openScanner();
  hook.view.scanner.onCameraError({ message: 'no camera' });
  assert.match(hook.view.scanner.cameraError, /could not start/);
  hook.view.scanner.onRetry();
  assert.equal(hook.view.scanner.cameraError, null);
  assert.equal(hook.view.scanner.cameraKey, 1);
});

test('permission is requested when it can be asked', async () => {
  camera.permission = { granted: false, canAskAgain: true };
  const { hook } = setup();
  await hook.view.openScanner();
  assert.equal(camera.requests, 1);
  assert.equal(hook.view.scanner.permissionStatus, 'askable');
});

test('blocked permission offers Settings and re-checks on return', async () => {
  camera.permission = { granted: false, canAskAgain: false };
  const { hook } = setup();
  await hook.view.openScanner();
  assert.equal(camera.requests, 0);
  assert.equal(hook.view.scanner.permissionStatus, 'blocked');

  native.openSettings = async () => {
    throw new Error('unsupported');
  };
  await hook.view.scanner.onOpenSettings();
  assert.match(hook.view.scanner.permissionError, /could not open Settings/);

  native.appStateListener('active');
  assert.equal(camera.checks, 1);
  hook.view.scanner.onClose();
  assert.ok(hook.view);
  assert.equal(native.appStateListener, null);
});

test('permission request failure is handled', async () => {
  camera.permission = { granted: false, canAskAgain: true };
  camera.request = async () => {
    throw new Error('denied');
  };
  const { hook } = setup();
  await hook.view.openScanner();
  assert.match(hook.view.scanner.permissionError, /could not check camera access/);
});
