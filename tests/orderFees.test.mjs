import assert from 'node:assert/strict';
import { test } from 'node:test';
import './helpers/setup.mjs';

const { calculateOrderFees, DEFAULT_DELIVERY_FEE_PIASTERS } = await import('../src/config/orderFees.js');

test('order fees calculate delivery, service fee and total in piasters', () => {
  const fees = calculateOrderFees(10000);
  assert.equal(fees.subtotal, 10000);
  assert.equal(fees.deliveryFee, DEFAULT_DELIVERY_FEE_PIASTERS);
  assert.equal(fees.serviceFee, 500);
  assert.equal(fees.total, 13000);
  assert.equal(fees.totalLabel, 'EGP 130.00');
});

test('restaurant-specific delivery and fixed service fees override defaults', () => {
  const fees = calculateOrderFees(10000, { deliveryFee: 3500, serviceFee: 750 });
  assert.equal(fees.deliveryFee, 3500);
  assert.equal(fees.serviceFee, 750);
  assert.equal(fees.total, 14250);
});


test('missing restaurant fee overrides fall back to the standard fees', () => {
  const fees = calculateOrderFees(10000, { deliveryFee: null, serviceFee: null });
  assert.equal(fees.deliveryFee, DEFAULT_DELIVERY_FEE_PIASTERS);
  assert.equal(fees.serviceFee, 500);
});
