import { useCallback, useEffect, useRef, useState } from "react";
import { describeError } from "./errors";

interface AsyncState<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
  reload: () => void;
  setData: (value: T | null) => void;
}

export function useAsyncData<T>(
  loader: () => Promise<T>,
  dependencies: unknown[],
): AsyncState<T> {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const loaderRef = useRef(loader);
  loaderRef.current = loader;

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    loaderRef
      .current()
      .then((result) => {
        if (!cancelled) {
          setData(result);
          setLoading(false);
        }
      })
      .catch((loadError) => {
        if (!cancelled) {
          setError(describeError(loadError));
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
    // The caller supplies the meaningful dependencies. The loader is read from
    // a ref so an inline arrow function does not trigger a reload every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...dependencies, version]);

  const reload = useCallback(() => setVersion((value) => value + 1), []);

  return { data, loading, error, reload, setData };
}
