import type { Metadata } from "next";
import Decimal from "decimal.js";
import { tableOn, type Agency, type ContributionTable } from "@/lib/contributions";
import { formatDate, todayInManila } from "@/lib/dates";
import { headings } from "@/lib/help";
import { deductionExample, EXAMPLE_DAYS } from "@/lib/help-examples";
import { formatPeso, peso } from "@/lib/money";
import { bracketText, shareText, taxRowText } from "@/lib/table-rows";
import { withholdingOn, type WithholdingTable } from "@/lib/withholding";
import { loadMinimumWages } from "../../../payroll/data";
import { loadContributionTables, loadWithholdingTables } from "../../../payroll/payslips";
import { Example, HelpArticle, HelpTable, Note, Section, SpecialCases, StillDeciding, Where } from "../../parts";

// Covers PAY-4 (government loans too), PAY-26 (government loans at final pay), PAY-9, PAY-14, PAY-22, PAY-23, PAY-24 and PAY-27 (contributions during maternity leave). The tables are read live, the ones payroll uses today.

export const metadata: Metadata = {
  title: "Deductions · Acme Enterprises",
};

const h = headings("payroll", "deductions");
const link = "font-medium text-link hover:text-link-hover hover:underline";

function Source({ href, site, children }: { href: string; site: string; children: React.ReactNode }) {
  return (
    <p className="text-sm text-slate">
      Source: {children}{" "}
      <a href={href} target="_blank" rel="noreferrer" className={link}>
        {site}
        <span className="sr-only"> (opens in a new tab)</span>
      </a>
    </p>
  );
}

function InForce({ from }: { from: string | undefined }) {
  return from ? (
    <p className="text-sm text-slate">In force from {formatDate(from)}. Every version is on <b className="font-medium text-ink">Payroll › Menu › Deductions</b>.</p>
  ) : (
    <p className="text-sm text-notice-ink">There&apos;s no table in force, so payslips take ₱0. Add one on Payroll › Menu › Deductions.</p>
  );
}

// Long tables fold, like on Payroll › Deductions.
function Brackets({ count, children }: { count: number; children: React.ReactNode }) {
  return count <= 5 ? children : (
    <details className="group">
      <summary className="cursor-pointer text-sm font-medium text-link hover:underline group-open:mb-2">
        <span className="group-open:hidden">Show the {count} brackets</span>
        <span className="hidden group-open:inline">Brackets</span>
      </summary>
      {children}
    </details>
  );
}

function AgencyTable({ agency, label, tables, today }: { agency: Agency; label: string; tables: ContributionTable[]; today: string }) {
  const now = tableOn(today, agency, tables);
  if (!now) return <InForce from={undefined} />;
  const ec = now.rows.some((r) => !new Decimal(r.ec).isZero());
  return (
    <>
      <InForce from={now.effectiveDate} />
      <Brackets count={now.rows.length}>
        <HelpTable
          caption={`${label} table in force from ${formatDate(now.effectiveDate)}`}
          head={["Monthly pay", "Employee", "Employer", ...(ec ? ["EC"] : [])]}
          rows={now.rows.map((r) => [bracketText(r), shareText(r.employee), shareText(r.employer), ...(ec ? [formatPeso(r.ec)] : [])])}
        />
      </Brackets>
    </>
  );
}

function TaxTable({ table }: { table: WithholdingTable | null }) {
  if (!table) return <InForce from={undefined} />;
  return (
    <>
      <InForce from={table.effectiveDate} />
      <HelpTable
        caption={`Semi-monthly withholding table in force from ${formatDate(table.effectiveDate)}`}
        head={["Taxable pay per cutoff", "Tax"]}
        rows={table.rows.map((_, i) => {
          const { band, tax } = taxRowText(table.rows, i);
          return [band, tax];
        })}
      />
    </>
  );
}

export default function DeductionsHelpPage() {
  return (
    <HelpArticle
      chapter="payroll"
      page="deductions"
      nextSteps={[
        { href: "/help/payroll/run-a-cutoff#approve", label: "Check and approve a cutoff" },
        { href: "/help/payroll/holidays-and-rest-days", label: "See how holidays and rest days are paid" },
      ]}
    >
      <Live />
    </HelpArticle>
  );
}

async function Live() {
  const today = todayInManila();
  const [tables, withholding, minimums] = await Promise.all([loadContributionTables(), loadWithholdingTables(), loadMinimumWages()]);
  const tax = withholdingOn(today, withholding);
  const minimum = [...minimums].reverse().find((m) => m.effectiveDate <= today);
  const monthStart = `${today.slice(0, 8)}01`;
  const { first, second, working } = deductionExample(monthStart, tables, withholding, minimum?.dailyRate ?? null);
  const money = (v: Decimal.Value) => formatPeso(peso(v));

  return (
    <>
      <Section id="split" title={h("split")}>
        <p>
          SSS, PhilHealth and Pag-IBIG are monthly. Payroll splits each month&apos;s contributions between its two cutoffs, both using the tables in force on the
          month&apos;s first day. Withholding tax comes off every cutoff.
        </p>
        <HelpTable
          caption="What each cutoff takes"
          head={["Cutoff", "Takes"]}
          rows={[
            ["First cutoff", "Pag-IBIG in full, and half of the SSS its own pay would owe for a month. Withholding tax."],
            ["Month-end cutoff", "PhilHealth for the month, and the rest of SSS: what the whole month owes, less what the first cutoff took. Any Pag-IBIG the month didn't owe is given back. Withholding tax."],
          ]}
        />
        <p>Contributions come off before cash advances and tax. Everyone on the payroll pays them, whatever their employment type.</p>
        <Note>A month-end payslip shows its working under each line, for example &ldquo;Month owes ₱850.00, first cutoff took ₱212.50&rdquo;.</Note>
      </Section>

      <Section id="sss" title={h("sss")}>
        <p>
          SSS is on the month&apos;s pay from both cutoffs. Find the month&apos;s pay in the table: the employee share comes off the payslips, and the employer
          share and EC (Employees&apos; Compensation) are the company&apos;s.
        </p>
        <p>
          Every adjustment ticked <b>Taxable</b>, such as a driver&apos;s trip allowance or back pay, counts in the month&apos;s pay for SSS and Pag-IBIG. A deduction ticked
          Taxable lowers it. Unpaid days worked, overpaid days and wage differentials always count. Unticked adjustments, other benefits and the 13th month stay out.
        </p>
        <Source href="https://www.sss.gov.ph" site="sss.gov.ph">
          SSS&apos;s 2025 contribution schedule (SSS Circular No. 2024-006, under RA 11199): 15% of the monthly salary credit, 5% from the employee and 10% from the employer.
        </Source>
        <AgencyTable agency="sss" label="SSS" tables={tables} today={today} />
      </Section>

      <Section id="philhealth" title={h("philhealth")}>
        <p>
          PhilHealth is taken once, on the month-end cutoff. It&apos;s on the <b>monthly basic salary</b>: the daily rate on the cutoff&apos;s last day × 26 days, the
          company&apos;s month. So absences, premium, overtime and adjustments don&apos;t change it.
        </p>
        <Source href="https://www.philhealth.gov.ph" site="philhealth.gov.ph">
          PhilHealth Circular No. 2018-0001 and its 2024 rate under RA 11223: 5% of the monthly basic salary, 2.5% from the employee and 2.5% from the employer.
        </Source>
        <AgencyTable agency="philhealth" label="PhilHealth" tables={tables} today={today} />
      </Section>

      <Section id="pagibig" title={h("pagibig")}>
        <p>
          Pag-IBIG is taken in full on the first cutoff: the table&apos;s top share, ₱200. If the month&apos;s pay turns out to owe less, the month-end cutoff gives the
          difference back.
        </p>
        <Source href="https://www.pagibigfund.gov.ph" site="pagibigfund.gov.ph">
          Pag-IBIG Fund&apos;s 2024 table (Circular No. 460, under RA 9679): 2% each from the employee and the employer, on pay up to ₱10,000.
        </Source>
        <AgencyTable agency="pagibig" label="Pag-IBIG" tables={tables} today={today} />
      </Section>

      <Section id="tax" title={h("tax")}>
        <p>Tax comes off every cutoff, from <b>taxable pay</b>:</p>
        <ul className="list-disc space-y-1.5 pl-5 marker:text-slate">
          <li>gross pay, plus any wage differential,</li>
          <li>less late and undertime,</li>
          <li>less the SSS, PhilHealth and Pag-IBIG that cutoff took.</li>
        </ul>
        <p>
          Bale doesn&apos;t lower it. An adjustment counts only when it&apos;s ticked <b>Taxable</b>; a deduction ticked Taxable lowers it. Find taxable pay in the
          table below to get the cutoff&apos;s tax.
        </p>
        <Source href="https://www.bir.gov.ph" site="bir.gov.ph">
          BIR Revenue Regulations No. 11-2018, Annex E: the semi-monthly withholding table from January 2023 (TRAIN, RA 10963).
        </Source>
        <TaxTable table={tax} />
        <p>December&apos;s month-end cutoff squares the year&apos;s tax with the annual table: too much withheld is given back, too little is taken.</p>
      </Section>

      <Section id="loans" title={h("loans")}>
        <Where>An employee&apos;s page › Compensation › Government loans</Where>
        <p>
          Enter an SSS or Pag-IBIG loan once, from the agency&apos;s billing: its kind, monthly amount, first month and last month. Every cutoff in those months then
          deducts it by itself, as its own line named by its kind, such as &ldquo;SSS salary loan ₱600.00&rdquo;.
        </p>
        <p>
          An employee can have two loans of one kind at once. To change an amount, archive the loan and add a new one from the month it changes. When the
          first cutoff already took half of the old amount, the month end takes the new amount less that half, so the month pays the billed amount once.
        </p>
        <HelpTable
          caption="What each cutoff takes of a government loan"
          head={["Cutoff", "Takes"]}
          rows={[
            ["First cutoff", "Half the monthly amount. An odd centavo waits for the month end."],
            ["Month-end cutoff", "The rest of the monthly amount: all of it when the first cutoff took none."],
          ]}
        />
        <p>
          Government loans come off last, after contributions, the cash advance, tax and adjustments, and only as far as net pay can cover. What the first cutoff
          can&apos;t take moves to the month end. What the month end can&apos;t take shows as <b>not taken</b> and is dropped: it isn&apos;t carried to a later cutoff, and
          the company doesn&apos;t pay it. The agency bills it again, so check its next billing. A loan never stops a cutoff from being approved.
        </p>
        <p>
          A leaver&apos;s final pay takes only that month&apos;s payment: the whole month when final pay is on the month&apos;s first cutoff, and none when it&apos;s in a
          later month than the last day of work. The agency bills the rest to them. The final payslip lists each loan&apos;s months left, so you can tell them.
        </p>
        <p>
          To remit them, open Payroll › Reports &amp; Exports › Government remittances and the SSS or Pag-IBIG tab. Under the contributions, <b>Government loans</b> lists
          each employee&apos;s payments by kind for the month, with what wasn&apos;t taken, and the totals. Its PDF has the same list. Remit what was taken with the
          month&apos;s contributions.
        </p>
      </Section>

      <Section id="other-benefits" title={h("other-benefits")}>
        <Where>A payslip › Add to adjustments / others › Other benefit</Where>
        <p>
          Enter a bonus, productivity incentive, loyalty award or gift as an <b>other benefit</b>. It&apos;s paid on the cutoff you choose, as its own line with its
          reason. It isn&apos;t taxed on that cutoff and takes no contributions.
        </p>
        <p>
          The year&apos;s 13th month and other benefits are tax-free up to <b>₱90,000</b>. Unused leave paid out past 12 days counts toward it too. The year-end tax
          adjustment taxes the part over ₱90,000. A payslip whose other benefits alone pass ₱90,000 warns you, since December&apos;s tax will be large. So does
          one paid to a leaver after their final pay: no year-end tax adjustment comes after it, so ask the bookkeeper about its tax.
        </p>
        <p>
          Up to <b>12 days</b> of unused leave paid out a year aren&apos;t taxed: a de minimis benefit.
        </p>
        <p>
          The company pays no other de minimis benefits. An allowance left unticked Taxable isn&apos;t taxed, with no limit, so the bookkeeper checks it against the
          BIR&apos;s de minimis ceilings.
        </p>
        <Source href="https://www.bir.gov.ph" site="bir.gov.ph">
          NIRC Sec. 32(B)(7)(e) as amended by TRAIN (RA 10963), BIR Revenue Regulations No. 11-2018, and No. 29-2025 for the 12 days of unused leave.
        </Source>
      </Section>

      <Section id="minimum-wage" title={h("minimum-wage")}>
        <Where>Payroll › Menu › Deductions › Minimum wage</Where>
        <p>
          The minimum wage in force is <b>{minimum ? `${money(minimum.dailyRate)} a day` : "not set"}</b>
          {minimum ? `, from ${formatDate(minimum.effectiveDate)}` : ""}. Nobody&apos;s daily rate can be below it.
        </p>
        <p>
          An employee whose daily rate on the cutoff&apos;s last day is at or below it is a <b>minimum wage earner</b>. Their basic, holiday, overtime and night
          differential pay aren&apos;t taxed. The payslip says &ldquo;Minimum wage earner: tax exempt&rdquo;.
        </p>
        <p>
          Their other taxable pay is still taxed by the same table: adjustments ticked Taxable. Then the payslip says, for
          example, &ldquo;Minimum wage earner, on ₱3,000.00 taxable pay&rdquo;. At ₱1 over the minimum, they&apos;re taxed like anyone else. Their 13th month and other benefits over ₱90,000 are taxed at the year-end tax adjustment.
        </p>
        <Source href="https://www.bir.gov.ph" site="bir.gov.ph">
          RA 9504 and BIR Revenue Regulations No. 8-2018 and 11-2018. ₱645 is the office area&apos;s minimum under Wage Order No. IV-A-23.
        </Source>
      </Section>

      <Section id="example" title={h("example")}>
        <Example title={`One month, ${EXAMPLE_DAYS} days worked on each cutoff, with today's tables`}>
          <p>Worked out by payroll itself, at {money("645")} a day.</p>
          <HelpTable
            caption="A month's deductions at ₱645 a day"
            head={["", "First cutoff", "Month-end cutoff"]}
            rows={[
              ["Gross pay", money(first.gross), money(second.gross)],
              ["SSS", money(first.sss), money(second.sss)],
              ["PhilHealth", money(first.philhealth), money(second.philhealth)],
              ["Pag-IBIG", money(first.pagibig), money(second.pagibig)],
              ["Withholding tax", money(first.withholdingTax), money(second.withholdingTax)],
              ["Net pay", money(first.net), money(second.net)],
            ]}
          />
          {working.sss ? <p>SSS on the month-end cutoff: {working.sss}.</p> : null}
          {working.philhealth ? <p>PhilHealth: {working.philhealth}.</p> : null}
          <p>
            {first.minimumWageEarner
              ? "At the minimum wage this employee is a minimum wage earner, so no tax is taken."
              : "Tax is on taxable pay: gross pay less that cutoff's contributions."}
          </p>
        </Example>
      </Section>

      <Section id="special-cases" title={h("special-cases")}>
        <SpecialCases>
          <li>A first cutoff with no pay takes nothing and says so. The month-end cutoff takes the whole month.</li>
          <li>When the first cutoff&apos;s pay is too small for its Pag-IBIG and SSS, the rest moves to the month-end cutoff.</li>
          <li>
            Contributions never take net pay below ₱0. What the month-end cutoff can&apos;t take shows under Needs attention as <b>Contributions not taken</b>. The
            company remits it. To recover it, add a deduction adjustment, except in a month with maternity leave. The agency bills it, so the remittance lists count it in the employee share and show it as <b>Paid by employer</b>.
          </li>
          <li>
            <b>Maternity leave.</b> In a month with any maternity leave day, the month-end cutoff takes SSS and Pag-IBIG on at least her usual monthly salary
            (daily rate × 26), and the payslip says when it uses that. PhilHealth is owed even with no pay, and the company pays its share as usual. Her share comes
            out of her pay, the maternity benefit advance and the salary differential on that payslip. What they can&apos;t cover is paid by employer and never taken
            back. The first cutoff works as usual.
          </li>
          <li>
            Until the month&apos;s first cutoff is approved, the month-end draft shows ₱0 contributions and ₱0 tax, marked &ldquo;Waits for&rdquo; that cutoff.
          </li>
          <li>
            Someone paid on the first cutoff with nothing entered on the month-end one, such as a leaver, gets a <b>Contributions only</b> payslip there: ₱0
            pay, nothing taken. It works out the month&apos;s contributions on the first cutoff&apos;s pay, so the remittance lists bill the whole month. It
            isn&apos;t in the payroll register or the payout list. Someone on maternity leave with no pay or adjustments on the month-end cutoff gets one too.
          </li>
          <li>A new table applies from its own start date. A table an approved cutoff used is locked.</li>
        </SpecialCases>
        <StillDeciding>
          <li>Contributions after late.</li>
          <li>Each agency&apos;s upload file. For now, use the remittance lists under Payroll › Menu › Reports &amp; Exports.</li>
          <li>The tables were typed from summaries of the circulars and are still to be checked against the official ones.</li>
        </StillDeciding>
      </Section>
    </>
  );
}
