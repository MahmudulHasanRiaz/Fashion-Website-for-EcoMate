"use client";
import { useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";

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
 * Dark-mode toggle. The store setting (system/light/dark) is the default
 * resolved pre-paint in app/layout.tsx; a visitor choice here overrides
 * it and persists in localStorage ("theme-preference").
 *  - "icon": discreet header button (sun/moon, subtle radius).
 *  - "segmented": labelled Light | Dark switch for the mobile drawer,
 *    so shoppers who do not recognise the icon still understand it.
 */
export function ThemeToggle({ className = "", variant = "icon" }: {
  className?: string; variant?: "icon" | "segmented";
}) {
  const theme = useSyncExternalStore(subscribe, getTheme, getServerTheme);
  function choose(next: "light" | "dark") {
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem("theme-preference", next); } catch { /* private mode */ }
  }
  if (variant === "segmented") {
    const optionCls = (active: boolean) =>
      `flex h-10 min-h-10 flex-1 items-center justify-center gap-1 rounded-[5px] px-2 text-[13px] transition-colors duration-(--motion-fast) focus-visible:outline-2 focus-visible:outline-ring ${
        active ? "bg-brand font-bold text-brand-foreground shadow-sm" : "font-medium text-foreground/70 hover:text-foreground"}`;
    return (
      <div role="group" aria-label="Colour theme"
        className={`flex gap-0.5 rounded-md border border-border-strong bg-surface p-0.5 ${className}`}>
        <button type="button" aria-pressed={theme === "light"} onClick={() => choose("light")}
          className={optionCls(theme === "light")}>
          <Sun size={14} aria-hidden /> Light
        </button>
        <button type="button" aria-pressed={theme === "dark"} onClick={() => choose("dark")}
          className={optionCls(theme === "dark")}>
          <Moon size={14} aria-hidden /> Dark
        </button>
      </div>
    );
  }
  return (
    <button type="button" onClick={() => choose(theme === "dark" ? "light" : "dark")}
      aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
      aria-pressed={theme === "dark"} title={theme === "dark" ? "Light mode" : "Dark mode"}
      className={`grid min-h-10 min-w-10 place-items-center rounded-md text-foreground md:min-h-11 md:min-w-11 transition-colors duration-(--motion-fast) hover:bg-surface active:bg-surface-hover focus-visible:outline-2 focus-visible:outline-ring ${className}`}>
      {theme === "dark" ? <Sun size={18} aria-hidden /> : <Moon size={18} aria-hidden />}
    </button>
  );
}
