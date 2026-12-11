// On lg the sidebar is an icon rail that opens while pointed at or focused;
// text fades in with it. Below lg (the mobile sheet) it always shows.
// A plain module, not the "use client" nav-link: a server file importing a
// string from a client file gets a client reference, not the string.
export const RAIL_TEXT =
  "transition-opacity duration-200 motion-reduce:transition-none lg:opacity-0 lg:rail-open:opacity-100";

// Sidebar control: Expanded stays open, Collapsed stays an icon rail, Expand on hover
// (the default) opens while pointed at or focused. Kept in a cookie so the server draws it right.
export const RAIL_MODES = [
  { value: "expanded", label: "Expanded" },
  { value: "collapsed", label: "Collapsed" },
  { value: "hover", label: "Expand on hover" },
] as const;
export type RailMode = (typeof RAIL_MODES)[number]["value"];
export const RAIL_COOKIE = "sidebar-mode";
export function parseRailMode(value: string | undefined): RailMode {
  return RAIL_MODES.find((m) => m.value === value)?.value ?? "hover";
}
