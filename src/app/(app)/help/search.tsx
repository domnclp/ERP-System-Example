"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { Dialog } from "@/components/dialog";
import { input } from "@/components/ui";
import { helpHref, searchHelp, type HelpChapter } from "@/lib/help";

// Help search (SYS-11): the box at the top of the contents, or Ctrl+K / ⌘K on any Help page.
// Searches the Help list in the browser, only the chapters the admin can see.
export function HelpSearch({ chapters }: { chapters: HelpChapter[] }) {
  const router = useRouter();
  const ref = useRef<HTMLDialogElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const id = useId();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);

  const results = searchHelp(query, chapters);
  const options = results.flatMap(({ chapter, page, hits }) =>
    hits.map((h) => ({ href: helpHref(chapter, page, h.section?.id), page: page.title, label: h.section?.heading ?? page.title })),
  );

  const open = () => {
    setQuery("");
    setActive(0);
    ref.current?.showModal();
    field.current?.focus();
  };
  const go = (href: string) => {
    ref.current?.close();
    router.push(href);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        open();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!options.length) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => (a + (e.key === "ArrowDown" ? 1 : options.length - 1)) % options.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      go(options[active].href);
    }
  };

  // Where each page's hits start in the flat list the arrow keys move through.
  const starts = results.map((_, k) => results.slice(0, k).reduce((sum, r) => sum + r.hits.length, 0));
  return (
    <>
      <button
        type="button"
        onClick={open}
        className="flex min-h-9 items-center gap-2 text-sm text-link"
      >
        <span className="underline">Search Help</span>
        <kbd className="hidden font-sans text-xs text-slate lg:inline">Ctrl K</kbd>
      </button>

      <Dialog ref={ref} title="Search Help" closeText="Close">
        <input
          type="search"
          ref={field}
          role="combobox"
          aria-expanded={options.length > 0}
          aria-controls={`${id}-list`}
          aria-activedescendant={options.length ? `${id}-${active}` : undefined}
          aria-label="Search Help"
          placeholder="Try PhilHealth, bale or holiday"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
          }}
          onKeyDown={onKeyDown}
          className={`${input} mt-4 w-full`}
        />
        <p aria-live="polite" className="sr-only">
          {query.trim() ? `${options.length} ${options.length === 1 ? "result" : "results"}` : ""}
        </p>
        {query.trim() && !options.length ? (
          <p className="mt-4 text-sm">No page matches &lsquo;{query.trim()}&rsquo;. Try a shorter word.</p>
        ) : null}
        <ul id={`${id}-list`} role="listbox" aria-label="Results" className="mt-3 max-h-[60vh] space-y-3 overflow-y-auto">
          {results.map(({ chapter, page, hits }, k) => (
            <li key={`${chapter.slug}/${page.slug}`} role="presentation">
              <p className="px-2 text-xs font-medium text-slate">{chapter.title} › {page.title}</p>
              <ul role="presentation" className="mt-1">
                {hits.map((h, j) => {
                  const i = starts[k] + j;
                  return (
                    <li
                      key={h.section?.id ?? "page"}
                      id={`${id}-${i}`}
                      role="option"
                      aria-selected={i === active}
                      onMouseEnter={() => setActive(i)}
                      onClick={() => go(options[i].href)}
                      className="cursor-pointer rounded-md px-2 py-2 text-sm text-ink aria-selected:bg-copy-2"
                    >
                      {h.section?.heading ?? page.title}
                    </li>
                  );
                })}
              </ul>
            </li>
          ))}
        </ul>
      </Dialog>
    </>
  );
}
