import type { SVGProps } from "react";

// Iconoir has no user-with-a-gear icon (checked in iconoir-react 7.12), so this
// one is drawn to match it: 24px grid, 1.5 stroke, round caps, currentColor.
export function UserCog(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      width="1.5em"
      height="1.5em"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <path d="M9 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z" />
      <path d="M2 20v-1a7 7 0 0 1 10-6.32" />
      <circle cx="18" cy="18" r="2.25" />
      <path d="M18 13.5v1.25M18 21.25v1.25M13.5 18h1.25M21.25 18h1.25M14.82 14.82l.88.88M20.3 20.3l.88.88M21.18 14.82l-.88.88M15.7 20.3l-.88.88" />
    </svg>
  );
}
