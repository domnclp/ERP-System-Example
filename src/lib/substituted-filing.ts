import { formatPeso, peso, sum, type Money } from "./money";

// Substituted filing (PAY-21, RR 11-2018 Sec. 2.83.4): the 2316 counts as the
// employee's income tax return when the company was their only employer that
// year and the year-end tax adjustment (PAY-23) left nothing owed either way.

export type FilingFigures = {
  /** A previous employer's figures were entered for the year, even ₱0 ones. */
  previousEmployer: boolean;
  /** From the year-end tax adjustment: December 16–31, or a leaver's final cutoff; null before it ran. */
  taxDue: Money | null;
  /** This employer's tax withheld in the year, the adjustment included. */
  withheld: Money;
};

// Why an employee doesn't qualify, or null when they do.
export function notQualifiedReason(f: FilingFigures): string | null {
  if (f.previousEmployer) return "had a previous employer this year";
  if (!f.taxDue) return "no year-end tax adjustment yet";
  if (!peso(f.taxDue).eq(peso(f.withheld))) return `tax due ${formatPeso(f.taxDue)} isn't the ${formatPeso(f.withheld)} withheld`;
  return null;
}

type Employee = { employee: { last_name: string; first_name: string; middle_name: string | null; tin: string | null } };

/** Annex F (the certified list for substituted filing): who qualifies, their totals, and who doesn't and why. */
export function annexF<T extends Employee & FilingFigures & { gross: Money; adjustments: Money; thirteenth: Money }>(rows: T[]) {
  const qualified: (T & { compensation: Money; taxDue: Money })[] = [];
  const notQualified: { row: T; reason: string }[] = [];
  for (const r of rows) {
    const reason = notQualifiedReason(r);
    // Compensation as on the 2316: pay earned, adjustments and the 13th month (certificateLines' grossComp).
    if (reason === null) qualified.push({ ...r, taxDue: r.taxDue!, compensation: r.gross.plus(r.adjustments).plus(r.thirteenth) });
    else notQualified.push({ row: r, reason });
  }
  return {
    qualified,
    notQualified,
    totals: {
      compensation: sum(qualified.map((r) => r.compensation)),
      taxDue: sum(qualified.map((r) => r.taxDue)),
      withheld: sum(qualified.map((r) => r.withheld)),
    },
    /** Qualified employees with no TIN, who can't be listed as they are. */
    missingTins: qualified.filter((r) => !r.employee.tin).length,
  };
}
