"use client";

import { useSyncExternalStore } from "react";
import { THEME_COOKIE, toTheme, type Theme } from "@/lib/theme";
import { Icon } from "./Icon";

const LIGHT = "(prefers-color-scheme: light)";
const ONE_YEAR = 60 * 60 * 24 * 365;

/** The theme on screen: the choice on <html data-theme>, else the device's setting. */
function current(): Theme {
  return toTheme(document.documentElement.dataset.theme) ?? (window.matchMedia(LIGHT).matches ? "light" : "dark");
}

function subscribe(onChange: () => void) {
  const device = window.matchMedia(LIGHT);
  const choice = new MutationObserver(onChange);
  device.addEventListener("change", onChange);
  choice.observe(document.documentElement, { attributeFilter: ["data-theme"] });
  return () => {
    device.removeEventListener("change", onChange);
    choice.disconnect();
  };
}

function choose(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  document.cookie = `${THEME_COOKIE}=${theme}; path=/; max-age=${ONE_YEAR}; samesite=lax`;
}

/** Moon in the dark theme, sun in the light one. Click to switch. */
export function ThemeToggle({ saved }: { saved: Theme | null }) {
  const theme = useSyncExternalStore(subscribe, current, () => saved ?? "dark");
  const other = theme === "dark" ? "light" : "dark";
  return (
    <button
      type="button"
      className="icon-button"
      aria-label={`Switch to ${other} mode`}
      title={`Switch to ${other} mode`}
      onClick={() => choose(other)}
    >
      <Icon name={theme === "dark" ? "moon" : "sun"} />
    </button>
  );
}
