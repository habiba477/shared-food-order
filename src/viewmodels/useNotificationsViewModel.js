import { useMemo } from 'react';

export default function useNotificationsViewModel({ orders = [], groups = [] } = {}) {
  const items = useMemo(() => {
    const events = [
      ...orders.map((order) => ({
        id: `order-${order.id}`,
        title: `Order ${order.status || 'updated'}`,
        message: `${order.restaurantName || 'Your restaurant'} · ${order.reference || order.id}`,
        createdAt: order.updatedAt || order.createdAt,
        type: 'order',
      })),
      ...groups.map((group) => ({
        id: `group-${group.code}`,
        title: `Group ${group.status || 'updated'}`,
        message: `${group.groupName || 'Group order'} · ${group.code}`,
        createdAt: group.updatedAt || group.createdAt,
        type: 'group',
      })),
    ];
    return events
      .filter((event) => event.createdAt && !Number.isNaN(new Date(event.createdAt).getTime()))
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [orders, groups]);
  return { state: { items, hasItems: items.length > 0 } };
}
