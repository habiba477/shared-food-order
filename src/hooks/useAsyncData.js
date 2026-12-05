import { useCallback, useEffect, useRef, useState } from 'react';
import { createError, ERROR_CODES } from '../utils/errors';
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
    const requestKey = depsRef.current;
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
