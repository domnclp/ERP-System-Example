"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Build, CalendarMonth, Domain, GridView, Group, Help, Inventory2, Keep, Lock, ManageAccounts, Redeem } from "@material-symbols-svg/react/w300";
import { SlidingHighlight } from "@/components/sliding-highlight";
import { RAIL_TEXT } from "./rail";

const ICONS = { dashboard: GridView, inventory: Inventory2, payroll: Redeem, attendance: CalendarMonth, employees: Group, maintenance: Build, itinerary: Keep, users: ManageAccounts, employer: Domain, roles: Lock, help: Help };

export function NavLink({
  href,
  icon,
  except,
  children,
}: {
  href: string;
  icon: keyof typeof ICONS;
  /** A deeper path that has its own nav item, so this one isn't active there. */
  except?: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const active = pathname.startsWith(href) && !(except && pathname.startsWith(except));
  const Icon = ICONS[icon];
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`relative flex h-10 items-center gap-2.5 overflow-hidden rounded-md px-2.5 text-[0.8125rem] lg:px-3 whitespace-nowrap transition-colors lg:w-10 lg:rail-open:w-full ${
        active
          ? "font-semibold text-ink"
          : "text-ink"
      }`}
    >
      <Icon width={16} height={16} strokeWidth={1.5} aria-hidden="true" className="shrink-0" />
      <span className={RAIL_TEXT}>{children}</span>
    </Link>
  );
}

// The current page's pill, last in the nav. It reads the path only to redraw
// after each navigation, since the nav itself is drawn on the server.
export function NavHighlight() {
  usePathname();
  return <SlidingHighlight className="rounded-[0.625rem]" />;
}
