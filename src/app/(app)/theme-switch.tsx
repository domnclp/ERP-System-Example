"use client";

import { useEffect, useState, useTransition } from "react";
import { DarkMode, LightMode } from "@material-symbols-svg/react/w300";
import { THEME_COLOR, THEME_COOKIE, type Theme } from "@/lib/theme";
import { SlidingHighlight } from "@/components/sliding-highlight";
import { saveTheme } from "./preferences-actions";

const OPTIONS = [
  { value: "light", label: "Light", Icon: LightMode },
  { value: "dark", label: "Dark", Icon: DarkMode },
] as const;

// Shows the theme at once: the cookie that the <head> script reads (it also
// follows the device while it says System), and the <html> attribute.
function apply(theme: Theme) {
  document.cookie = `${THEME_COOKIE}=${theme}; path=/; max-age=31536000; samesite=lax`;
  const device = matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
  const shown = theme === "system" ? device : theme;
  document.documentElement.dataset.theme = shown;
  document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')!.content =
    THEME_COLOR[shown];
}

// Light / Dark at the foot of the nav (DES-8). `saved` is the theme
// on the admin's account; on another computer it replaces whatever the cookie
// held.
export function ThemeSwitch({ saved }: { saved: Theme }) {
  const [theme, setTheme] = useState(saved);
  const [, startSaving] = useTransition();

  useEffect(() => {
    apply(saved);
  }, [saved]);

  function choose(next: Theme) {
    setTheme(next);
    apply(next);
    startSaving(async () => {
      await saveTheme(next);
    });
  }

  // What the page shows now, so the closed rail's button never says the opposite.
  const dark = theme === "dark";

  return (
    <>
      {/* On a closed rail: one button that switches to the other theme. */}
      <button
        type="button"
        onClick={() =>
          choose(
            document.documentElement.dataset.theme === "dark"
              ? "light"
              : "dark",
          )
        }
        aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
        title={dark ? "Switch to light mode" : "Switch to dark mode"}
        className="hidden size-8 place-items-center rounded-lg text-ink transition-colors hover:bg-active lg:grid lg:rail-open:hidden"
      >
        {dark ? (
          <DarkMode width={16} height={16} aria-hidden="true" />
        ) : (
          <LightMode width={16} height={16} aria-hidden="true" />
        )}
      </button>
      <div
        role="radiogroup"
        aria-label="Theme"
        // One Tab stop; the arrow keys move between the options (ARIA radio group).
        onKeyDown={(e) => {
          const step = {
            ArrowRight: 1,
            ArrowDown: 1,
            ArrowLeft: -1,
            ArrowUp: -1,
          }[e.key];
          if (!step) return;
          e.preventDefault();
          const i =
            (Math.max(
              0,
              OPTIONS.findIndex((o) => o.value === theme),
            ) +
              step +
              OPTIONS.length) %
            OPTIONS.length;
          choose(OPTIONS[i].value);
          (e.currentTarget.children[i] as HTMLElement).focus();
        }}
        className="relative isolate grid grid-cols-2 gap-0.5 lg:hidden lg:rail-open:grid"
      >
        {OPTIONS.map(({ value, label, Icon }) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={theme === value}
            tabIndex={
              theme === value || (theme === "system" && value === "light")
                ? 0
                : -1
            }
            onClick={() => choose(value)}
            className={`inline-flex h-8 items-center justify-center gap-1.5 rounded text-[0.6875rem] font-medium transition-colors ${
              theme === value ? "text-ink" : "text-slate hover:text-ink"
            }`}
          >
            <Icon width={14} height={14} aria-hidden="true" />
            {label}
          </button>
        ))}
        <SlidingHighlight className="rounded bg-surface shadow-sm" />
      </div>
    </>
  );
}
