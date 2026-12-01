// Run with: node --test "tests/*.test.mjs"
// Rules enforced by the Group Model and the repository, even when called directly.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import './helpers/setup.mjs';

const model = await import('../src/models/group.js');
const repository = await import('../src/repositories/groupRepository.js');
const validation = await import('../src/utils/validation.js');
const { getProviderById } = await import('../src/repositories/restaurantRepository.js');

const {
  CLOSE_BLOCKER,
  CREATE_BLOCKER,
  getDeliveryNotesError,
  getGroupNameError,
  getJoinBlocker,
  GroupRepositoryError,
  GroupRuleError,
  isValidUser,
  JOIN_BLOCKER,
  MAX_PARTICIPANTS,
} = model;

const organizer = { userId: 'u1', displayName: 'Organizer' };
const guest = { userId: 'u2', displayName: 'Guest' };
const HOUR = 60 * 60 * 1000;

const details = (overrides = {}) => ({
  groupName: 'Friday Lunch',
  providerId: 'p1',
  deadline: 'Soon',
  deadlineAt: new Date(Date.now() + HOUR).toISOString(),
  deliveryNotes: 'Building A',
  organizer,
  ...overrides,
});

const makeGroup = (overrides) => repository.createGroup(details(overrides));
const stored = (group) => repository._storedGroupForTests(group.code);
const user = (n) => ({ userId: `p${n}`, displayName: `Person ${n}` });

// Fills a group up to `count` participants, including the organizer.
function fillTo(group, count) {
  for (let n = 2; n <= count; n += 1) repository.joinGroup(group.code, user(n));
}

const isRule = (reason) => (error) => error instanceof GroupRuleError && error.reason === reason;

// ---------------------------------------------------------------------------
// Group name
// ---------------------------------------------------------------------------

test('group name: empty, whitespace-only and non-text names are rejected', () => {
  for (const name of ['', '   ', '\t\n', undefined, null, 12345, {}]) {
    assert.equal(getGroupNameError(name), 'Please enter a group name.', String(name));
  }
});

test('group name: length limits are measured after trimming', () => {
  assert.match(getGroupNameError('ab'), /at least 3 characters/);
  assert.match(getGroupNameError('  ab  '), /at least 3 characters/);
  assert.equal(getGroupNameError('abc'), null);
  assert.equal(getGroupNameError('  abc  '), null);
  assert.equal(getGroupNameError('x'.repeat(40)), null);
  assert.equal(getGroupNameError(`  ${'x'.repeat(40)}  `), null);
  assert.match(getGroupNameError('x'.repeat(41)), /40 characters or fewer/);
});

test('group name: the form validators use the model rule', () => {
  for (const name of ['', 'ab', 'abc', 'x'.repeat(40), 'x'.repeat(41)]) {
    assert.equal(validation.validateGroupName(name), getGroupNameError(name));
  }
});

test('createGroup rejects invalid names even when called directly', (t) => {
  const random = t.mock.method(Math, 'random');
  for (const groupName of ['', '   ', 'ab', 'x'.repeat(41), undefined, null, 99]) {
    assert.throws(() => makeGroup({ groupName }), isRule(CREATE_BLOCKER.invalidName));
  }
  assert.equal(random.mock.callCount(), 0, 'nothing is created when rejected');
});

test('createGroup stores the trimmed name', () => {
  assert.equal(makeGroup({ groupName: '  Friday Lunch  ' }).groupName, 'Friday Lunch');
  assert.equal(makeGroup({ groupName: 'abc' }).groupName, 'abc');
  assert.equal(makeGroup({ groupName: 'x'.repeat(40) }).groupName.length, 40);
});

// ---------------------------------------------------------------------------
// Delivery notes
// ---------------------------------------------------------------------------

test('delivery notes: optional, limited to 200 characters after trimming', () => {
  for (const notes of [undefined, null, '', '   ', 'x'.repeat(200), `  ${'x'.repeat(200)}  `]) {
    assert.equal(getDeliveryNotesError(notes), null, String(notes));
  }
  assert.match(getDeliveryNotesError('x'.repeat(201)), /200 characters or fewer/);
  assert.equal(getDeliveryNotesError(42), 'Delivery notes must be text.');
  assert.equal(getDeliveryNotesError({}), 'Delivery notes must be text.');
  for (const notes of ['', 'x'.repeat(200), 'x'.repeat(201)]) {
    assert.equal(validation.validateDeliveryNotes(notes), getDeliveryNotesError(notes));
  }
});

test('createGroup rejects invalid delivery notes and stores trimmed ones', () => {
  assert.throws(
    () => makeGroup({ deliveryNotes: 'x'.repeat(201) }),
    isRule(CREATE_BLOCKER.invalidNotes),
  );
  assert.throws(() => makeGroup({ deliveryNotes: 7 }), isRule(CREATE_BLOCKER.invalidNotes));
  assert.equal(makeGroup({ deliveryNotes: '  Gate 2  ' }).deliveryNotes, 'Gate 2');
  assert.equal(makeGroup({ deliveryNotes: undefined }).deliveryNotes, '');
  assert.equal(makeGroup({ deliveryNotes: 'x'.repeat(200) }).deliveryNotes.length, 200);
});

// ---------------------------------------------------------------------------
// Participant limit
// ---------------------------------------------------------------------------

test('the limit is 20 participants including the organizer', () => {
  assert.equal(MAX_PARTICIPANTS, 20);
});

test('a group fills to exactly 20, then rejects the next person with a clear error', () => {
  const group = makeGroup();
  fillTo(group, MAX_PARTICIPANTS);
  assert.equal(repository.findGroupByCode(group.code).participants.length, 20);

  assert.throws(
    () => repository.joinGroup(group.code, user(21)),
    (error) =>
      isRule(JOIN_BLOCKER.full)(error) &&
      /full \(20 participants\)/.test(error.message),
  );
  assert.equal(repository.findGroupByCode(group.code).participants.length, 20);
});

test('someone already in a full group gets the duplicate error, not the full error', () => {
  const group = makeGroup();
  fillTo(group, MAX_PARTICIPANTS);
  assert.throws(() => repository.joinGroup(group.code, user(7)), isRule(JOIN_BLOCKER.duplicate));
  assert.throws(() => repository.joinGroup(group.code, organizer), isRule(JOIN_BLOCKER.duplicate));
});

test('duplicates never use up an extra slot', () => {
  const group = makeGroup();
  fillTo(group, 19);
  for (let attempt = 0; attempt < 5; attempt += 1) {
    assert.throws(() => repository.joinGroup(group.code, user(5)), isRule(JOIN_BLOCKER.duplicate));
  }
  assert.equal(repository.findGroupByCode(group.code).participants.length, 19);
  assert.equal(repository.joinGroup(group.code, user(20)).participants.length, 20);
});

test('the full check counts unique people, even if stored data has repeated ids', () => {
  const group = makeGroup();
  fillTo(group, 19);
  // 25 entries but only 19 different people.
  const entries = stored(group).participants;
  for (let n = 0; n < 6; n += 1) entries.push({ ...entries[1] });
  assert.equal(entries.length, 25);
  assert.equal(getJoinBlocker(repository.findGroupByCode(group.code), 'newcomer'), null);
  assert.equal(repository.joinGroup(group.code, user(99)).participants.length, 26);
});

test('the join blocker reports full for a group at the limit', () => {
  const group = makeGroup();
  fillTo(group, MAX_PARTICIPANTS);
  const blocker = getJoinBlocker(repository.findGroupByCode(group.code), 'someone-new');
  assert.equal(blocker.reason, JOIN_BLOCKER.full);
});

// ---------------------------------------------------------------------------
// User validation
// ---------------------------------------------------------------------------

const INVALID_USERS = [
  undefined,
  null,
  'u1',
  42,
  true,
  [],
  {},
  { userId: 'u9' },
  { displayName: 'No id' },
  { userId: '', displayName: 'Empty id' },
  { userId: '   ', displayName: 'Blank id' },
  { userId: 7, displayName: 'Numeric id' },
  { userId: 'u9', displayName: '' },
  { userId: 'u9', displayName: '   ' },
  { userId: 'u9', displayName: 123 },
];

test('isValidUser accepts only users with a text id and display name', () => {
  assert.equal(isValidUser(organizer), true);
  assert.equal(isValidUser({ userId: 'x', displayName: ' Y ' }), true);
  for (const candidate of INVALID_USERS) {
    assert.equal(isValidUser(candidate), false, JSON.stringify(candidate));
  }
});

test('createGroup with an invalid organizer is a sign-in rule error, never a TypeError', () => {
  for (const candidate of INVALID_USERS) {
    assert.throws(
      () => makeGroup({ organizer: candidate }),
      (error) =>
        isRule(CREATE_BLOCKER.signedOut)(error) && error.message === 'Please sign in to create a group.',
      JSON.stringify(candidate),
    );
  }
  assert.throws(() => repository.createGroup(undefined), isRule(CREATE_BLOCKER.signedOut));
  assert.throws(() => repository.createGroup(null), isRule(CREATE_BLOCKER.signedOut));
});

test('joinGroup, finalizeGroup and cancelGroup reject invalid users without touching the group', () => {
  const group = makeGroup();
  for (const candidate of INVALID_USERS) {
    assert.throws(
      () => repository.joinGroup(group.code, candidate),
      (error) => isRule(JOIN_BLOCKER.signedOut)(error) && /sign in to join/.test(error.message),
      JSON.stringify(candidate),
    );
    for (const close of [repository.finalizeGroup, repository.cancelGroup]) {
      assert.throws(
        () => close(group.code, candidate),
        (error) => isRule(CLOSE_BLOCKER.signedOut)(error) && /sign in to manage/.test(error.message),
        JSON.stringify(candidate),
      );
    }
  }
  const after = repository.findGroupByCode(group.code);
  assert.equal(after.status, 'Open');
  assert.equal(after.participants.length, 1);
});

test('the sign-in check comes before the group lookup', () => {
  assert.throws(() => repository.joinGroup('ZZZZZZ', null), isRule(JOIN_BLOCKER.signedOut));
  assert.throws(() => repository.finalizeGroup('ZZZZZZ', null), isRule(CLOSE_BLOCKER.signedOut));
});

test('joined participants are stored with a trimmed name', () => {
  const group = makeGroup();
  const joined = repository.joinGroup(group.code, { userId: 'u8', displayName: '  Sam  ' });
  assert.deepEqual(joined.participants.at(-1), { id: 'u8', name: 'Sam' });
});

// ---------------------------------------------------------------------------
// Error-handling contract
// ---------------------------------------------------------------------------

test('reads return null for a missing group, and never throw for odd codes', () => {
  for (const code of ['ZZZZZZ', '', '   ', undefined, null, 123, {}]) {
    assert.equal(repository.findGroupByCode(code), null, String(code));
    assert.equal(repository.getGroupDetails(code), null, String(code));
  }
});

test('writes throw GroupRuleError for every rule violation, with a user-safe message', () => {
  const group = makeGroup();
  const rejected = [
    () => repository.joinGroup('ZZZZZZ', guest),
    () => repository.finalizeGroup('ZZZZZZ', organizer),
    () => repository.cancelGroup(group.code, guest),
    () => makeGroup({ providerId: 'missing' }),
  ];
  for (const action of rejected) {
    assert.throws(action, (error) => {
      assert.ok(error instanceof GroupRuleError);
      assert.equal(typeof error.reason, 'string');
      assert.ok(error.message.length > 0);
      return true;
    });
  }
});

test('writes return the updated group copy on success', () => {
  const group = makeGroup();
  assert.equal(repository.joinGroup(group.code, guest).participants.length, 2);
  assert.equal(repository.finalizeGroup(group.code, organizer).status, 'Finalized');
  assert.equal(makeGroup().status, 'Open');
});

test('unexpected failures become GroupRepositoryError with the cause kept', () => {
  const group = makeGroup();
  const original = stored(group);

  // Reading: a stored group that throws when copied.
  Object.defineProperty(original, 'groupName', {
    enumerable: true,
    configurable: true,
    get() {
      throw new TypeError('storage broke');
    },
  });
  for (const read of [
    () => repository.findGroupByCode(group.code),
    () => repository.getGroupDetails(group.code),
    () => repository.joinGroup(group.code, guest),
    () => repository.finalizeGroup(group.code, organizer),
  ]) {
    assert.throws(read, (error) => {
      assert.ok(error instanceof GroupRepositoryError, 'wrapped');
      assert.ok(!(error instanceof TypeError), 'not a raw TypeError');
      assert.ok(error.cause instanceof TypeError, 'cause kept for logging');
      assert.match(error.message, /Something went wrong/);
      return true;
    });
  }
});

test('a frozen stored group fails safely instead of leaking a TypeError', () => {
  const group = makeGroup();
  Object.freeze(stored(group).participants);
  assert.throws(
    () => repository.joinGroup(group.code, guest),
    (error) => error instanceof GroupRepositoryError && error.cause instanceof TypeError,
  );
  Object.freeze(stored(group));
  assert.throws(
    () => repository.cancelGroup(group.code, organizer),
    (error) => error instanceof GroupRepositoryError,
  );
});

// ---------------------------------------------------------------------------
// Safe copies
// ---------------------------------------------------------------------------

// Tries every kind of change a caller could make to a group it was handed.
function tamper(copy) {
  copy.groupName = 'Hacked';
  copy.status = 'Cancelled';
  copy.deliveryNotes = 'Hacked';
  copy.organizerId = 'attacker';
  copy.participants.push({ id: 'evil', name: 'Evil' });
  copy.participants[0].name = 'Hacked';
  copy.participants.length = 0;
  if (copy.provider) copy.provider.name = 'Hacked';
}

const snapshot = (code) => JSON.stringify(repository._storedGroupForTests(code));

test('changing a group returned by any operation cannot change stored data', () => {
  const group = makeGroup();
  const before = snapshot(group.code);

  const copies = [
    group,
    repository.findGroupByCode(group.code),
    repository.getGroupDetails(group.code),
    repository.joinGroup(group.code, guest),
  ];
  const afterJoin = snapshot(group.code);
  copies.forEach(tamper);
  assert.equal(snapshot(group.code), afterJoin);
  assert.notEqual(before, afterJoin, 'the join itself did change storage');

  const closed = repository.finalizeGroup(group.code, organizer);
  const afterClose = snapshot(group.code);
  tamper(closed);
  assert.equal(snapshot(group.code), afterClose);
  assert.equal(repository.findGroupByCode(group.code).status, 'Finalized');
});

test('every read returns a new object with its own participants', () => {
  const group = makeGroup();
  const first = repository.findGroupByCode(group.code);
  const second = repository.findGroupByCode(group.code);
  assert.notEqual(first, second);
  assert.notEqual(first.participants, second.participants);
  assert.notEqual(first.participants[0], second.participants[0]);
  assert.deepEqual(first, second);

  const details1 = repository.getGroupDetails(group.code);
  const details2 = repository.getGroupDetails(group.code);
  assert.notEqual(details1.participants, details2.participants);
  assert.notEqual(details1.provider, details2.provider);
  assert.notEqual(details1.participants, first.participants);
});

test('changing the provider on a group copy does not change the restaurant catalog', () => {
  const group = makeGroup();
  const original = getProviderById('p1').name;
  repository.getGroupDetails(group.code).provider.name = 'Hacked';
  assert.equal(getProviderById('p1').name, original);
  assert.equal(repository.getGroupDetails(group.code).provider.name, original);
});

test('changing the details or organizer passed to createGroup later does not change storage', () => {
  const input = details();
  const user1 = { userId: 'u50', displayName: 'Original' };
  input.organizer = user1;
  const group = repository.createGroup(input);
  const before = snapshot(group.code);

  input.groupName = 'Changed';
  user1.displayName = 'Changed';
  user1.userId = 'changed';
  assert.equal(snapshot(group.code), before);
});

test('copies keep the same data as the stored group', () => {
  const group = makeGroup();
  repository.joinGroup(group.code, guest);
  const copy = repository.findGroupByCode(group.code);
  assert.deepEqual(copy, JSON.parse(snapshot(group.code)));
  assert.deepEqual(copy.participants.map((p) => p.id), ['u1', 'u2']);
});

// ---------------------------------------------------------------------------
// Regression: behavior that must not change
// ---------------------------------------------------------------------------

test('regression: codes are 6 safe characters, unique, and found case-insensitively', () => {
  const codes = new Set();
  for (let n = 0; n < 50; n += 1) {
    const { code } = makeGroup();
    assert.match(code, /^[A-HJ-NP-Z2-9]{6}$/);
    codes.add(code);
  }
  assert.equal(codes.size, 50);
  const { code } = makeGroup();
  assert.equal(repository.findGroupByCode(` ${code.toLowerCase()} `).code, code);
});

test('regression: only the organizer can close an open group, and a closed group cannot be joined', () => {
  const group = makeGroup();
  assert.throws(() => repository.finalizeGroup(group.code, guest), isRule(CLOSE_BLOCKER.notOrganizer));
  repository.cancelGroup(group.code, organizer);
  assert.throws(() => repository.finalizeGroup(group.code, organizer), isRule(CLOSE_BLOCKER.alreadyClosed));
  assert.throws(() => repository.joinGroup(group.code, guest), isRule(JOIN_BLOCKER.closed));
});

test('regression: the organizer is the first participant and cannot rejoin', () => {
  const group = makeGroup();
  assert.deepEqual(group.participants, [{ id: 'u1', name: 'Organizer' }]);
  assert.throws(
    () => repository.joinGroup(group.code, organizer),
    (error) => isRule(JOIN_BLOCKER.duplicate)(error) && /You created this group/.test(error.message),
  );
});
