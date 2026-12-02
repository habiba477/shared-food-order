import { saveOrderLocally, updateLocalOrderStatus } from '../services/database';
import { syncPending } from '../services/syncService';

function makeId() {
  return `ord-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export async function createOrder({ user, restaurant, items, deliveryAddress, groupId = null }) {
  if (!user?.userId) throw new Error('Please sign in before placing an order.');
  if (!restaurant?.providerId || !Array.isArray(items) || items.length === 0) {
    throw new Error('Your cart is empty. Add an item before placing your order.');
  }

  const id = makeId();
  const orderItems = items.map((item) => ({
    id: `${id}-${item.cartItemId}`,
    menuItemId: item.menuItemId,
    name: item.name,
    price: item.price,
    quantity: item.quantity,
  }));
  const order = {
    id,
    reference: `AK-${id.slice(-8).toUpperCase()}`,
    userId: user.userId,
    restaurantId: restaurant.providerId,
    restaurantName: restaurant.name,
    groupId,
    total: orderItems.reduce((sum, item) => sum + item.price * item.quantity, 0),
    status: 'Order placed',
    deliveryAddress,
    items: orderItems,
    createdAt: new Date().toISOString(),
  };

  await saveOrderLocally(order);
  syncPending().catch((error) => console.warn('Order saved on this device and will sync when the connection is available.', error?.code));
  return order;
}

export async function updateOrderStatus(orderId, status) {
  const order = await updateLocalOrderStatus(orderId, status);
  syncPending().catch((error) => console.warn('Order status saved on this device and will sync when the connection is available.', error?.code));
  return order;
}
