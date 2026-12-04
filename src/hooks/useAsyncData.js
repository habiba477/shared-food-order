import { useCallback, useEffect, useRef, useState } from 'react';
import { createError, ERROR_CODES } from '../utils/errors';

// Runs `load()` (which must resolve to a Result: { data, error }) whenever
// `deps` change, and when reload() is called.
//
// - Race safe: every request gets an id; only the latest request may update
//   state, so a slow older response can never overwrite a newer one.
// - Never throws: a rejected promise becomes an UNKNOWN error.
// - Keeps the previous data while a new request is loading (no flicker);
//   data is cleared when a request fails.
// - Ignores results that arrive after the component unmounted.
// - isFor(...values): true only when the current state was produced by a request made with exactly
//   these inputs. A ViewModel uses it to avoid showing the previous input's data or error for the
//   render(s) before the new request starts (state is replaced only when a request finishes).
export default function useAsyncData(load, deps = []) {
  const [state, setState] = useState({ data: null, error: null, loading: true, key: null });
  const latestRequest = useRef(0);
  const mounted = useRef(true);
  const loadRef = useRef(load);
  loadRef.current = load;
  const depsRef = useRef(deps);
  depsRef.current = deps;

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const run = useCallback(() => {
    const requestId = ++latestRequest.current;
    const requestKey = depsRef.current; // the inputs this request is made for
    setState((previous) => ({ ...previous, error: null, loading: true }));

    Promise.resolve()
      .then(() => loadRef.current())
      .catch(() => ({ data: null, error: createError(ERROR_CODES.UNKNOWN) }))
      .then((result) => {
        if (!mounted.current || requestId !== latestRequest.current) return;

        if (!result || (!result.error && result.data === undefined)) {
          setState({ data: null, error: createError(ERROR_CODES.INVALID_DATA), loading: false, key: requestKey });
        } else if (result.error) {
          setState({ data: null, error: result.error, loading: false, key: requestKey });
        } else {
          setState({ data: result.data, error: null, loading: false, key: requestKey });
        }
      });
  }, []);

  useEffect(() => {
    run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  const isFor = useCallback(
    (...values) =>
      state.key !== null &&
      state.key.length === values.length &&
      values.every((value, index) => Object.is(value, state.key[index])),
    [state.key]
  );

  const { key, ...result } = state;
  return { ...result, reload: run, isFor };
}
