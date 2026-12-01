import { useCallback, useEffect, useState } from 'react';

// If the map tiles have not finished loading after this long, the map is treated as failed
// (typical causes: no internet, invalid or restricted API key).
export const MAP_LOAD_TIMEOUT_MS = 15000;

// Load lifecycle of a native map widget: 'loading' -> 'ready' (or 'error' after the timeout).
// A map that never reports "loaded" must fail visibly instead of staying blank forever.
//
//   enabled     only start the timer when a map is actually rendered
//   markLoaded  call from the map's onMapLoaded
//   retry       start over (new `attempt`, which the View uses as the map's `key`)
export default function useMapLoadState({ enabled = true, timeoutMs = MAP_LOAD_TIMEOUT_MS } = {}) {
  const [status, setStatus] = useState('loading'); // 'loading' | 'ready' | 'error'
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!enabled) return undefined;
    setStatus('loading');
    const timer = setTimeout(() => {
      setStatus((current) => (current === 'ready' ? current : 'error'));
    }, timeoutMs);
    return () => clearTimeout(timer);
  }, [enabled, attempt, timeoutMs]);

  const markLoaded = useCallback(() => setStatus('ready'), []);
  const retry = useCallback(() => setAttempt((value) => value + 1), []);

  return { status, attempt, markLoaded, retry };
}
