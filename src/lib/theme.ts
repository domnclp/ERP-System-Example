// The colour theme (DES-8): System follows the device, Light and Dark override
// it. Saved to the admin's account (admin_preferences) and mirrored in a cookie,
// so the page is drawn in the right theme before anything loads.

export const THEMES = ["system", "light", "dark"] as const;
export type Theme = (typeof THEMES)[number];

export const THEME_COOKIE = "theme";

export function parseTheme(value: unknown): Theme {
  return THEMES.includes(value as Theme) ? (value as Theme) : "system";
}

// The browser's top bar on phones, in the page's background (--mist in globals.css).
export const THEME_COLOR = { light: "#f3f7fc", dark: "#1a1b1f" } as const;

// Runs in <head> before the page draws: sets <html data-theme> and the
// theme-color meta to the cookie's Light or Dark, or for System to the
// device's setting, and keeps following the device while the cookie says System.
export const THEME_SCRIPT = `try{var q=matchMedia("(prefers-color-scheme: dark)"),c=${JSON.stringify(THEME_COLOR)},s=function(){var m=document.cookie.match(/(?:^|; )${THEME_COOKIE}=(light|dark)(?:;|$)/),t=m?m[1]:q.matches?"dark":"light";document.documentElement.dataset.theme=t;document.querySelector('meta[name="theme-color"]').content=c[t]};s();q.addEventListener("change",s)}catch(e){}`;
