import { useCallback, useEffect, useState } from 'react';
import { api, qs } from '../lib/api.js';

/**
 * GET helper with loading / error state. Previous data is kept while a new request is in
 * flight (no flashing tables when filters change). `refetch()` re-runs the request.
 */
export function useFetch(path, params, { enabled = true } = {}) {
  const [state, setState] = useState({ data: null, error: null, loading: Boolean(enabled && path) });
  const [tick, setTick] = useState(0);
  const key = path ? `${path}${qs(params)}` : null;

  useEffect(() => {
    if (!enabled || !path) return undefined;
    let cancelled = false;
    setState((s) => ({ ...s, loading: true, error: null }));
    api
      .get(path, params)
      .then((data) => !cancelled && setState({ data, error: null, loading: false }))
      .catch((error) => !cancelled && setState((s) => ({ data: s.data, error, loading: false })));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, tick, enabled]);

  const refetch = useCallback(() => setTick((t) => t + 1), []);
  const setData = useCallback((updater) => setState((s) => ({ ...s, data: typeof updater === 'function' ? updater(s.data) : updater })), []);
  return { ...state, refetch, setData };
}
