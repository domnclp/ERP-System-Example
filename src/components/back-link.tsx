"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import { ArrowLeft } from "iconoir-react";

// The pages visited in this tab, so a back link returns to where you came from
// (Super Admin, 2026-11-12): Remittances → an employee → back lands on the
// remittances again, not the employee list. Each page is named by its heading.
// `key` is the browser's history entry (Navigation API), where it has one. Keys,
// not positions: Chrome keeps 50 entries, so past that every page has position 49.
type Step = { url: string; name: string; key?: string };
const KEY = "nav-trail";
const pathOf = (url: string) => url.split("?")[0];
// One employee's payslip in another cutoff is the same page, so switching cutoffs keeps one step.
const placeOf = (url: string) => pathOf(url).replace(/^(\/payroll\/cutoffs)\/[^/]+(\/payslips\/)/, "$1/*$2");
// Form pages you leave by saving aren't a place to go back to.
const passing = (url: string) => /\/(new|upload|import)$/.test(pathOf(url));
// Set by a back link, so opening a page you saw before by a normal link still adds a step.
let goingBack = false;
const entryKey = () => (window as { navigation?: { currentEntry?: { key: string } | null } }).navigation?.currentEntry?.key;

function read(): Step[] {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) ?? "[]");
  } catch {
    return [];
  }
}
function write(trail: Step[]) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(trail.slice(-30)));
  } catch {}
  window.dispatchEvent(new Event(KEY));
}

/** Keeps the trail; rendered once in the app layout. */
export function NavTrail() {
  const pathname = usePathname();
  const search = useSearchParams().toString();

  useEffect(() => {
    const url = search ? `${pathname}?${search}` : pathname;
    const key = entryKey();
    const trail = read();
    if (goingBack) {
      const i = trail.findLastIndex((s) => s.url === url);
      if (i >= 0) trail.length = i + 1;
    } else if (key !== undefined) {
      // The browser's Back or Forward lands on an entry in the trail: drop the steps after it.
      const i = trail.findLastIndex((s) => s.key === key);
      if (i >= 0) trail.length = i + 1;
    }
    goingBack = false;
    const top = trail.at(-1);
    // Same page (its filters changed, or a back link returned to it): one step, on its latest entry.
    if (top && placeOf(top.url) === placeOf(pathname)) {
      top.url = url;
      top.key = key;
    } else trail.push({ url, name: "", key });
    write(trail);

    // Name the step by the page's heading once it has loaded (pages stream in).
    const name = () => {
      const heading = document.querySelector("main h1")?.textContent?.trim();
      if (!heading || location.pathname !== pathname) return false;
      const now = read();
      const step = now.at(-1);
      if (step && pathOf(step.url) === pathname && step.name !== heading) {
        step.name = heading;
        write(now);
      }
      return true;
    };
    if (name()) return;
    const watch = new MutationObserver(() => name() && watch.disconnect());
    watch.observe(document.querySelector("main") ?? document.body, { childList: true, subtree: true, characterData: true });
    return () => watch.disconnect();
  }, [pathname, search]);

  return null;
}

const subscribe = (changed: () => void) => {
  window.addEventListener(KEY, changed);
  return () => window.removeEventListener(KEY, changed);
};
// Read in the browser only (usePathname here would block prerendering).
const snapshot = () => {
  try {
    return `${location.pathname}\n${sessionStorage.getItem(KEY) ?? ""}`;
  } catch {
    return null;
  }
};

// Back to the page you came from in this tab; with none (a new tab, a typed
// address), to the parent page in `href`.
export function BackLink({ href, children }: { href: string; children: React.ReactNode }) {
  const saved = useSyncExternalStore(subscribe, snapshot, () => null);
  const pathname = saved?.split("\n")[0];
  const came = saved ? read().findLast((s) => placeOf(s.url) !== (pathname && placeOf(pathname)) && !passing(s.url)) : undefined;
  return (
    <Link
      href={came?.url ?? href}
      onClick={() => {
        goingBack = Boolean(came);
      }}
      className="mb-3 inline-flex items-center gap-1.5 rounded text-sm font-medium text-link hover:text-link-hover"
    >
      <ArrowLeft width={16} height={16} aria-hidden="true" />
      {came ? came.name || "Back" : children}
    </Link>
  );
}
