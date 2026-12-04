// The map widget's load lifecycle: loading -> ready, or error after a timeout; retry starts over.
import { act, renderHook } from '@testing-library/react-native';
import useMapLoadState, { MAP_LOAD_TIMEOUT_MS } from '../src/hooks/useMapLoadState';

const advance = (ms) => act(async () => { jest.advanceTimersByTime(ms); });

beforeEach(() => jest.useFakeTimers());
afterEach(() => {
  jest.clearAllTimers();
  jest.useRealTimers();
});

test('starts loading and fails visibly after the timeout if the map never reports loaded', async () => {
  const { result } = await renderHook(() => useMapLoadState());
  expect(result.current.status).toBe('loading');
  expect(result.current.attempt).toBe(0);

  await advance(MAP_LOAD_TIMEOUT_MS - 1);
  expect(result.current.status).toBe('loading');
  await advance(1);
  expect(result.current.status).toBe('error');
});

test('a map that reports loaded in time is never turned into an error', async () => {
  const { result } = await renderHook(() => useMapLoadState());
  await act(async () => result.current.markLoaded());
  expect(result.current.status).toBe('ready');

  await advance(MAP_LOAD_TIMEOUT_MS * 3);
  expect(result.current.status).toBe('ready');
});

test('retry starts a new attempt: loading again, with a fresh timeout', async () => {
  const { result } = await renderHook(() => useMapLoadState());
  await advance(MAP_LOAD_TIMEOUT_MS + 1);
  expect(result.current.status).toBe('error');

  await act(async () => result.current.retry());
  expect(result.current.attempt).toBe(1);
  expect(result.current.status).toBe('loading');

  await advance(MAP_LOAD_TIMEOUT_MS - 1);
  expect(result.current.status).toBe('loading'); // the old timer did not fire early
  await advance(1);
  expect(result.current.status).toBe('error');
});

test('after a retry the map can load successfully', async () => {
  const { result } = await renderHook(() => useMapLoadState());
  await advance(MAP_LOAD_TIMEOUT_MS + 1);
  await act(async () => result.current.retry());
  await act(async () => result.current.markLoaded());

  expect(result.current.status).toBe('ready');
  await advance(MAP_LOAD_TIMEOUT_MS * 2);
  expect(result.current.status).toBe('ready');
});

test('nothing is timed while no map is rendered; enabling it starts the timer', async () => {
  const view = await renderHook(({ enabled }) => useMapLoadState({ enabled }), { initialProps: { enabled: false } });
  await advance(MAP_LOAD_TIMEOUT_MS * 2);
  expect(view.result.current.status).toBe('loading'); // never errors for a map that is not shown

  await view.rerender({ enabled: true });
  await advance(MAP_LOAD_TIMEOUT_MS + 1);
  expect(view.result.current.status).toBe('error');
});

test('supports a custom timeout and cleans its timer up on unmount', async () => {
  const view = await renderHook(() => useMapLoadState({ timeoutMs: 1000 }));
  await advance(999);
  expect(view.result.current.status).toBe('loading');
  await advance(1);
  expect(view.result.current.status).toBe('error');

  // The test library schedules timers of its own, so identify OUR timer by its unusual delay
  // and check that unmounting clears exactly that timer.
  const setSpy = jest.spyOn(global, 'setTimeout');
  const clearSpy = jest.spyOn(global, 'clearTimeout');
  const second = await renderHook(() => useMapLoadState({ timeoutMs: 1234 }));
  const index = setSpy.mock.calls.findIndex((call) => call[1] === 1234);
  expect(index).toBeGreaterThanOrEqual(0);
  const timerId = setSpy.mock.results[index].value;

  await second.unmount();
  expect(clearSpy).toHaveBeenCalledWith(timerId);
  setSpy.mockRestore();
  clearSpy.mockRestore();
});
