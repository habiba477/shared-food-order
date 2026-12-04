import { useCallback, useEffect, useRef, useState } from 'react';
import { getCurrentCoordinates } from '../services/locationService';
import { createError, ERROR_CODES } from '../utils/errors';

export default function useUserLocation() {
  const [state, setState] = useState({ location: null, locating: false, error: null });
  const mounted = useRef(true);
  const inFlight = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const locateWithCoordinates = useCallback(async () => {
    if (inFlight.current) return null;
    inFlight.current = true;
    setState((previous) => ({ ...previous, locating: true, error: null }));

    let result;
    try {
      result = await getCurrentCoordinates();
    } catch {
      result = { data: null, error: createError(ERROR_CODES.LOCATION_UNAVAILABLE) };
    }
    inFlight.current = false;

    if (!mounted.current) return null;
    if (result.error) {
      setState((previous) => ({ ...previous, locating: false, error: result.error }));
      return null;
    }
    setState({ location: result.data, locating: false, error: null });
    return result.data;
  }, []);

  const locate = useCallback(async () => Boolean(await locateWithCoordinates()), [locateWithCoordinates]);
  const clearError = useCallback(() => {
    setState((previous) => ({ ...previous, error: null }));
  }, []);

  return { ...state, locate, locateWithCoordinates, clearError };
}
