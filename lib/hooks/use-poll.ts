"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/** Fired after any server action so live views refetch at once. */
export const REFRESH_EVENT = "bcl:refresh";

export function triggerRefresh() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(REFRESH_EVENT));
}

/**
 * Keeps JSON from `url` fresh by polling. Pauses while the tab is hidden,
 * refetches when it becomes visible again and whenever an action completes.
 * (Vercel functions can't hold sockets open, so polling is the live channel.)
 */
export function usePoll<T>(url: string | null, initial: T, intervalMs: number) {
  const [data, setData] = useState<T>(initial);
  const [error, setError] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const inFlight = useRef(false);

  const fetchNow = useCallback(async () => {
    if (!url || inFlight.current) return;
    inFlight.current = true;
    try {
      const res = await fetch(url, { cache: "no-store" });
      if (!res.ok) throw new Error(`Server responded ${res.status}`);
      setData((await res.json()) as T);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Connection problem");
    } finally {
      inFlight.current = false;
    }
  }, [url]);

  useEffect(() => {
    if (!url) return;
    let stopped = false;
    const loop = async () => {
      if (stopped) return;
      if (!document.hidden) await fetchNow();
      timer.current = window.setTimeout(loop, intervalMs);
    };
    timer.current = window.setTimeout(loop, intervalMs);

    const onVisible = () => {
      if (!document.hidden) void fetchNow();
    };
    const onRefresh = () => void fetchNow();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener(REFRESH_EVENT, onRefresh);
    return () => {
      stopped = true;
      window.clearTimeout(timer.current);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener(REFRESH_EVENT, onRefresh);
    };
  }, [url, intervalMs, fetchNow]);

  return { data, error, refresh: fetchNow };
}
