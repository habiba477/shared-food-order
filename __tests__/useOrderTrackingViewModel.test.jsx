import { act, renderHook, waitFor } from '@testing-library/react-native';
import useOrderTrackingViewModel from '../src/viewmodels/useOrderTrackingViewModel';
import { subscribeToOrder } from '../src/repositories/orderRepository';
import { persistOrderLocally } from '../src/services/database';
import { fetchDrivingRoute } from '../src/services/directionsService';
import { syncPending } from '../src/services/syncService';

jest.mock('../src/repositories/orderRepository', () => ({
  cancelOrder: jest.fn(),
  subscribeToOrder: jest.fn(() => jest.fn()),
}));

jest.mock('../src/services/database', () => ({
  persistOrderLocally: jest.fn(async () => undefined),
}));

jest.mock('../src/services/directionsService', () => ({
  fetchDrivingRoute: jest.fn(),
}));

jest.mock('../src/services/syncService', () => ({
  syncPending: jest.fn(async () => undefined),
}));

const restaurant = {
  providerId: 'restaurant-1',
  name: 'Test Restaurant',
  latitude: 30.01,
  longitude: 31.49,
};

const address = {
  street: 'Test Street',
  latitude: 30.12,
  longitude: 31.61,
};

const route = {
  coordinates: [
    { latitude: 30.01, longitude: 31.49 },
    { latitude: 30.04, longitude: 31.52 },
    { latitude: 30.12, longitude: 31.61 },
  ],
  distanceMeters: 2500,
  durationSeconds: 420,
};

const order = (status) => ({
  id: 'order-123',
  userId: 'user-123',
  status,
  demoTracking: false,
  createdAt: new Date().toISOString(),
  deliveryAddress: address,
});

async function flush() {
  await act(async () => {});
}

beforeEach(() => {
  jest.clearAllMocks();
  subscribeToOrder.mockReturnValue(jest.fn());
  persistOrderLocally.mockResolvedValue(undefined);
  syncPending.mockResolvedValue(undefined);
});

test('fetches and exposes road geometry while the order is out for delivery', async () => {
  fetchDrivingRoute.mockResolvedValue(route);

  const { result } = await renderHook(() => useOrderTrackingViewModel({
    order: order('Out for delivery'),
    restaurant,
  }));

  await flush();
  await waitFor(() => expect(fetchDrivingRoute).toHaveBeenCalled());
  await waitFor(() => expect(result.current.state.deliveryRoute.status).toBe('success'));

  expect(fetchDrivingRoute).toHaveBeenCalledWith(
    restaurant,
    address,
    expect.objectContaining({ signal: expect.anything() }),
  );
  expect(result.current.state.isOutForDelivery).toBe(true);
  expect(result.current.state.deliveryRoute).toEqual({
    status: 'success',
    coordinates: route.coordinates,
    distanceMeters: 2500,
    durationSeconds: 420,
    error: null,
  });
});

test('does not request a route before the order is out for delivery', async () => {
  const { result } = await renderHook(() => useOrderTrackingViewModel({
    order: order('Preparing'),
    restaurant,
  }));

  await flush();
  await waitFor(() => expect(result.current.state.isOutForDelivery).toBe(false));

  expect(result.current.state.isOutForDelivery).toBe(false);
  expect(result.current.state.deliveryRoute.status).toBe('idle');
  expect(fetchDrivingRoute).not.toHaveBeenCalled();
});

test('exposes a friendly route error when the routing service fails', async () => {
  fetchDrivingRoute.mockRejectedValue(new Error('Road-routing service unavailable.'));

  const { result } = await renderHook(() => useOrderTrackingViewModel({
    order: order('Out for delivery'),
    restaurant,
  }));

  await flush();
  await waitFor(() => expect(result.current.state.deliveryRoute.status).toBe('error'));

  expect(result.current.state.deliveryRoute).toEqual({
    status: 'error',
    coordinates: [],
    distanceMeters: null,
    durationSeconds: null,
    error: 'Road-routing service unavailable.',
  });
});
