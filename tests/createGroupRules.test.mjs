// Run with: node --test "tests/*.test.mjs"
import assert from 'node:assert/strict';
import { test } from 'node:test';
import './helpers/setup.mjs';

const model = await import('../src/models/group.js');
const repository = await import('../src/repositories/groupRepository.js');
const { getProviders } = await import('../src/repositories/restaurantRepository.js');
const { formatDeadline } = await import('../src/utils/deadline.js');

const { CREATE_BLOCKER, GroupRuleError, JOIN_BLOCKER } = model;
const organizer = { userId: 'u1', displayName: 'Organizer' };
const guest = { userId: 'u2', displayName: 'Guest' };
const available = getProviders().find((provider) => provider.isAvailable);
const unavailable = getProviders().find((provider) => !provider.isAvailable);
const DEADLINE = new Date(2030, 0, 15, 14, 0, 0);

const details = (overrides = {}) => ({
  groupName: 'Friday Lunch',
  providerId: available.providerId,
  deadline: formatDeadline(DEADLINE),
  deadlineAt: DEADLINE.toISOString(),
  deliveryNotes: 'Building A',
  organizer,
  ...overrides,
});

const rejects = (overrides, reason) =>
  assert.throws(
    () => repository.createGroup(details(overrides)),
    (error) => error instanceof GroupRuleError && error.reason === reason,
  );

test('createGroup stores the full group and it can be found', () => {
  const group = repository.createGroup(details());
  assert.deepEqual(group, {
    code: group.code,
    groupName: 'Friday Lunch',
    providerId: available.providerId,
    deadline: 'Jan 15, 2030, 2:00 PM',
    deadlineAt: DEADLINE.toISOString(),
    deliveryNotes: 'Building A',
    organizerId: 'u1',
    organizerName: 'Organizer',
    status: 'Open',
    participants: [{ id: 'u1', name: 'Organizer' }],
  });
  assert.match(group.code, /^[A-HJ-NP-Z2-9]{6}$/);
  assert.deepEqual(repository.findGroupByCode(group.code.toLowerCase()), group);
});

test('a stored group accepts joins before its deadline and rejects them from it', () => {
  const group = repository.createGroup(details());
  const stored = repository._storedGroupForTests(group.code);
  assert.throws(
    () => repository.joinGroup(group.code, guest, DEADLINE),
    (error) => error instanceof GroupRuleError && error.reason === JOIN_BLOCKER.expired,
  );
  assert.equal(stored.participants.length, 1);

  const early = repository.joinGroup(group.code, guest, new Date(DEADLINE.getTime() - 1000));
  assert.equal(early.participants.length, 2);
  assert.equal(stored.participants.length, 2);
});

test('unavailable and unknown restaurants are rejected', () => {
  assert.ok(unavailable, 'mock data should include an unavailable restaurant');
  rejects({ providerId: unavailable.providerId }, CREATE_BLOCKER.unavailableProvider);
  rejects({ providerId: 'missing' }, CREATE_BLOCKER.noProvider);
  rejects({ providerId: undefined }, CREATE_BLOCKER.noProvider);
});

test('a signed-in organizer and a valid deadlineAt are required', () => {
  rejects({ organizer: null }, CREATE_BLOCKER.signedOut);
  rejects({ deadlineAt: undefined }, CREATE_BLOCKER.invalidDeadline);
  rejects({ deadlineAt: 'soon' }, CREATE_BLOCKER.invalidDeadline);
});

test('deadlineAt must be after the creation time', (t) => {
  const random = t.mock.method(Math, 'random');
  const attempt = (now) => () => repository.createGroup(details(), now);
  const isPast = (error) =>
    error instanceof GroupRuleError && error.reason === CREATE_BLOCKER.pastDeadline;

  assert.throws(attempt(DEADLINE), isPast, 'exactly at the deadline');
  assert.throws(attempt(new Date(DEADLINE.getTime() + 1)), isPast);
  assert.equal(random.mock.callCount(), 0, 'nothing is created when rejected');

  const group = attempt(new Date(DEADLINE.getTime() - 1))();
  assert.equal(group.deadlineAt, DEADLINE.toISOString());
});

test('without an explicit time, createGroup compares against the current time', () => {
  rejects({ deadlineAt: new Date(Date.now() - 1000).toISOString() }, CREATE_BLOCKER.pastDeadline);
});

test('invalid deadlineAt values are rejected', () => {
  for (const deadlineAt of [null, '', 'not-a-date', '2030-13-01T10:00:00Z', {}]) {
    rejects({ deadlineAt }, CREATE_BLOCKER.invalidDeadline);
  }
});

test('generateCode skips codes that are already taken', () => {
  const values = [...Array(6).fill(0), ...Array(6).fill(0.999)];
  const code = model.generateCode((candidate) => candidate === 'AAAAAA', () => values.shift());
  assert.equal(code, '999999');
});

test('only the organizer can close an open group, and only once', () => {
  const group = repository.createGroup(details());
  const ruleMessage = (action) => {
    try {
      action();
    } catch (error) {
      assert.ok(error instanceof GroupRuleError, 'rule violations throw GroupRuleError');
      return error.message;
    }
    return assert.fail('expected the action to be rejected');
  };
  assert.match(ruleMessage(() => repository.finalizeGroup(group.code, guest)), /Only the organizer/);
  assert.equal(repository.finalizeGroup(group.code, organizer).status, 'Finalized');
  assert.match(ruleMessage(() => repository.cancelGroup(group.code, organizer)), /already finalized/);
  assert.equal(ruleMessage(() => repository.cancelGroup('ZZZZZZ', organizer)), 'Group not found.');
});
