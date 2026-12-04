import { useEffect, useRef, useState } from 'react';
import { cancelOrder, subscribeToOrder } from '../repositories/orderRepository';
import { persistOrderLocally } from '../services/database';
import { syncPending } from '../services/syncService';
import { getDemoOrderStatus, getOrderStatusStep } from '../utils/orderStatus';

const ORDER_STEPS = [
  { title: 'Order placed', detail: 'Your order has been received.' },
  { title: 'Preparing', detail: 'The restaurant is preparing your order.' },
  { title: 'Out for delivery', detail: 'Your order is on its way to you.' },
  { title: 'Delivered', detail: 'Your order has been delivered.' },
];

export default function useOrderTrackingViewModel({ order, address, onOrderUpdate } = {}) {
  const [trackedOrder, setTrackedOrder] = useState(order || null);
  const [liveStatusReceived, setLiveStatusReceived] = useState(false);
  const [now, setNow] = useState(Date.now());
  const onOrderUpdateRef = useRef(onOrderUpdate);
  const lastPublishedRef = useRef(null);
  const hasInitializedRef = useRef(false);

  onOrderUpdateRef.current = onOrderUpdate;

  useEffect(() => {
    setTrackedOrder(order || null);
    setLiveStatusReceived(false);
    lastPublishedRef.current = null;
    hasInitializedRef.current = false;

    return subscribeToOrder(order?.id, (update) => {
      if (!update.demoTracking) setLiveStatusReceived(true);
      setTrackedOrder((current) => current
        ? { ...current, status: update.status, updatedAt: update.updatedAt || new Date().toISOString(), demoTracking: Boolean(update.demoTracking) }
        : current);
    });
  }, [order?.id]);

  useEffect(() => {
    if (!order?.id || order.id !== trackedOrder?.id) return;
    if (String(order.status || '').toLowerCase().includes('cancel') && trackedOrder.status !== order.status) {
      setTrackedOrder(order);
    }
  }, [order?.id, order?.status, trackedOrder?.id, trackedOrder?.status]);

  const demoTracking = Boolean(trackedOrder?.demoTracking && !liveStatusReceived);
  const demoStatus = demoTracking ? getDemoOrderStatus(trackedOrder, now) : null;

  useEffect(() => {
    if (!demoTracking) return undefined;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [demoTracking, trackedOrder?.id]);

  useEffect(() => {
    if (!demoTracking || !trackedOrder || !demoStatus || trackedOrder.status === demoStatus) return;
    setTrackedOrder((current) => {
      if (!current || current.status === demoStatus) return current;
      return { ...current, status: demoStatus, updatedAt: new Date(now).toISOString() };
    });
  }, [demoTracking, demoStatus, trackedOrder, now]);

  useEffect(() => {
    if (!trackedOrder?.id) return;
    const key = `${trackedOrder.id}:${trackedOrder.status}:${trackedOrder.updatedAt || ''}`;
    if (lastPublishedRef.current === key) return;
    lastPublishedRef.current = key;
    if (!hasInitializedRef.current) {
      hasInitializedRef.current = true;
      return;
    }

    // This effect is deliberately used for persistence and parent notifications;
    // neither side effect runs inside a React state updater.
    persistOrderLocally(trackedOrder)
      .then(() => syncPending())
      .catch(() => {});
    onOrderUpdateRef.current?.(trackedOrder);
  }, [trackedOrder]);

  const statusLabel = demoTracking ? demoStatus : trackedOrder?.status || 'Order status unavailable';
  const step = getOrderStatusStep(statusLabel);
  const deliveryAddress = address || trackedOrder?.deliveryAddress || null;
  const addressLine = [
    deliveryAddress?.street,
    deliveryAddress?.building && `Building ${deliveryAddress.building}`,
    deliveryAddress?.apartment && `Apartment ${deliveryAddress.apartment}`,
  ].filter(Boolean).join(', ');
  const isCancelled = step < 0;
  const isDelivered = step === 3;

  const cancel = async () => {
    if (!trackedOrder?.id || !trackedOrder?.userId) throw new Error('This order could not be found.');
    if (getOrderStatusStep(statusLabel) !== 0) throw new Error('Orders can only be cancelled before preparation begins.');
    const updated = await cancelOrder(trackedOrder.id, trackedOrder.userId);
    setTrackedOrder(updated);
    return updated;
  };

  return {
    state: {
      reference: trackedOrder?.reference || (trackedOrder?.id ? `AK-${trackedOrder.id.slice(-8).toUpperCase()}` : 'Not available'),
      status: statusLabel,
      step,
      isCancelled,
      isDelivered,
      isOutForDelivery: step === 2,
      canCancel: Boolean(trackedOrder?.id) && step === 0 && !isCancelled && !isDelivered,
      steps: ORDER_STEPS,
      isDemoTracking: demoTracking,
      recipient: deliveryAddress?.recipient || 'Recipient not set',
      addressLine: addressLine || 'No address provided',
      phone: deliveryAddress?.phone || '',
      createdAt: trackedOrder?.createdAt ? new Date(trackedOrder.createdAt).toLocaleString() : null,
      updatedAt: trackedOrder?.updatedAt ? new Date(trackedOrder.updatedAt).toLocaleString() : null,
      hasOrder: Boolean(trackedOrder?.id),
      title: isCancelled ? 'Order cancelled' : isDelivered ? 'Order delivered' : step === 2 ? 'Your order is on its way' : step === 1 ? 'Your order is being prepared' : 'Order placed',
    },
    actions: { cancel },
  };
}
