import assert from 'node:assert/strict';
import { test } from 'node:test';
import './helpers/setup.mjs';

const { getDemoOrderStatus, getOrderStatusStep, DEMO_ORDER_STEP_MS } = await import('../src/utils/orderStatus.js');
const order = { demoTracking: true, status: 'Order placed', createdAt: '2026-12-03T10:00:00.000Z' };
const start = Date.parse(order.createdAt);

test('demo order status advances from its original creation time', () => {
  assert.equal(getDemoOrderStatus(order, start), 'Order placed');
  assert.equal(getDemoOrderStatus(order, start + DEMO_ORDER_STEP_MS), 'Preparing');
  assert.equal(getDemoOrderStatus(order, start + DEMO_ORDER_STEP_MS * 2), 'Out for delivery');
  assert.equal(getDemoOrderStatus(order, start + DEMO_ORDER_STEP_MS * 3), 'Delivered');
});

test('cancelled orders do not advance and are not eligible for cancellation again', () => {
  const cancelled = { ...order, status: 'Cancelled' };
  assert.equal(getDemoOrderStatus(cancelled, start + DEMO_ORDER_STEP_MS * 5), 'Cancelled');
  assert.equal(getOrderStatusStep('Cancelled'), -1);
});


test('out-for-delivery is distinct from delivered', () => {
  assert.equal(getOrderStatusStep('Out for delivery'), 2);
  assert.equal(getOrderStatusStep('out_for_delivery'), 2);
  assert.equal(getOrderStatusStep('out-for-delivery'), 2);
  assert.equal(getOrderStatusStep('Delivered'), 3);
  assert.equal(getOrderStatusStep('Order delivered'), 3);
  assert.equal(getOrderStatusStep('Completed'), 3);
});
