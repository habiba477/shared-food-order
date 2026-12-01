import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';

// Calls `onActive` each time the app returns to the foreground (for example back from the
// Settings app), while `enabled` is true. Kept out of the ViewModels so they have no
// React Native imports.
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
