import type { ComponentType, SVGProps } from "react";

// A status as a small mark and a label: no fill, border or rounded box
// (design/components.md › Status). The colour sits on the mark only; the label
// stays ink so it reads the same in every tone.
export type StatusTone = "amber" | "navy" | "green" | "grey" | "red";

const MARK: Record<StatusTone, string> = {
  amber: "text-leave-ink",
  navy: "text-tag-ink",
  green: "text-pay-net",
  grey: "text-slate",
  red: "text-danger",
};

export function Status({
  tone,
  icon: Icon,
  className = "",
  children,
}: {
  tone: StatusTone;
  /** A Material Symbols icon for a decision or lifecycle state; leave out for a micro-dot. */
  icon?: ComponentType<SVGProps<SVGSVGElement>>;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap text-ink ${className}`}>
      {Icon ? (
        <Icon width={14} height={14} aria-hidden="true" className={`shrink-0 ${MARK[tone]}`} />
      ) : (
        <span aria-hidden="true" className={`size-1.5 shrink-0 rounded-full bg-current ${MARK[tone]}`} />
      )}
      {children}
    </span>
  );
}

// The tone's ink on a pale wash, no border: the inventory Status column and the
// report due badges (design/components.md › Status).
export const FILLED: Record<StatusTone, string> = {
  green: "bg-pay-net/10 text-pay-net",
  amber: "bg-leave-bg text-leave-ink",
  red: "bg-danger-bg text-danger",
  navy: "bg-tag-bg text-tag-ink",
  grey: "bg-copy-3 text-slate",
};

export function StatusBadge({ tone, icon: Icon, children }: { tone: StatusTone; icon?: ComponentType<SVGProps<SVGSVGElement>>; children: React.ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-sm font-medium whitespace-nowrap ${FILLED[tone]}`}>
      {Icon ? <Icon width={14} height={14} aria-hidden="true" className="shrink-0" /> : null}
      {children}
    </span>
  );
}

// An employee's status as a tone: Active green, On leave amber, Separated grey.
export const EMPLOYEE_STATUS_TONE: Record<string, StatusTone> = { active: "green", on_leave: "amber", separated: "grey" };
