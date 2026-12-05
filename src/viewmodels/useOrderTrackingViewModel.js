
import { useEffect, useRef, useState } from 'react';
import { cancelOrder, subscribeToOrder } from '../repositories/orderRepository';
import { persistOrderLocally } from '../services/database';
import { fetchDrivingRoute } from '../services/directionsService';
import { syncPending } from '../services/syncService';
import { getDemoOrderStatus, getOrderStatusStep } from '../utils/orderStatus';

const ORDER_STEPS = [
  { title: 'Order placed', detail: 'Your order has been received.' },
  { title: 'Preparing', detail: 'The restaurant is preparing your order.' },
  { title: 'Out for delivery', detail: 'Your order is on its way to you.' },
  { title: 'Delivered', detail: 'Your order has been delivered.' },
];

const EMPTY_DELIVERY_ROUTE = {
  status: 'idle',
  coordinates: [],
  distanceMeters: null,
  durationSeconds: null,
  error: null,
};

function isDeliveredStatus(status) {
  return getOrderStatusStep(status) === 3;
}

export default function useOrderTrackingViewModel({
  order,
  address,
  restaurant,
  onOrderUpdate,
} = {}) {
  const initiallyDelivered = isDeliveredStatus(order?.status);

  const [trackedOrder, setTrackedOrder] = useState(order || null);
  const [liveStatusReceived, setLiveStatusReceived] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [deliveryRoute, setDeliveryRoute] = useState(EMPTY_DELIVERY_ROUTE);
  const [deliveryArrived, setDeliveryArrived] = useState(initiallyDelivered);

  const onOrderUpdateRef = useRef(onOrderUpdate);
  const lastPublishedRef = useRef(null);
  const hasInitializedRef = useRef(false);
  const deliveryArrivedRef = useRef(initiallyDelivered);

  onOrderUpdateRef.current = onOrderUpdate;

  // Reset tracking state when a different order is opened.
  useEffect(() => {
    const alreadyDelivered = isDeliveredStatus(order?.status);

    setTrackedOrder(order || null);
    setLiveStatusReceived(false);
    setDeliveryRoute(EMPTY_DELIVERY_ROUTE);
    setDeliveryArrived(alreadyDelivered);
    setNow(Date.now());

    deliveryArrivedRef.current = alreadyDelivered;
    lastPublishedRef.current = null;
    hasInitializedRef.current = false;

    return subscribeToOrder(order?.id, (update) => {
      if (!update.demoTracking) {
        setLiveStatusReceived(true);
      }

      // Preserve an already completed status from the order subscription.
      if (isDeliveredStatus(update.status)) {
        deliveryArrivedRef.current = true;
        setDeliveryArrived(true);
      }

      setTrackedOrder((current) =>
        current
          ? {
              ...current,
              status: update.status,
              updatedAt: update.updatedAt || new Date().toISOString(),
              demoTracking: Boolean(update.demoTracking),
            }
          : current,
      );
    });
  }, [order?.id]);

  // Preserve cancellation updates coming from the parent.
  useEffect(() => {
    if (!order?.id || order.id !== trackedOrder?.id) return;

    if (
      String(order.status || '').toLowerCase().includes('cancel') &&
      trackedOrder.status !== order.status
    ) {
      setTrackedOrder(order);
    }
  }, [order?.id, order?.status, trackedOrder?.id, trackedOrder?.status]);

  const demoTracking = Boolean(
    trackedOrder?.demoTracking && !liveStatusReceived,
  );

  // The original demo timer still controls the first three steps.
  const timedDemoStatus = demoTracking
    ? getDemoOrderStatus(trackedOrder, now)
    : null;

  const storedOrderIsDelivered = isDeliveredStatus(trackedOrder?.status);

  // Important:
  // The timer is not allowed to mark a demo order Delivered.
  // Only the motorcycle arrival event can complete a new demo journey.
  const demoStatus = demoTracking
    ? deliveryArrived || storedOrderIsDelivered
      ? 'Delivered'
      : getOrderStatusStep(timedDemoStatus) >= 3
        ? 'Out for delivery'
        : timedDemoStatus
    : null;

  // Stop the timer after arrival. Real order updates are not controlled here.
  useEffect(() => {
    if (!demoTracking || deliveryArrived) return undefined;

    const timer = setInterval(() => {
      setNow(Date.now());
    }, 1000);

    return () => clearInterval(timer);
  }, [demoTracking, trackedOrder?.id, deliveryArrived]);

  // Apply time-based demo status changes, with Delivered gated by arrival.
  useEffect(() => {
    if (
      !demoTracking ||
      !trackedOrder ||
      !demoStatus ||
      trackedOrder.status === demoStatus
    ) {
      return;
    }

    setTrackedOrder((current) => {
      if (!current || current.status === demoStatus) return current;

      return {
        ...current,
        status: demoStatus,
        updatedAt: new Date(now).toISOString(),
      };
    });
  }, [demoTracking, demoStatus, trackedOrder, now]);

  const statusLabel = demoTracking
    ? demoStatus
    : trackedOrder?.status || 'Order status unavailable';

  const step = getOrderStatusStep(statusLabel);
  const deliveryAddress = address || trackedOrder?.deliveryAddress || null;
  const isOutForDelivery = step === 2;

  // Fetch the road route only while the order is Out for delivery.
  useEffect(() => {
    if (!isOutForDelivery) {
      setDeliveryRoute((current) =>
        current.status === 'idle' ? current : EMPTY_DELIVERY_ROUTE,
      );

      return undefined;
    }

    let isCurrentRequest = true;

    const controller =
      typeof AbortController !== 'undefined'
        ? new AbortController()
        : null;

    setDeliveryRoute({
      status: 'loading',
      coordinates: [],
      distanceMeters: null,
      durationSeconds: null,
      error: null,
    });

    fetchDrivingRoute(
      restaurant,
      deliveryAddress,
      controller ? { signal: controller.signal } : {},
    )
      .then((route) => {
        if (!isCurrentRequest) return;

        setDeliveryRoute({
          status: 'success',
          coordinates: route.coordinates,
          distanceMeters: route.distanceMeters,
          durationSeconds: route.durationSeconds,
          error: null,
        });
      })
      .catch((error) => {
        if (!isCurrentRequest || error?.name === 'AbortError') return;

        setDeliveryRoute({
          status: 'error',
          coordinates: [],
          distanceMeters: null,
          durationSeconds: null,
          error:
            error?.message || 'The road route could not be loaded.',
        });
      });

    return () => {
      isCurrentRequest = false;
      controller?.abort();
    };
  }, [
    trackedOrder?.id,
    isOutForDelivery,
    restaurant?.latitude,
    restaurant?.longitude,
    address?.latitude,
    address?.longitude,
    trackedOrder?.deliveryAddress?.latitude,
    trackedOrder?.deliveryAddress?.longitude,
  ]);

  // Persist every actual order-status change through the existing architecture.
  useEffect(() => {
    if (!trackedOrder?.id) return;

    const key = `${trackedOrder.id}:${trackedOrder.status}:${trackedOrder.updatedAt || ''}`;

    if (lastPublishedRef.current === key) return;

    lastPublishedRef.current = key;

    if (!hasInitializedRef.current) {
      hasInitializedRef.current = true;
      return;
    }

    persistOrderLocally(trackedOrder)
      .then(() => syncPending())
      .catch(() => {});

    onOrderUpdateRef.current?.(trackedOrder);
  }, [trackedOrder]);

  const addressLine = [
    deliveryAddress?.street,
    deliveryAddress?.building &&
      `Building ${deliveryAddress.building}`,
    deliveryAddress?.apartment &&
      `Apartment ${deliveryAddress.apartment}`,
  ]
    .filter(Boolean)
    .join(', ');

  const isCancelled = step < 0;
  const isDelivered = step === 3;

  const cancel = async () => {
    if (!trackedOrder?.id || !trackedOrder?.userId) {
      throw new Error('This order could not be found.');
    }

    if (getOrderStatusStep(statusLabel) !== 0) {
      throw new Error(
        'Orders can only be cancelled before preparation begins.',
      );
    }

    const updated = await cancelOrder(
      trackedOrder.id,
      trackedOrder.userId,
    );

    setTrackedOrder(updated);
    return updated;
  };

  // Called by the map when the simulated motorcycle reaches the destination.
  const markDeliveryArrived = () => {
    if (!demoTracking || !isOutForDelivery) return;

    // Prevent duplicate arrival messages from completing the order twice.
    if (deliveryArrivedRef.current) return;

    // Arrival is accepted only after a valid road route has loaded.
    if (
      deliveryRoute.status !== 'success' ||
      !Array.isArray(deliveryRoute.coordinates) ||
      deliveryRoute.coordinates.length < 2
    ) {
      return;
    }

    if (isCancelled || isDelivered) return;

    const arrivedAt = new Date().toISOString();

    deliveryArrivedRef.current = true;
    setDeliveryArrived(true);

    // This status update triggers the existing persistence effect above.
    setTrackedOrder((current) => {
      if (!current) return current;
      if (getOrderStatusStep(current.status) < 0) return current;

      return {
        ...current,
        status: 'Delivered',
        updatedAt: arrivedAt,
      };
    });
  };

  return {
    state: {
      reference:
        trackedOrder?.reference ||
        (trackedOrder?.id
          ? `AK-${trackedOrder.id.slice(-8).toUpperCase()}`
          : 'Not available'),
      status: statusLabel,
      step,
      isCancelled,
      isDelivered,
      isOutForDelivery,
      canCancel:
        Boolean(trackedOrder?.id) &&
        step === 0 &&
        !isCancelled &&
        !isDelivered,
      steps: ORDER_STEPS,
      isDemoTracking: demoTracking,
      deliveryArrived,
      deliveryRoute,
      recipient: deliveryAddress?.recipient || 'Recipient not set',
      addressLine: addressLine || 'No address provided',
      phone: deliveryAddress?.phone || '',
      createdAt: trackedOrder?.createdAt
        ? new Date(trackedOrder.createdAt).toLocaleString()
        : null,
      updatedAt: trackedOrder?.updatedAt
        ? new Date(trackedOrder.updatedAt).toLocaleString()
        : null,
      hasOrder: Boolean(trackedOrder?.id),
      title: isCancelled
        ? 'Order cancelled'
        : isDelivered
          ? 'Order delivered'
          : step === 2
            ? 'Your order is on its way'
            : step === 1
              ? 'Your order is being prepared'
              : 'Order placed',
    },
    actions: {
      cancel,
      markDeliveryArrived,
    },
  };
}
