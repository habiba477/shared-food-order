import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';

export default function useOnAppActive(enabled, onActive) {
  const callbackRef = useRef(onActive);
  callbackRef.current = onActive;

  useEffect(() => {
    if (!enabled) return undefined;
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') callbackRef.current();
    });
    return () => subscription.remove();
  }, [enabled]);
}
