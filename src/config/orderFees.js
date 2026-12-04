import { formatPrice } from '../utils/format';

// Default demo fees in piasters (100 piasters = EGP 1).
// These are centralized so the business can change them without touching checkout logic.
export const DEFAULT_DELIVERY_FEE_PIASTERS = 2500; // EGP 25.00
export const DEFAULT_SERVICE_FEE_RATE = 0.05; // 5% of food subtotal

function nonNegativeNumber(value, fallback) {
  if (value === null || value === undefined || value === '') return fallback;
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? Math.round(number) : fallback;
}

export function calculateOrderFees(subtotal, restaurant = {}) {
  const safeSubtotal = nonNegativeNumber(subtotal, 0);
  const deliveryFee = nonNegativeNumber(restaurant?.deliveryFee, DEFAULT_DELIVERY_FEE_PIASTERS);
  const serviceFee = restaurant?.serviceFee !== undefined && restaurant?.serviceFee !== null
    ? nonNegativeNumber(restaurant.serviceFee, 0)
    : Math.round(safeSubtotal * DEFAULT_SERVICE_FEE_RATE);

  return {
    subtotal: safeSubtotal,
    deliveryFee,
    serviceFee,
    total: safeSubtotal + deliveryFee + serviceFee,
    subtotalLabel: formatPrice(safeSubtotal),
    deliveryFeeLabel: formatPrice(deliveryFee),
    serviceFeeLabel: formatPrice(serviceFee),
    totalLabel: formatPrice(safeSubtotal + deliveryFee + serviceFee),
  };
}
