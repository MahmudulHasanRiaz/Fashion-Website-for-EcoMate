"use client";
import { useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";
import { iconButtonCls } from "./classes";

function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  const media = window.matchMedia("(prefers-color-scheme: dark)");
  const onMedia = () => {
    try {
      if (!localStorage.getItem("theme-preference") && document.documentElement.dataset.themeMode === "system") {
        document.documentElement.dataset.theme = media.matches ? "dark" : "light";
      }
    } catch { /* private mode */ }
  };
  media.addEventListener("change", onMedia);
  return () => { observer.disconnect(); media.removeEventListener("change", onMedia); };
}
const getTheme = () => (document.documentElement.dataset.theme === "dark" ? "dark" : "light");
const getServerTheme = () => "light" as const;

/**
 * Discreet dark-mode toggle. The store setting (system/light/dark) is the
 * default resolved pre-paint in app/layout.tsx; a visitor choice here
 * overrides it and persists in localStorage ("theme-preference").
 */
export function ThemeToggle({ className = "" }: { className?: string }) {
  const theme = useSyncExternalStore(subscribe, getTheme, getServerTheme);
  function toggle() {
    const next = theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem("theme-preference", next); } catch { /* private mode */ }
  }
  return (
    <button type="button" onClick={toggle}
      aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
      aria-pressed={theme === "dark"} className={`${iconButtonCls} ${className}`}>
      {theme === "dark" ? <Sun size={19} /> : <Moon size={19} />}
    </button>
  );
}
