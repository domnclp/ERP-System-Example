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
  /** An outline Iconoir icon for a decision or lifecycle state; leave out for a micro-dot. */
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

// An employee's status as a tone: Active green, On leave amber, Separated grey.
export const EMPLOYEE_STATUS_TONE: Record<string, StatusTone> = { active: "green", on_leave: "amber", separated: "grey" };
