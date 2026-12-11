"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Building, CalendarCheck, Community, HelpCircle, Lock, LotOfCash, MapPin, Package, ViewGrid, Wrench } from "iconoir-react";
import { UserCog } from "@/components/user-cog-icon";
import { RAIL_TEXT } from "./rail";

const ICONS = { dashboard: ViewGrid, inventory: Package, payroll: LotOfCash, attendance: CalendarCheck, employees: Community, maintenance: Wrench, itinerary: MapPin, users: UserCog, employer: Building, roles: Lock, help: HelpCircle };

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
          ? "bg-surface font-semibold text-ink"
          : "text-ink hover:bg-active"
      }`}
    >
      <Icon width={16} height={16} strokeWidth={1.5} aria-hidden="true" className="shrink-0" />
      <span className={RAIL_TEXT}>{children}</span>
    </Link>
  );
}
