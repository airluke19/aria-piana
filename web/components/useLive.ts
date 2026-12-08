"use client";
import { useEffect, useState } from "react";
import { fmtTime } from "@/lib/domain";

const EVERY = 60_000;

/** Legge un'API relativa e la rilegge ogni 60 s solo a scheda visibile. */
export function useLive<T>(url: string | null) {
  const [state, setState] = useState<{ data: T | null; updatedAt: string | null; error: string | null }>({
    data: null, updatedAt: null, error: null,
  });

  useEffect(() => {
    if (!url) return;
    const abort = new AbortController();
    let last = 0;
    async function load() {
      last = Date.now();
      try {
        const response = await fetch(url!, { cache: "no-store", signal: abort.signal });
        if (!response.ok) throw new Error(`risposta ${response.status}`);
        const data = (await response.json()) as T;
        setState({ data, updatedAt: fmtTime(new Date().toISOString()), error: null });
      } catch {
        if (!abort.signal.aborted) {
          setState((s) => ({ ...s, error: `Ultimo tentativo ${fmtTime(new Date().toISOString())} non riuscito` }));
        }
      }
    }
    void load();
    const tick = () => {
      if (document.visibilityState === "visible" && Date.now() - last >= EVERY - 1000) void load();
    };
    const timer = setInterval(tick, EVERY);
    document.addEventListener("visibilitychange", tick);
    return () => {
      abort.abort();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [url]);

  return state;
}
