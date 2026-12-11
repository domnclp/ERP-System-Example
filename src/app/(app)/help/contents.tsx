"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { helpHref, type HelpChapter } from "@/lib/help";
import { HelpSearch } from "./search";

// Help's left column: every chapter the admin can see, each opening to its pages, every level indented
// under the one above. The whole list folds behind a button below lg.
export function HelpContents({ chapters }: { chapters: HelpChapter[] }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [shownChapters, setShownChapters] = useState<Record<string, boolean>>({});

  return (
    <nav aria-label="Help contents" className="space-y-3 lg:sticky lg:top-8 lg:self-start lg:space-y-5">
      <HelpSearch chapters={chapters} />
      <button
        type="button"
        aria-expanded={open}
        aria-controls="help-contents"
        onClick={() => setOpen(!open)}
        className="min-h-10 text-sm font-medium text-link underline lg:hidden"
      >
        {open ? "Hide contents" : "Show contents"}
      </button>
      <div id="help-contents" className={`${open ? "" : "hidden"} lg:block`}>
        <Link
          href="/help"
          aria-current={pathname === "/help" ? "page" : undefined}
          className="block py-1 text-sm font-semibold text-ink hover:text-link aria-[current=page]:text-link"
        >
          Help
        </Link>
        <ul className="mt-2 space-y-1 pl-3 text-sm">
          {chapters.map((c) => {
            // A chapter's pages show only once it's opened; the chapter you're in starts open.
            const shown = shownChapters[c.slug] ?? pathname.startsWith(`/help/${c.slug}/`);
            return (
              <li key={c.slug}>
                <button
                  type="button"
                  aria-expanded={shown}
                  aria-controls={`help-${c.slug}-pages`}
                  onClick={() => setShownChapters({ ...shownChapters, [c.slug]: !shown })}
                  className="py-1.5 text-left font-medium text-link underline"
                >
                  {c.title}
                </button>
                <ul id={`help-${c.slug}-pages`} hidden={!shown} className="mb-2 ml-5 border-l border-hairline">
                  {c.pages.map((p) => {
                    const href = helpHref(c, p);
                    return (
                      <li key={p.slug}>
                        <Link
                          href={href}
                          onClick={() => setOpen(false)}
                          aria-current={pathname === href ? "page" : undefined}
                          className="-ml-px block border-l border-transparent py-1.5 pl-3 text-slate hover:border-line-strong hover:text-ink aria-[current=page]:border-navy-900 aria-[current=page]:font-medium aria-[current=page]:text-ink"
                        >
                          {p.title}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </li>
            );
          })}
        </ul>
      </div>
    </nav>
  );
}
