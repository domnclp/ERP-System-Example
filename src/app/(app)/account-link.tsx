"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { AccountCircle } from "@material-symbols-svg/react/w300";
import { RAIL_TEXT } from "./rail";

// Your account, in the admin card above Sign out, in the same quiet row style.
export function AccountLink() {
  const active = usePathname().startsWith("/account");
  return (
    <Link
      href="/account"
      title="Your account"
      aria-current={active ? "page" : undefined}
      className={`flex h-8 w-full items-center gap-2 rounded-md pl-[9px] text-xs whitespace-nowrap transition-colors hover:bg-active hover:text-ink ${
        active ? "bg-active font-medium text-ink" : "text-slate"
      }`}
    >
      <AccountCircle width={14} height={14} aria-hidden="true" className="shrink-0" />
      <span className={RAIL_TEXT}>Your account</span>
    </Link>
  );
}
