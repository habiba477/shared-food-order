import { useMemo, useState } from 'react';

const FILTERS = ['All', 'Processing', 'Completed', 'Cancelled'];

function statusForOrder(status) {
  const value = String(status || '').toLowerCase();
  if (value.includes('cancel')) return 'Cancelled';
  if (value.includes('deliver') || value === 'completed' || value === 'complete') return 'Completed';
  return 'Processing';
}

export default function useOrderHistoryViewModel({ orders = [], onReorder, onOpenOrder } = {}) {
  const [filter, setFilter] = useState('All');
  const prepared = useMemo(() => orders.map((order) => ({
    ...order,
    displayId: order.reference || order.id,
    restaurant: order.restaurantName || order.restaurantId || 'Restaurant',
    itemsText: (order.items || []).map((item) => `${item.quantity} ${item.name}`).join(', '),
    dateText: order.createdAt ? new Date(order.createdAt).toLocaleDateString() : 'Date unavailable',
    displayStatus: statusForOrder(order.status),
  })), [orders]);
  const visible = prepared.filter((order) => filter === 'All' || order.displayStatus === filter);
  return {
    state: { filters: FILTERS, filter, orders: visible },
    actions: {
      setFilter,
      reorder: (order) => onReorder?.(order),
      openOrder: (order) => onOpenOrder?.(order),
    },
  };
}
