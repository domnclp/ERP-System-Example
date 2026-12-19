import { cookies } from "next/headers";
import { getCurrentAdmin } from "@/lib/auth";
import { visibleChapters } from "@/lib/help";
import { AccountLink } from "./account-link";
import { loadMyTheme } from "./data";
import { MobileNav } from "./mobile-nav";
import { NavHighlight, NavLink } from "./nav-link";
import { RAIL_COOKIE, RAIL_TEXT, parseRailMode } from "./rail";
import { SidebarControl } from "./sidebar-control";
import { SignOutButton } from "./sign-out-button";
import { ThemeSwitch } from "./theme-switch";

// Left sidebar on the page ground (Workspace style), an icon rail on lg. Below lg it folds into a top
// bar whose Menu button opens the same nav as a full-screen sheet.
export async function Sidebar() {
  const [admin, theme, jar] = await Promise.all([getCurrentAdmin(), loadMyTheme(), cookies()]);
  const mode = parseRailMode(jar.get(RAIL_COOKIE)?.value);

  const brand = (
    <p className={`px-2.5 font-display text-[1.0625rem] leading-tight font-extrabold whitespace-nowrap text-ink ${RAIL_TEXT}`}>
      Example
      <br />
      ERP
    </p>
  );

  // A line, as wide as the rail's icons until it opens, starts each group of links.
  const line = <hr className="my-3 border-hairline lg:w-10 lg:rail-open:w-full" />;
  const canPeople = (["payroll", "attendance", "employees"] as const).some((m) => admin.can(m, "view"));
  const canAssets = admin.can("inventory", "view") || admin.can("maintenance", "view");

  const nav = (
    <nav aria-label="Main" className="relative isolate flex flex-col gap-0.5">
      <NavLink href="/dashboard" icon="dashboard">Dashboard</NavLink>
      {admin.can("itinerary", "view") ? <NavLink href="/itinerary" icon="itinerary">Itinerary</NavLink> : null}
      {canPeople ? line : null}
      {admin.can("payroll", "view") ? <NavLink href="/payroll" icon="payroll">Payroll</NavLink> : null}
      {admin.can("attendance", "view") ? <NavLink href="/attendance" icon="attendance">Attendance</NavLink> : null}
      {admin.can("employees", "view") ? <NavLink href="/employees" icon="employees">Employees</NavLink> : null}
      {canAssets ? line : null}
      {admin.can("inventory", "view") ? <NavLink href="/inventory" icon="inventory">Inventory</NavLink> : null}
      {admin.can("maintenance", "view") ? (
        <NavLink href="/maintenance" icon="maintenance">Maintenance</NavLink>
      ) : null}
      {/* Employer opens with Users View or Payroll View (ACC-5). */}
      {admin.can("users", "view") || admin.can("payroll", "view") ? (
        <>
          {line}
          {admin.can("users", "view") ? <NavLink href="/users" icon="users" except="/users/roles">Admins</NavLink> : null}
          <NavLink href="/employer" icon="employer">Employer</NavLink>
          {admin.can("users", "view") ? <NavLink href="/users/roles" icon="roles">Roles</NavLink> : null}
        </>
      ) : null}
      {/* SYS-11: Help sits under its own line, once the admin can see one of its chapters. */}
      {visibleChapters(admin.can).length ? (
        <>
          {line}
          <NavLink href="/help" icon="help">Help</NavLink>
        </>
      ) : null}
      <NavHighlight />
    </nav>
  );

  const words = admin.displayName.trim().split(/\s+/);
  const initials = `${words[0][0] ?? ""}${words.length > 1 ? words.at(-1)![0] : ""}`.toUpperCase();

  // On a closed rail the theme bar and the admin card narrow to 40px, so their
  // controls centre on the rail's icons, 32px in.
  const me = (
    <div className="rail-me flex flex-col gap-2">
      <div className="rounded-xl border border-hairline bg-surface p-[3px] lg:w-10 lg:rail-open:w-full">
        <ThemeSwitch saved={theme} />
      </div>
      <div className="flex flex-col gap-1 overflow-hidden rounded-xl bg-surface p-1 ring-1 ring-hairline ring-inset lg:w-10 lg:rail-open:w-full">
        <div className="flex items-center gap-2.5">
          <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-full bg-(--rail-avatar) text-[0.6875rem] font-semibold text-(--rail-avatar-ink)">
            {initials}
          </span>
          <p className={`flex min-w-0 flex-col leading-4 ${RAIL_TEXT}`}>
            <span className="truncate text-xs font-medium text-ink">{admin.displayName}</span>
            <span className="truncate text-[0.6875rem] text-slate">{admin.roleName}</span>
          </p>
        </div>
        <hr className="mx-1 border-hairline" />
        <AccountLink />
        <SignOutButton />
      </div>
    </div>
  );

  return (
    <>
      {/* A 64px icon rail that opens to 192px over the page while pointed at or
          focused (keyboard users open it by tabbing in). The icons centre on the
          rail's middle, 32px in. The inside keeps its full width and is clipped,
          so nothing reflows as it opens. */}
      <aside className="group/side sticky top-0 z-30 hidden h-dvh w-16 shrink-0 data-[mode=expanded]:w-48 lg:block" data-mode={mode}>
        <div className="rail-texture rail-glass absolute inset-y-0 left-0 w-16 overflow-hidden border-r border-hairline navy-rail transition-[width,box-shadow] duration-200 ease-out rail-open:w-48 rail-open:shadow-float motion-reduce:transition-none">
          <div className="flex h-full w-48 flex-col gap-5 px-3 pt-5 pb-3">
            {/* The Sidebar control sits beside the brand; on a closed rail, over its faded text. */}
            <div className="relative">
              {brand}
              <div className="absolute top-0.5 left-1 lg:rail-open:right-0 lg:rail-open:left-auto">
                <SidebarControl saved={mode} />
              </div>
            </div>
            {nav}
            <div className="mt-auto">{me}</div>
          </div>
        </div>
      </aside>
      <MobileNav brand={brand} footer={me}>
        {nav}
      </MobileNav>
    </>
  );
}
