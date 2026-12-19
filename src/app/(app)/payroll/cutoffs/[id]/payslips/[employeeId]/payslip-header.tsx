import Link from "next/link";
import { CalendarMonth, Download, Lock } from "@material-symbols-svg/react/w300";
import { BackLink } from "@/components/back-link";
import { Status as StatusMark } from "@/components/status";
import { btnOutline, btnPrimary } from "@/components/ui";
import { CUTOFF_STATUS_LABEL, CUTOFF_STATUS_TONE } from "@/lib/labels";
import { CutoffSwitcher } from "../../../../controls";

type Status = keyof typeof CUTOFF_STATUS_LABEL;
type Options = React.ComponentProps<typeof CutoffSwitcher>["options"];

// The payslip page's header. Top row: the back link and the cutoff switcher, with a
// rule under them. Then the name and status, and on the right the two actions. The
// status sits outside the h1, which NavTrail reads as the page's name.
export function PayslipHeader({
  backHref,
  backLabel,
  cutoffId,
  employeeId,
  name,
  status,
  options,
  hasPayslip,
  isFinalPay,
  canExport,
}: {
  backHref: string;
  backLabel: string;
  cutoffId: string;
  employeeId: string;
  name: string;
  status: Status;
  options: Options;
  /** False when the employee has no payslip in this cutoff, so there is nothing to open. */
  hasPayslip: boolean;
  isFinalPay: boolean;
  canExport: boolean;
}) {
  return (
    <header className="mb-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-3 border-b border-hairline pb-4">
        <div className="[&>a]:mb-0">
          <BackLink href={backHref}>{backLabel}</BackLink>
        </div>
        <CutoffSwitcher current={cutoffId} options={options} employeeId={employeeId} />
      </div>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <h1 className="font-display text-3xl font-extrabold tracking-tight text-balance text-heading sm:text-title">{name}</h1>
            <StatusMark tone={CUTOFF_STATUS_TONE[status]} icon={status === "locked" ? Lock : undefined}>
              {CUTOFF_STATUS_LABEL[status]}
            </StatusMark>
          </div>
        </div>
        {hasPayslip ? (
          <div className="flex flex-wrap items-center gap-2">
            <Link href={`/attendance/cutoffs/${cutoffId}/employees/${employeeId}`} className={btnOutline}>
              <CalendarMonth width={16} height={16} aria-hidden="true" />
              Attendance sheet
            </Link>
            {canExport ? (
              <a href={`/payroll/cutoffs/${cutoffId}/payslips/${employeeId}/pdf`} target="_blank" rel="noopener" className={btnPrimary}>
                <Download width={16} height={16} aria-hidden="true" />
                {isFinalPay ? "Final payslip PDF" : "Payslip PDF"}
              </a>
            ) : null}
          </div>
        ) : null}
      </div>
    </header>
  );
}
