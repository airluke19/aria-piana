"use client";
import { useEffect, useState } from "react";
import type { Pollutant, Province, Regime, WindowKey } from "@/lib/domain";

export interface Choice {
  province: Province;
  /** Vuoto: tutta la provincia. */
  place: string;
  pollutant: Pollutant;
  regime: Regime;
  window: WindowKey;
}

const DEFAULTS: Choice = { province: "PO", place: "it-po-prato", pollutant: "pm10", regime: "law", window: "30d" };
const KEY = "aria-scelta-2";

/** La scelta di luogo e inquinante segue l'utente tra le pagine. null finché non è stata letta. */
export function useChoice() {
  const [choice, setChoice] = useState<Choice | null>(null);
  useEffect(() => {
    let stored: Partial<Choice> = {};
    try {
      stored = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    } catch {}
    setChoice({ ...DEFAULTS, ...stored });
  }, []);
  const update = (patch: Partial<Choice>) =>
    setChoice((current) => {
      const next = { ...DEFAULTS, ...current, ...patch };
      try {
        localStorage.setItem(KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  return [choice, choice ?? DEFAULTS, update] as const;
}

export const selectionQuery = (c: Choice) => (c.place ? `place=${c.place}` : `province=${c.province}`);
