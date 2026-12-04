// Run with: node --test tests/
// Uses Node's built-in runner so no packages need installing yet.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import './helpers/setup.mjs';

// validation.js also re-exports Student 1's extensionless model imports, so it must load
// through the setup's resolver (dynamic import runs after the resolver is registered).
const { formatDeadline, parseDeadline } = await import('../src/utils/deadline.js');
const { validateCreateGroupForm, validateDeadline, validateGroupName } = await import(
  '../src/utils/validation.js'
);

// Fixed clock: Tue 1 Dec 2026, 12:00 local time.
const NOW = new Date(2026, 11, 1, 12, 0, 0);

test('group name: required, min and max length', () => {
  assert.equal(validateGroupName(''), 'Please enter a group name.');
  assert.equal(validateGroupName('   '), 'Please enter a group name.');
  assert.match(validateGroupName('ab'), /at least 3/);
  assert.match(validateGroupName('x'.repeat(41)), /40 characters or fewer/);
  assert.equal(validateGroupName('Friday Lunch'), null);
});

test('deadline: accepted formats parse to the right date', () => {
  const at = (text) => parseDeadline(text, NOW).date;
  assert.deepEqual(at('Today at 2:00 PM'), new Date(2026, 11, 1, 14, 0));
  assert.deepEqual(at('tomorrow 9:30 am'), new Date(2026, 11, 2, 9, 30));
  assert.deepEqual(at('2:00 PM'), new Date(2026, 11, 1, 14, 0));
  assert.deepEqual(at('2026-12-05 18:30'), new Date(2026, 11, 5, 18, 30));
  assert.deepEqual(at('2026-12-05T18:30'), new Date(2026, 11, 5, 18, 30));
  assert.deepEqual(at('05/12/2026 6:30 PM'), new Date(2026, 11, 5, 18, 30));
  assert.deepEqual(at('Today at 12:00 AM'), new Date(2026, 11, 1, 0, 0));
});

test('deadline: invalid text gives a format error', () => {
  for (const text of ['soon', 'Today', '5', '13:00 PM', '25:00', '2026-02-31 10:00', 'today at 2:75']) {
    const result = parseDeadline(text, NOW);
    assert.ok(result.error, `expected an error for "${text}"`);
    assert.equal(validateDeadline(text, NOW), result.error);
  }
});

test('deadline: required and must be in the future', () => {
  assert.equal(validateDeadline('', NOW), 'Please enter an order deadline.');
  assert.match(validateDeadline('Today at 11:00 AM', NOW), /must be in the future/);
  assert.match(validateDeadline('Today at 12:00 PM', NOW), /must be in the future/);
  assert.equal(validateDeadline('Today at 12:01 PM', NOW), null);
  assert.equal(validateDeadline('2026-12-02 11:30', NOW), null);
  assert.match(validateDeadline('2026-12-02 12:01', NOW), /within the next 24 hours/);
});

test('form validation: field-specific errors, none when valid', () => {
  const bad = validateCreateGroupForm({ groupName: '', deadline: 'later', deliveryNotes: 'y'.repeat(201) }, NOW);
  assert.deepEqual(Object.keys(bad).sort(), ['deadline', 'deliveryNotes', 'groupName']);

  const good = validateCreateGroupForm(
    { groupName: 'Friday Lunch', deadline: 'Tomorrow at 11:00 AM', deliveryNotes: '' },
    NOW,
  );
  assert.deepEqual(good, {});
});

test('formatDeadline produces a readable string', () => {
  assert.equal(formatDeadline(new Date(2026, 11, 5, 18, 30)), 'Dec 5, 2026, 6:30 PM');
  assert.equal(formatDeadline(new Date(2026, 11, 5, 0, 5)), 'Dec 5, 2026, 12:05 AM');
});
