"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import { ArrowBack } from "@material-symbols-svg/react/w300";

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
// Set by a back link or the browser's Back and Forward, so opening a page you saw before by a
// normal link still adds a step.
let returning = false;
// The heading the last step was named by: right after a link the old page can still show it,
// and naming the new step by it made a back link say one page and open another.
let lastHeading: Element | null = null;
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
    const traverse = () => (returning = true);
    window.addEventListener("popstate", traverse);
    return () => window.removeEventListener("popstate", traverse);
  }, []);

  useEffect(() => {
    const url = search ? `${pathname}?${search}` : pathname;
    const key = entryKey();
    const trail = read();
    if (returning) {
      // Back to a page in the trail: drop the steps after it. The browser's entry finds it exactly;
      // else its last step, so going back never adds a step and loops between two pages.
      let i = key === undefined ? -1 : trail.findLastIndex((s) => s.key === key);
      if (i < 0) i = trail.findLastIndex((s) => placeOf(s.url) === placeOf(pathname));
      if (i >= 0) trail.length = i + 1;
    }
    returning = false;
    const top = trail.at(-1);
    // Same page (its filters changed, or a back link returned to it): one step, on its latest entry.
    if (top && placeOf(top.url) === placeOf(pathname)) {
      top.url = url;
      top.key = key;
    } else trail.push({ url, name: "", key });
    write(trail);

    // Name the step by the page's heading once it has loaded (pages stream in).
    const name = () => {
      const h1 = document.querySelector("main h1");
      const heading = h1?.textContent?.trim();
      if (!heading || h1 === lastHeading || location.pathname !== pathname) return false;
      lastHeading = h1;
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
        returning = Boolean(came);
      }}
      className="mb-3 inline-flex items-center gap-1.5 rounded text-sm font-medium text-link hover:text-link-hover"
    >
      <ArrowBack width={16} height={16} aria-hidden="true" />
      {came ? came.name || "Back" : children}
    </Link>
  );
}
