// Run with: node --test "tests/*.test.mjs"
import assert from 'node:assert/strict';
import { test } from 'node:test';
import './helpers/setup.mjs';

const { getJoinBlocker, GroupRuleError, isGroupExpired, JOIN_BLOCKER } = await import(
  '../src/models/group.js'
);
const { validateInvitationCode, validateJoinGroupForm } = await import('../src/utils/validation.js');
const { parseInvitationQr, INVALID_QR_ERROR } = await import('../src/utils/invitationQr.js');
const repository = await import('../src/repositories/groupRepository.js');

const NOW = new Date(2026, 11, 1, 12, 0, 0);
const LATER = new Date(2026, 11, 1, 14, 0, 0).toISOString();
const organizer = { userId: 'u1', displayName: 'Organizer' };
const guest = { userId: 'u2', displayName: 'Guest' };

// Created as of NOW, so the fixed deadline is in the future on any run date.
const makeGroup = () =>
  repository.createGroup(
    {
      groupName: 'Friday Lunch',
      providerId: 'p1',
      deadline: 'Dec 1, 2026, 2:00 PM',
      deadlineAt: LATER,
      organizer,
    },
    NOW,
  );

// Asserts that the action is rejected with a GroupRuleError for the given reason.
const assertRejected = (action, reason) =>
  assert.throws(action, (error) => error instanceof GroupRuleError && error.reason === reason);

test('invitation code validation', () => {
  assert.equal(validateInvitationCode('  abc234 '), null);
  assert.match(validateInvitationCode('   '), /Please enter/);
  assert.match(validateInvitationCode(undefined), /Please enter/);
  assert.match(validateInvitationCode('ABC23'), /6 characters/);
  assert.match(validateInvitationCode('ABC2345'), /6 characters/);
  for (const code of ['ABC230', 'ABC23I', 'ABC-23', 'AB 234']) {
    assert.match(validateInvitationCode(code), /never I, O, 0 or 1/, code);
  }
  assert.deepEqual(validateJoinGroupForm({ groupCode: 'ABC234' }), {});
  assert.deepEqual(Object.keys(validateJoinGroupForm({ groupCode: '' })), ['groupCode']);
});

test('QR parsing: accepted contents', () => {
  for (const data of [
    'ABC234',
    ' abc234\n',
    'akeela://join/ABC234',
    'akeela://join/abc234/',
    'AKEELA://JOIN?code=ABC234',
    'akeela://join/?code=ABC234',
  ]) {
    assert.deepEqual(parseInvitationQr(data), { code: 'ABC234' }, data);
  }
});

test('QR parsing: everything else is rejected without throwing', () => {
  for (const data of [
    '',
    undefined,
    null,
    42,
    'hello',
    'https://example.com/join/ABC234',
    'akeela://join/',
    'akeela://join/ABC23',
    'akeela://joinABC234',
    'akeela://join/ABC234/extra',
    'akeela://join?code=ABC234&x=1',
    'akeela://pay/ABC234',
  ]) {
    assert.deepEqual(parseInvitationQr(data), { error: INVALID_QR_ERROR }, String(data));
  }
});

test('deadline expiry, including the exact deadline', () => {
  assert.equal(isGroupExpired({ deadlineAt: LATER }, NOW), false);
  assert.equal(isGroupExpired({ deadlineAt: LATER }, new Date(LATER)), true);
  assert.equal(isGroupExpired({ deadlineAt: null }, NOW), false);
});

test('join blockers', () => {
  const group = makeGroup();
  const reason = (value, userId, now = NOW) => getJoinBlocker(value, userId, now)?.reason;

  assert.equal(reason(null, 'u2'), JOIN_BLOCKER.notFound);
  assert.equal(reason(group, 'u2'), undefined);
  assert.equal(reason(group, 'u1'), JOIN_BLOCKER.duplicate);
  assert.equal(reason(group, 'u2', new Date(LATER)), JOIN_BLOCKER.expired);
  assert.equal(reason({ ...group, status: 'Cancelled' }, 'u2'), JOIN_BLOCKER.closed);
});

test('repository: createGroup keeps deadlineAt', () => {
  assert.equal(makeGroup().deadlineAt, LATER);
});

test('repository: join adds the participant exactly once', () => {
  const group = makeGroup();
  const first = repository.joinGroup(group.code.toLowerCase(), guest, NOW);
  assert.equal(first.code, group.code);
  assertRejected(() => repository.joinGroup(group.code, guest, NOW), JOIN_BLOCKER.duplicate);
  const stored = repository.findGroupByCode(group.code);
  assert.deepEqual(stored.participants.map((p) => p.id), ['u1', 'u2']);
});

test('repository: missing, expired and closed groups reject joins', () => {
  assertRejected(() => repository.joinGroup('ZZZZZZ', guest, NOW), JOIN_BLOCKER.notFound);

  const expired = makeGroup();
  assertRejected(
    () => repository.joinGroup(expired.code, guest, new Date(LATER)),
    JOIN_BLOCKER.expired,
  );
  assert.equal(repository.findGroupByCode(expired.code).participants.length, 1);

  for (const close of [repository.finalizeGroup, repository.cancelGroup]) {
    const closed = makeGroup();
    close(closed.code, organizer);
    assertRejected(() => repository.joinGroup(closed.code, guest, NOW), JOIN_BLOCKER.closed);
    assert.equal(repository.findGroupByCode(closed.code).participants.length, 1);
  }
});
