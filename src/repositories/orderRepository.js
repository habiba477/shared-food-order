
import { isSupabaseConfigured, supabase } from '../services/supabase';
import {
  saveOrderLocally,
  updateLocalOrderStatus,
  getLocalOrders,
} from '../services/database';
import { syncPending } from '../services/syncService';
import { calculateOrderFees } from '../utils/orderFees';

const PAYMENT_METHODS = new Set([
  'cash_on_delivery',
  'card_on_delivery',
  'instapay_on_delivery',
]);

function makeId() {
  return `ord-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export async function createOrder({
  user,
  restaurant,
  items,
  deliveryAddress,
  groupId = null,
  paymentMethod = 'cash_on_delivery',
}) {
  if (!user?.userId) {
    throw new Error('Please sign in before placing an order.');
  }

  if (
    !restaurant?.providerId ||
    !Array.isArray(items) ||
    items.length === 0
  ) {
    throw new Error(
      'Your cart is empty. Add an item before placing your order.',
    );
  }

  if (!PAYMENT_METHODS.has(paymentMethod)) {
    throw new Error('Please select a valid payment method.');
  }

  const id = makeId();
  const createdAt = new Date().toISOString();

  const orderItems = items.map((item) => ({
    id: `${id}-${item.cartItemId}`,
    menuItemId: item.menuItemId,
    name: item.name,
    price: item.price,
    quantity: item.quantity,
  }));

  const foodSubtotal = orderItems.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0,
  );

  const fees = calculateOrderFees(foodSubtotal, restaurant);

  const order = {
    id,
    reference: `AK-${id.slice(-8).toUpperCase()}`,
    userId: user.userId,
    restaurantId: restaurant.providerId,
    restaurantName: restaurant.name,
    groupId,
    foodSubtotal: fees.subtotal,
    deliveryFee: fees.deliveryFee,
    serviceFee: fees.serviceFee,
    total: fees.total,
    paymentMethod,
    status: 'Order placed',
    demoTracking: true,
    deliveryAddress,
    items: orderItems,
    createdAt,
    updatedAt: createdAt,
  };

  await saveOrderLocally(order);
  syncPending().catch(() => {});

  return order;
}

export async function updateOrderStatus(orderId, status) {
  const order = await updateLocalOrderStatus(orderId, status);
  await syncPending();
  return order;
}

export async function cancelOrder(orderId, userId) {
  const orders = await getLocalOrders(userId);
  const order = orders.find((item) => item.id === orderId);

  if (!order) {
    throw new Error(
      'This order could not be found. Refresh your order history and try again.',
    );
  }

  if (String(order.status || '').toLowerCase() !== 'order placed') {
    throw new Error(
      'Orders can only be cancelled before preparation begins.',
    );
  }

  return updateOrderStatus(orderId, 'Cancelled');
}

export function subscribeToOrder(orderId, onUpdate) {
  if (
    !isSupabaseConfigured ||
    !orderId ||
    typeof onUpdate !== 'function'
  ) {
    return () => {};
  }

  const channel = supabase
    .channel(`order-${orderId}`)
    .on(
      'postgres_changes',
      {
        event: 'UPDATE',
        schema: 'public',
        table: 'orders',
        filter: `id=eq.${orderId}`,
      },
      ({ new: row }) => {
        if (row?.status) {
          onUpdate({
            status: row.status,
            updatedAt: row.updated_at || null,
            demoTracking: Boolean(row.demo_tracking),
          });
        }
      },
    )
    .subscribe();

  return () => supabase.removeChannel(channel);
}
