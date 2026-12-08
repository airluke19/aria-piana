"use client";
import { useSyncExternalStore } from "react";

export type Theme = "light" | "dark";
const KEY = "aria-tema";

function subscribe(change: () => void) {
  const observer = new MutationObserver(change);
  observer.observe(document.documentElement, { attributeFilter: ["data-theme"] });
  return () => observer.disconnect();
}

export const useTheme = (): Theme =>
  useSyncExternalStore(
    subscribe,
    () => (document.documentElement.dataset.theme === "dark" ? "dark" : "light"),
    () => "light",
  );

export function setTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem(KEY, theme);
  } catch {}
}

/** ECharts disegna su canvas: i colori vanno passati, non ereditati. */
export const PALETTE = {
  light: {
    official: "#1f5673", civic: "#c08a2e", over: "#b3261e", muted: "#66666b",
    axis: "rgba(0,0,0,0.12)", grid: "rgba(0,0,0,0.06)",
    series: ["#1f5673", "#a8561b", "#7a3e9d", "#0f7b6c", "#9d2f5b", "#5b6b12", "#3b4cb8", "#8a5a0b"],
  },
  dark: {
    official: "#6fb3d6", civic: "#d9a54c", over: "#ff6f66", muted: "#a1a1a8",
    axis: "rgba(255,255,255,0.18)", grid: "rgba(255,255,255,0.08)",
    series: ["#6fb3d6", "#ec9a5f", "#c08ae6", "#41c7b1", "#f08ab4", "#b4c75a", "#93a2ff", "#d9a54c"],
  },
};

export const usePalette = () => PALETTE[useTheme()];
