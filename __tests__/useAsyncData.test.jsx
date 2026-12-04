// The shared useAsyncData hook: request identity (isFor) and race safety.
import { act, renderHook, waitFor } from '@testing-library/react-native';
import useAsyncData from '../src/hooks/useAsyncData';
import { fail, ok } from '../src/utils/errors';

function deferred() {
  let resolve;
  const promise = new Promise((res) => { resolve = res; });
  return { promise, resolve };
}

describe('isFor(...inputs)', () => {
  test('is false until a request has finished, then true only for the inputs that produced the state', async () => {
    const view = await renderHook(({ id }) => useAsyncData(async () => ok(`data-${id}`), [id]), {
      initialProps: { id: 'a' },
    });
    await waitFor(() => expect(view.result.current.data).toBe('data-a'));

    expect(view.result.current.isFor('a')).toBe(true);
    expect(view.result.current.isFor('b')).toBe(false);
    expect(view.result.current.isFor()).toBe(false);
    expect(view.result.current.isFor('a', 'extra')).toBe(false);
  });

  test('right after the inputs change, the old result is NOT for the new inputs', async () => {
    const log = [];
    const view = await renderHook(
      ({ id }) => {
        const r = useAsyncData(async () => ok(`data-${id}`), [id]);
        log.push({ id, data: r.data, forCurrent: r.isFor(id) });
        return r;
      },
      { initialProps: { id: 'a' } }
    );
    await waitFor(() => expect(view.result.current.data).toBe('data-a'));
    const before = log.length;

    await view.rerender({ id: 'b' });
    await waitFor(() => expect(view.result.current.data).toBe('data-b'));

    const afterChange = log.slice(before);
    // Whatever was rendered with the new id while it still held the old data was flagged as not current.
    afterChange.forEach((entry) => {
      if (entry.data === 'data-a') expect(entry.forCurrent).toBe(false);
      if (entry.data === 'data-b') expect(entry.forCurrent).toBe(true);
    });
    expect(afterChange.some((entry) => entry.data === 'data-a' && entry.id === 'b')).toBe(true);
  });

  test('also covers failed requests', async () => {
    const view = await renderHook(({ id }) => useAsyncData(async () => (id === 'bad' ? fail('SERVER') : ok(id)), [id]), {
      initialProps: { id: 'bad' },
    });
    await waitFor(() => expect(view.result.current.error).not.toBeNull());
    expect(view.result.current.isFor('bad')).toBe(true);
    expect(view.result.current.isFor('good')).toBe(false);
  });
});

describe('race safety', () => {
  test('a slow older request cannot overwrite a newer one', async () => {
    const gates = { a: deferred(), b: deferred() };
    const view = await renderHook(({ id }) => useAsyncData(() => gates[id].promise.then(() => ok(`data-${id}`)), [id]), {
      initialProps: { id: 'a' },
    });
    await view.rerender({ id: 'b' });

    await act(async () => gates.b.resolve());
    await waitFor(() => expect(view.result.current.data).toBe('data-b'));
    await act(async () => gates.a.resolve());

    expect(view.result.current.data).toBe('data-b');
    expect(view.result.current.isFor('b')).toBe(true);
  });

  test('reload() runs again with the same inputs', async () => {
    const load = jest.fn(async () => ok('x'));
    const view = await renderHook(() => useAsyncData(load, ['same']));
    await waitFor(() => expect(view.result.current.data).toBe('x'));

    await act(async () => view.result.current.reload());
    await waitFor(() => expect(load).toHaveBeenCalledTimes(2));
    expect(view.result.current.isFor('same')).toBe(true);
  });
});
