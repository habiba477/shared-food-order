import assert from 'node:assert/strict';
import { test } from 'node:test';
import './helpers/setup.mjs';

const { getMembershipRowsForCurrentUser } = await import('../src/utils/groupSync.js');

test('group sync writes only the signed-in user membership row', () => {
  const participants = [
    { id: 'organizer-1', name: 'Organizer' },
    { id: 'member-2', name: 'Member' },
  ];

  assert.deepEqual(getMembershipRowsForCurrentUser(participants, 'GROUP01', 'organizer-1'), [
    { group_id: 'GROUP01', user_id: 'organizer-1', display_name: 'Organizer' },
  ]);
});

test('group sync does not create memberships for other users or invalid data', () => {
  assert.deepEqual(getMembershipRowsForCurrentUser([{ id: 'other', name: 'Other' }], 'GROUP01', 'me'), []);
  assert.deepEqual(getMembershipRowsForCurrentUser([], 'GROUP01', 'me'), []);
  assert.deepEqual(getMembershipRowsForCurrentUser([], '', 'me'), []);
});
