import { useCallback, useEffect, useState } from 'react';

export const MAP_LOAD_TIMEOUT_MS = 15000;
export default function useMapLoadState({ enabled = true, timeoutMs = MAP_LOAD_TIMEOUT_MS } = {}) {
  const [status, setStatus] = useState('loading');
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
  const markError = useCallback(() => setStatus('error'), []);
  const retry = useCallback(() => setAttempt((value) => value + 1), []);

  return { status, attempt, markLoaded, markError, retry };
}
