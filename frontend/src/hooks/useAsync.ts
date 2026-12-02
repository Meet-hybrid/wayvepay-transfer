import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError } from '../api/client';

interface Settled<T> {
  key: string;
  data?: T;
  error?: ApiError;
}

export function useAsync<T>(load: () => Promise<T>, key: string) {
  const [attempt, setAttempt] = useState(0);
  const [settled, setSettled] = useState<Settled<T>>();
  const loadRef = useRef(load);
  const requestKey = `${key}#${attempt}`;

  useEffect(() => {
    loadRef.current = load;
  });

  useEffect(() => {
    let cancelled = false;
    loadRef
      .current()
      .then((data) => {
        if (!cancelled) setSettled({ key: requestKey, data });
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        const apiError =
          error instanceof ApiError
            ? error
            : new ApiError('UNKNOWN_ERROR', 'Something went wrong', 0);
        setSettled((previous) => ({
          key: requestKey,
          data: previous?.data,
          error: apiError,
        }));
      });
    return () => {
      cancelled = true;
    };
  }, [requestKey]);

  const reload = useCallback(() => setAttempt((n) => n + 1), []);
  const isCurrent = settled?.key === requestKey;

  return {
    data: settled?.data,
    error: isCurrent ? settled.error : undefined,
    loading: !isCurrent,
    reload,
  };
}
