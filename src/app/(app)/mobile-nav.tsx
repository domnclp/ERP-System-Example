"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { Close, Menu } from "@material-symbols-svg/react/w300";

export function MobileNav({
  brand,
  footer,
  children,
}: {
  brand: React.ReactNode;
  footer: React.ReactNode;
  children: React.ReactNode;
}) {
  // The sheet remembers which screen it was opened on, so it closes by itself
  // once a nav link has taken the admin to another screen.
  const pathname = usePathname();
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === pathname;
  const sheet = useRef<HTMLDialogElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  // A native modal <dialog>: focus stays inside and Escape closes it.
  useEffect(() => {
    const d = sheet.current;
    if (open && !d?.open) d?.showModal();
    if (!open && d?.open) d.close();
  }, [open]);

  return (
    <div className="lg:hidden">
      <header className="sticky top-0 z-20 flex h-13 items-center gap-3 border-b border-hairline bg-surface pr-2 pl-2">
        {brand}
        <button
          ref={button}
          type="button"
          onClick={() => setOpenOn(pathname)}
          aria-expanded={open}
          aria-controls="mobile-nav"
          className="ml-auto inline-flex h-11 items-center gap-2 rounded-md px-3 text-sm font-medium text-ink hover:bg-copy-2"
        >
          <Menu width={16} height={16} aria-hidden="true" />
          Menu
        </button>
      </header>

      <dialog
        ref={sheet}
        id="mobile-nav"
        aria-label="Menu"
        onClose={() => {
          setOpenOn(null);
          button.current?.focus();
        }}
        className="m-0 h-dvh max-h-none w-full max-w-none border-0 bg-rail navy-rail rail-texture px-3 pt-1 pb-4 text-ink open:flex open:flex-col open:gap-5"
      >
        <div className="flex h-11 items-center">
          {brand}
          <button
            type="button"
            onClick={() => setOpenOn(null)}
            aria-label="Close menu"
            className="ml-auto grid size-11 place-items-center rounded-md text-slate hover:bg-active hover:text-ink"
          >
            <Close width={18} height={18} aria-hidden="true" />
          </button>
        </div>
        {children}
        <div className="mt-auto">{footer}</div>
      </dialog>
    </div>
  );
}
