import assert from 'node:assert/strict';
import { test } from 'node:test';
import './helpers/setup.mjs';

const { normalizeEgyptianPhone, validateEgyptianPhone, validateDeliveryAddress, validateDeadline } = await import('../src/utils/validation.js');
const NOW = new Date(2026, 11, 1, 12, 0, 0);

test('Egyptian mobile numbers accept the four local prefixes and normalize to +20', () => {
  for (const phone of ['01012345678', '01112345678', '01212345678', '01512345678']) {
    assert.equal(validateEgyptianPhone(phone), null);
    assert.equal(normalizeEgyptianPhone(phone), `+20${phone.slice(1)}`);
  }
  assert.equal(normalizeEgyptianPhone('+201012345678'), '+201012345678');
});

test('Egyptian mobile validation rejects invalid lengths and non-mobile prefixes', () => {
  for (const phone of ['', '0123456789', '0101234567', '01612345678', '+441234567890']) {
    assert.ok(validateEgyptianPhone(phone));
    assert.equal(normalizeEgyptianPhone(phone), '');
  }
});


test('a supported prefix with fewer than 11 digits gets a length-specific message', () => {
  for (const prefix of ['010', '011', '012', '015']) {
    assert.match(validateEgyptianPhone(`${prefix}1234567`), /exactly 11 digits/);
  }
  assert.match(validateEgyptianPhone('01612345678'), /starting with 010, 011, 012 or 015/);
  assert.equal(validateEgyptianPhone('+201012345678'), null);
});

test('delivery address validation checks required details and accepts a valid Egyptian address', () => {
  const invalid = validateDeliveryAddress({ recipient: '', phone: '0101234567', street: '', building: '' });
  assert.deepEqual(Object.keys(invalid).sort(), ['building', 'phone', 'recipient', 'street']);
  const valid = validateDeliveryAddress({
    recipient: 'Mourad Waleed',
    phone: '01012345678',
    street: 'Tahrir Street, Dokki',
    building: '12',
    apartment: '5',
    instructions: 'Call on arrival',
  });
  assert.deepEqual(valid, {});
});

test('group deadline must be future-dated and within 24 hours', () => {
  assert.equal(validateDeadline('2026-12-02 11:30', NOW), null);
  assert.match(validateDeadline('2026-12-02 12:01', NOW), /within the next 24 hours/);
  assert.match(validateDeadline('2026-12-01 11:59', NOW), /must be in the future/);
});
