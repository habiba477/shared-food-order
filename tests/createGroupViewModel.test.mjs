// Run with: node --test "tests/*.test.mjs"
import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import './helpers/setup.mjs';

const { renderHook } = await import('react');
const repository = await import('../src/repositories/groupRepository.js');
const { getProviders } = await import('../src/repositories/restaurantRepository.js');
const { default: useViewModel } = await import('../src/viewmodels/useCreateGroupOrderViewModel.js');
const { default: useJoinViewModel } = await import(
  '../src/viewmodels/useJoinGroupOrderViewModel.js'
);

const organizer = { userId: 'u1', displayName: 'Organizer' };
const available = getProviders().find((provider) => provider.isAvailable);
const unavailable = getProviders().find((provider) => !provider.isAvailable);

function setup({ providerId = available.providerId, user = organizer, onCreated } = {}) {
  const created = [];
  const hook = renderHook(() =>
    useViewModel({ providerId, user, onCreated: onCreated ?? ((code) => created.push(code)) }),
  );
  return { hook, created };
}

function fill(hook, { name = '  Friday Lunch ', deadline = 'Tomorrow at 2:00 PM' } = {}) {
  hook.view.setGroupName(name);
  hook.view.setDeadline(deadline);
  hook.view.setDeliveryNotes(' Building A ');
}

beforeEach((t) => {
  t.mock.method(console, 'error', () => {});
});

test('shows the selected restaurant name', () => {
  assert.equal(setup().hook.view.providerName, available.name);
  assert.equal(setup({ providerId: 'missing' }).hook.view.providerName, 'Selected restaurant');
});

test('submit creates the group in the repository and reports its code', async () => {
  const { hook, created } = setup();
  fill(hook);
  await hook.view.submit();

  assert.equal(created.length, 1);
  const group = repository.findGroupByCode(created[0]);
  assert.equal(group.groupName, 'Friday Lunch');
  assert.equal(group.deliveryNotes, 'Building A');
  assert.equal(group.organizerId, 'u1');

  const expected = new Date();
  expected.setDate(expected.getDate() + 1);
  expected.setHours(14, 0, 0, 0);
  assert.equal(group.deadlineAt, expected.toISOString());
  assert.match(group.deadline, /^[A-Z][a-z]{2} \d{1,2}, \d{4}, 2:00 PM$/);
});

test('invalid fields create nothing, and editing clears the error', async () => {
  const { hook, created } = setup();
  fill(hook, { name: '', deadline: '2020-01-01 10:00' });
  await hook.view.submit();
  assert.deepEqual(Object.keys(hook.view.errors).sort(), ['deadline', 'groupName']);
  assert.deepEqual(created, []);
  hook.view.setGroupName('Lunch');
  assert.equal(hook.view.errors.groupName, undefined);
});

test('duplicate submissions create only one group', async (t) => {
  const random = t.mock.method(Math, 'random');
  const { hook, created } = setup();
  fill(hook);

  const { submit } = hook.view;
  const first = submit();
  assert.equal(hook.view.isSubmitting, true);
  hook.view.setGroupName('Changed');
  await Promise.all([first, submit(), hook.view.submit()]);
  await hook.view.submit();

  assert.equal(created.length, 1);
  assert.equal(random.mock.callCount(), 6, 'exactly one code was generated');
  assert.equal(hook.view.isSubmitting, false);
});

test('rule violations show the rule message and create nothing', async (t) => {
  const random = t.mock.method(Math, 'random');
  const cases = [
    [{ providerId: unavailable.providerId }, /unavailable right now/],
    [{ providerId: null }, /No restaurant selected/],
    [{ user: null }, /sign in/],
  ];
  for (const [options, message] of cases) {
    const { hook, created } = setup(options);
    fill(hook);
    await hook.view.submit();
    assert.match(hook.view.formError, message);
    assert.deepEqual(created, []);
    assert.equal(hook.view.isSubmitting, false);
  }
  assert.equal(random.mock.callCount(), 0);
});

test('unexpected failure shows a friendly message and allows retry', async (t) => {
  const { hook, created } = setup();
  fill(hook);
  const random = t.mock.method(Math, 'random', () => {
    throw new Error('boom');
  });
  await hook.view.submit();
  assert.match(hook.view.formError, /went wrong while creating/);

  random.mock.restore();
  await hook.view.submit();
  assert.equal(created.length, 1);
});

test('navigation failure shows the code and does not create a second group', async () => {
  let calls = 0;
  let code;
  const { hook } = setup({
    onCreated: (value) => {
      calls += 1;
      code = value;
      throw new Error('navigation');
    },
  });
  fill(hook);
  await hook.view.submit();
  assert.ok(hook.view.formError.includes(code));
  await hook.view.submit();
  assert.equal(calls, 1);
});

test('no navigation if the screen was left during creation', async () => {
  const { hook, created } = setup();
  fill(hook);
  const pending = hook.view.submit();
  hook.unmount();
  await pending;
  assert.deepEqual(created, []);
});

test('a group created on one screen can be joined on the other', async () => {
  const { hook, created } = setup();
  fill(hook);
  await hook.view.submit();

  const joined = [];
  const user = { userId: 'u2', displayName: 'Guest' };
  const join = renderHook(() => useJoinViewModel({ user, onJoined: (c) => joined.push(c) }));
  join.view.setGroupCode(created[0]);
  await join.view.findGroup();
  await join.view.confirmJoin();
  assert.deepEqual(joined, created);
});
