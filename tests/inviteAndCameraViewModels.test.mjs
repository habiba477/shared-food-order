// Run with: node --test "tests/*.test.mjs"
// The invitation QR code and Share button on Details and Participants, and the
// camera permission flow on Join.
import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import './helpers/setup.mjs';

const { renderHook } = await import('react');
const { camera } = await import('expo-camera');
const { native } = await import('react-native');
const repository = await import('../src/repositories/groupRepository.js');
const { getProviders } = await import('../src/repositories/restaurantRepository.js');
const { MAX_PARTICIPANTS } = await import('../src/models/group.js');
const { parseInvitationQr } = await import('../src/utils/invitationQr.js');
const { default: useDetails } = await import('../src/viewmodels/useGroupOrderDetailsViewModel.js');
const { default: useParticipants } = await import(
  '../src/viewmodels/useParticipantsInvitationsViewModel.js'
);
const { default: useJoin } = await import('../src/viewmodels/useJoinGroupOrderViewModel.js');

const organizer = { userId: 'u1', displayName: 'Organizer' };
const guest = { userId: 'u2', displayName: 'Guest' };
const HOUR = 60 * 60 * 1000;
const settle = () => new Promise((resolve) => setImmediate(resolve));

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

async function details(group, user = organizer) {
  const hook = renderHook(() =>
    useDetails({ groupCode: group.code, user, onViewMenu() {}, onViewParticipants() {} }),
  );
  await settle();
  return hook;
}

async function participants(group, user = organizer) {
  const hook = renderHook(() => useParticipants({ groupCode: group.code, user }));
  await settle();
  return hook;
}

beforeEach((t) => {
  t.mock.method(console, 'error', () => {});
  native.shares.length = 0;
  native.share = async () => ({ action: 'sharedAction' });
  native.openSettings = async () => {};
  Object.assign(camera, {
    permission: { granted: true, canAskAgain: true },
    requests: 0,
    checks: 0,
    request: async () => {},
  });
});

// --- QR code on Group Order Details -----------------------------------------------

test('the organizer gets a QR code whose payload the join parser accepts', async () => {
  const group = makeGroup();
  const { view } = await details(group);
  const qr = view.group.invitationQr;
  assert.ok(qr, 'the organizer sees a QR code');
  assert.deepEqual(parseInvitationQr(qr.value), { code: group.code });
  assert.equal(qr.rows.length, qr.size);
});

test('a participant who is not the organizer sees no QR code but can share', async () => {
  const group = makeGroup();
  repository.joinGroup(group.code, guest);
  const { view } = await details(group, guest);
  assert.equal(view.group.invitationQr, null);
  assert.equal(view.group.canShare, true);
});

test('there is no QR code, and sharing is off, when nobody new can join', async () => {
  const closed = makeGroup();
  repository.cancelGroup(closed.code, organizer);
  const expired = makeGroup(-HOUR);
  const full = makeGroup();
  for (let n = 2; n <= MAX_PARTICIPANTS; n += 1) {
    repository.joinGroup(full.code, { userId: `p${n}`, displayName: `Person ${n}` });
  }

  for (const [group, note] of [
    [closed, /cancelled/],
    [expired, /deadline has passed/],
    [full, /full/],
  ]) {
    const { view } = await details(group);
    assert.equal(view.group.invitationQr, null);
    assert.equal(view.group.canShare, false);
    assert.match(view.group.invitationNote, note);
  }

  const provider = getProviders().find((candidate) => candidate.providerId === 'p1');
  const open = makeGroup();
  provider.isAvailable = false;
  try {
    const { view } = await details(open);
    assert.equal(view.group.invitationQr, null);
    assert.match(view.group.invitationNote, /restaurant is unavailable/);
  } finally {
    provider.isAvailable = true;
  }
});

test('an open group has no invitation note', async () => {
  const { view } = await details(makeGroup());
  assert.equal(view.group.invitationNote, null);
});

// --- Share on Details -------------------------------------------------------------

test('Share opens the native share sheet with text that contains the code', async () => {
  const group = makeGroup();
  const hook = await details(group);
  await hook.view.shareInvitation();

  assert.equal(native.shares.length, 1);
  const { content, options } = native.shares[0];
  assert.match(content.message, new RegExp(`Invitation code: ${group.code}`));
  assert.match(content.message, /Friday Lunch/);
  assert.equal(typeof options.dialogTitle, 'string');
  assert.equal(hook.view.actionError, null);
  assert.equal(hook.view.isSharing, false);
});

test('Share ignores a second tap while the share sheet is opening', async () => {
  const group = makeGroup();
  const hook = await details(group);
  let release;
  native.share = () => new Promise((resolve) => (release = resolve));

  const first = hook.view.shareInvitation();
  assert.equal(hook.view.isSharing, true);
  await hook.view.shareInvitation();
  release({ action: 'sharedAction' });
  await first;

  assert.equal(native.shares.length, 1);
  assert.equal(hook.view.isSharing, false);
});

test('closing the share sheet without sending is not an error', async () => {
  const group = makeGroup();
  const hook = await details(group);
  native.share = async () => ({ action: 'dismissedAction' });
  await hook.view.shareInvitation();
  assert.equal(hook.view.actionError, null);
});

test('if the share sheet cannot open, the message still gives the code', async () => {
  const group = makeGroup();
  const hook = await details(group);
  native.share = async () => {
    throw new Error('no share targets');
  };
  await hook.view.shareInvitation();
  assert.match(hook.view.actionError, /could not open the share menu/);
  assert.ok(hook.view.actionError.includes(group.code), 'the code is the fallback');
  assert.equal(hook.view.isSharing, false);

  native.share = async () => ({ action: 'sharedAction' });
  await hook.view.shareInvitation();
  assert.equal(hook.view.actionError, null, 'a later successful share clears the error');
});

test('nothing is shared for a group that cannot take new people', async () => {
  const group = makeGroup();
  repository.finalizeGroup(group.code, organizer);
  const hook = await details(group);
  await hook.view.shareInvitation();
  assert.equal(native.shares.length, 0);
});

// --- Share on Participants ---------------------------------------------------------

test('Participants shares the same invitation text', async () => {
  const group = makeGroup();
  const hook = await participants(group);
  assert.equal(hook.view.group.canShare, true);
  await hook.view.shareInvitation();
  assert.equal(native.shares.length, 1);
  assert.match(native.shares[0].content.message, new RegExp(`Invitation code: ${group.code}`));
  assert.equal(hook.view.shareError, null);
});

test('Participants shows a share failure with the code, and no sharing when closed', async () => {
  const group = makeGroup();
  const hook = await participants(group);
  native.share = async () => {
    throw new Error('boom');
  };
  await hook.view.shareInvitation();
  assert.ok(hook.view.shareError.includes(group.code));

  const closed = makeGroup();
  repository.cancelGroup(closed.code, organizer);
  const closedHook = await participants(closed);
  assert.equal(closedHook.view.group.canShare, false);
  native.shares.length = 0;
  await closedHook.view.shareInvitation();
  assert.equal(native.shares.length, 0);
});

// --- Camera permission flow on Join --------------------------------------------------

const joinHook = () => {
  const joined = [];
  const hook = renderHook(() => useJoin({ user: guest, onJoined: (code) => joined.push(code) }));
  return { hook, joined };
};

test('a granted request keeps the camera usable and shows no message', async () => {
  camera.permission = { granted: false, canAskAgain: true };
  camera.request = async () => ({ granted: true, canAskAgain: true });
  const { hook } = joinHook();
  await hook.view.openScanner();
  assert.equal(camera.requests, 1);
  assert.equal(hook.view.scanner.permissionError, null);
  assert.equal(hook.view.scanner.isRequestingPermission, false);
});

test('a declined request explains what happened and can be retried', async () => {
  camera.permission = { granted: false, canAskAgain: true };
  camera.request = async () => ({ granted: false, canAskAgain: true });
  const { hook } = joinHook();
  await hook.view.openScanner();
  assert.match(hook.view.scanner.permissionError, /was not allowed/);
  assert.equal(hook.view.scanner.permissionStatus, 'askable');

  await hook.view.scanner.onRequestPermission();
  assert.equal(camera.requests, 2);
});

test('after two declines the permission is treated as blocked and Settings is offered', async () => {
  camera.permission = { granted: false, canAskAgain: true };
  camera.request = async () => ({ granted: false, canAskAgain: true });
  const { hook } = joinHook();
  await hook.view.openScanner();
  await hook.view.scanner.onRequestPermission();
  assert.equal(hook.view.scanner.permissionStatus, 'blocked');
  assert.match(hook.view.scanner.permissionError, /blocked/);

  // Reopening does not fire another request that Android would silently ignore.
  hook.view.scanner.onClose();
  await hook.view.openScanner();
  assert.equal(camera.requests, 2);

  let opened = 0;
  native.openSettings = async () => {
    opened += 1;
  };
  await hook.view.scanner.onOpenSettings();
  assert.equal(opened, 1);
});

test('a permanently denied answer is blocked straight away', async () => {
  camera.permission = { granted: false, canAskAgain: true };
  camera.request = async () => ({ granted: false, canAskAgain: false });
  const { hook } = joinHook();
  await hook.view.openScanner();
  assert.match(hook.view.scanner.permissionError, /blocked/);
  assert.equal(hook.view.scanner.permissionStatus, 'blocked');
});

test('only one permission request runs at a time', async () => {
  camera.permission = { granted: false, canAskAgain: true };
  let answer;
  camera.request = () => new Promise((resolve) => (answer = resolve));
  const { hook } = joinHook();

  const opening = hook.view.openScanner(); // asks automatically
  assert.equal(hook.view.scanner.isRequestingPermission, true);
  await hook.view.scanner.onRequestPermission(); // the button tapped meanwhile
  await hook.view.scanner.onRequestPermission();
  assert.equal(camera.requests, 1);

  answer({ granted: true, canAskAgain: true });
  await opening;
  assert.equal(hook.view.scanner.isRequestingPermission, false);
});

test('a failing permission request is reported and does not stay stuck', async () => {
  camera.permission = { granted: false, canAskAgain: true };
  camera.request = async () => {
    throw new Error('native module missing');
  };
  const { hook } = joinHook();
  await hook.view.openScanner();
  assert.match(hook.view.scanner.permissionError, /could not check camera access/);
  assert.equal(hook.view.scanner.isRequestingPermission, false);

  camera.request = async () => ({ granted: true, canAskAgain: true });
  await hook.view.scanner.onRequestPermission();
  assert.equal(hook.view.scanner.permissionError, null);
});

test('a scanned QR code fills in the invitation code but does not join', async () => {
  const group = makeGroup();
  const { hook, joined } = joinHook();
  await hook.view.openScanner();
  await hook.view.scanner.onBarcodeScanned({ data: `akeela://join/${group.code}` });

  assert.equal(hook.view.groupCode, group.code);
  assert.equal(hook.view.foundGroup.code, group.code);
  assert.deepEqual(joined, []);
  assert.equal(repository.findGroupByCode(group.code).participants.length, 1);

  await hook.view.confirmJoin(); // joining still needs the user to confirm
  assert.deepEqual(joined, [group.code]);
});

test('the QR code shown to the organizer is what the Join scanner accepts', async () => {
  const group = makeGroup();
  const organizerView = (await details(group)).view;
  const { hook, joined } = joinHook();
  await hook.view.openScanner();
  await hook.view.scanner.onBarcodeScanned({ data: organizerView.group.invitationQr.value });
  assert.equal(hook.view.groupCode, group.code);
  assert.deepEqual(joined, []);
});
