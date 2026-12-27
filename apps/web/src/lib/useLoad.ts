/**
 * Minimal data loading hook.
 *
 * Intent: every screen needs "loading, error, data, reload". A tiny hook keeps screens readable
 * without pulling in a data library. Stale responses from an earlier key are ignored.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError } from "./api";

export interface Load<T> {
  data: T | null;
  error: ApiError | null;
  loading: boolean;
  reload: () => void;
  setData: (data: T) => void;
}

export function useLoad<T>(fn: () => Promise<T>, deps: unknown[]): Load<T> {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);
  const latest = useRef(0);

  useEffect(() => {
    const id = ++latest.current;
    setLoading(true);
    setError(null);
    fn()
      .then((value) => {
        if (id === latest.current) setData(value);
      })
      .catch((err: unknown) => {
        if (id === latest.current)
          setError(
            err instanceof ApiError ? err : new ApiError(0, "error", "Something went wrong."),
          );
      })
      .finally(() => {
        if (id === latest.current) setLoading(false);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- caller controls deps
  }, [...deps, tick]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { data, error, loading, reload, setData };
}
