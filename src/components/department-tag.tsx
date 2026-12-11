import type { CSSProperties } from "react";

// A department's name in its colour (REC-2): a wash of the swatch with darker
// text and a dot, so the colour is never the only cue.
export function DepartmentTag({ name, colour }: { name: string; colour: string | null }) {
  return (
    <span
      style={{ "--dept": colour ? `var(--chart-${colour})` : "var(--slate)" } as CSSProperties}
      className="dept-tag inline-flex h-5.5 min-w-0 items-center gap-1.5 rounded px-2 text-xs font-medium whitespace-nowrap"
    >
      <span aria-hidden="true" className="dept-dot size-1.5 shrink-0 rounded-full" />
      <span className="truncate">{name}</span>
    </span>
  );
}
