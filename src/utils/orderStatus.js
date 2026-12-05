export const DEMO_ORDER_STATUSES = ['Order placed', 'Preparing', 'Out for delivery', 'Delivered'];
export const DEMO_ORDER_STEP_MS = 12000;

export function getDemoOrderStep(order, now = Date.now()) {
  if (!order?.demoTracking || String(order.status || '').toLowerCase().includes('cancel')) return -1;
  const createdAt = Date.parse(order.createdAt || '');
  if (!Number.isFinite(createdAt)) return 0;
  return Math.max(0, Math.min(DEMO_ORDER_STATUSES.length - 1, Math.floor(Math.max(0, now - createdAt) / DEMO_ORDER_STEP_MS)));
}

export function getDemoOrderStatus(order, now = Date.now()) {
  const step = getDemoOrderStep(order, now);
  return step < 0 ? order?.status || 'Cancelled' : DEMO_ORDER_STATUSES[step];
}

export function getOrderStatusStep(status) {
  const value = String(status || '')
    .toLowerCase()
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (value.includes('cancel')) return -1;

  // Check this before "delivered": "out for delivery" contains "delivery",
  // but it is still step 2, not the completed/delivered step.
  if (value.includes('out for')) return 2;

  if (value.includes('deliver') || value === 'completed' || value === 'complete') return 3;
  if (value.includes('prepar')) return 1;
  return 0;
}
