import { useEffect, useState } from 'react';

// Returns `value` after it has stopped changing for `delayMs`.
// Empty values (e.g. a cleared search box) are applied immediately, so
// clearing feels instant and never leaves a stale query behind.
export default function useDebouncedValue(value, delayMs = 300) {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const isEmpty = typeof value === 'string' && value.trim() === '';
    if (isEmpty || delayMs <= 0) {
      setDebounced(value);
      return undefined;
    }
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);

  return debounced;
}
