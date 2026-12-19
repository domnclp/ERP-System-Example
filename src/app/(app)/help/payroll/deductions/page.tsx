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

// Covers PAY-4 (government loans too), PAY-21 (remittances, filing, due dates and the BIR 2316), PAY-26 (government loans and retirement pay at final pay), PAY-9, PAY-14, PAY-22, PAY-23, PAY-24 and PAY-27 (contributions during maternity leave). The tables are read live, the ones payroll uses today.

export const metadata: Metadata = {
  title: "Deductions · Example ERP",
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
        <p>Contributions come off before cash advances and tax. Only regular employees pay them. Contractual and project-based pay has no contributions or withholding tax.</p>
        <Note>A month-end payslip shows its working under each line, for example &ldquo;Month owes ₱850.00, first cutoff took ₱212.50&rdquo;.</Note>
      </Section>

      <Section id="sss" title={h("sss")}>
        <p>
          SSS is on the month&apos;s pay from both cutoffs. Find the month&apos;s pay in the table: the employee share comes off the payslips, and the employer
          share and EC (Employees&apos; Compensation) are the company&apos;s.
        </p>
        <p>
          Every adjustment ticked <b>Taxable</b>, such as a driver&apos;s trip allowance or back pay, counts in the month&apos;s pay for SSS and Pag-IBIG. A deduction ticked
          Taxable lowers it. Unpaid days worked, overpaid days and wage differentials always count. Late and undertime come off. Unticked adjustments, other
          benefits and the 13th month stay out.
        </p>
        <Source href="https://www.sss.gov.ph" site="sss.gov.ph">
          SSS&apos;s 2025 contribution schedule (SSS Circular No. 2024-006, under RA 11199): 15% of the monthly salary credit, 5% from the employee and 10% from the employer.
        </Source>
        <AgencyTable agency="sss" label="SSS" tables={tables} today={today} />
      </Section>

      <Section id="philhealth" title={h("philhealth")}>
        <p>
          PhilHealth is taken once, on the month-end cutoff. It&apos;s on the <b>monthly basic salary</b>: the daily rate on the cutoff&apos;s last day × 313 ÷ 12,
          PhilHealth&apos;s month for a six-day week. So absences, late, premium, overtime and adjustments don&apos;t change it.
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
          deducts it by itself, as its own line named by its kind, such as &ldquo;SSS salary loan ₱600.00&rdquo;. A Pag-IBIG loan can also have its
          application number from Pag-IBIG&apos;s approval, for the STLRF.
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
          A leaver&apos;s final pay takes that month&apos;s payment: the whole month when final pay is on the month&apos;s first cutoff. In a later month than
          the last day of work it takes SSS loans only. An <b>SSS loan</b> also takes its whole remaining balance, as far as net pay covers: ₱1,000 a month with 9 months
          left takes ₱10,000 (PAY-26). The system keeps no balance, so check the figure against SSS&apos;s billing. What final pay can&apos;t take shows as a warning on
          the payslip: report it to SSS by the last day of the next month. A <b>Pag-IBIG loan</b> takes the month only, and Pag-IBIG bills the rest to them. The final
          payslip lists its months left, so you can tell them.
        </p>
        <p>
          To remit them, open Payroll › Reports &amp; Exports › Government remittances and the SSS or Pag-IBIG tab. Under Employees, <b>SSS loans</b> or <b>Pag-IBIG loans</b> lists
          each employee&apos;s payments by kind for the month, with what wasn&apos;t taken, and the totals. Its PDF has the same list. Remit what was taken with the
          month&apos;s contributions. A leaver&apos;s SSS loan not taken at final pay is their unpaid balance: report it to SSS.
        </p>
      </Section>

      <Section id="withholding-return" title={h("withholding-return")}>
        <Where>Payroll › Menu › Reports &amp; Exports › BIR 1601-C › View, or the BIR 1601-C tab of Government remittances</Where>
        <p>
          Pick a month to see Part II of the Monthly withholding return (BIR 1601-C), items 14 to 36, from the saved payslips of the cutoffs marked that
          month, in three parts: compensation, tax and penalties. Type each amount into eBIRForms or eFPS from top to bottom. With Payroll Export, <b>Figures (CSV)</b> downloads the same list.
        </p>
        <p>
          Once the month&apos;s second cutoff is approved, the Export menu also has <b>1601-C (official form)</b>: BIR&apos;s own January 2018 form, both
          pages, with the Employer page&apos;s details in Part I and the same items 14 to 36. The adjustments and penalties print as 0.00, so correct them by
          hand if there were any. Schedule I and the payment details stay blank. Sign it by hand (PAY-21).
        </p>
        <p>The figures split pay the way the Certificate of Compensation (BIR 2316) does, so the 12 months add up to the year&apos;s 2316s.</p>
        <HelpTable
          caption="What each item of the 1601-C holds"
          head={["Item", "Holds"]}
          rows={[
            ["14", "Pay earned (gross pay less late and undertime), adjustments and the 13th month paid"],
            ["15", "A minimum wage earner's statutory minimum wage, less its contributions"],
            ["16", "A minimum wage earner's holiday pay and premium, overtime and night differential"],
            ["17", "The 13th month and other benefits, up to ₱90,000 for the year"],
            ["18", "Up to 12 days of unused leave paid out"],
            ["19", "The employees' SSS, PhilHealth and Pag-IBIG contributions"],
            ["20", "Other untaxed pay, such as an adjustment not ticked Taxable"],
            ["22", "What each payslip taxed, plus the 13th month and other benefits over ₱90,000 in the month they pass it"],
            ["23", "The taxable pay of employees, other than minimum wage earners, with no tax withheld so far that year"],
            ["25", "The tax withheld on the month's payslips, year-end adjustments and refunds included"],
          ]}
        />
        <p>
          The 13th month counts in the month it&apos;s paid: December for the 13th-month payment, or the month of a leaver&apos;s final pay. Items 26, 28 and 29
          (adjustments and earlier remittances) and 32 to 34 (penalties) show ₱0.00 in a dashed box for the accountant to fill in. Once it&apos;s filed, record it
          with <b>Record filing</b> on the same tab (PAY-21).
        </p>
      </Section>

      <Section id="remit" title={h("remit")}>
        <Where>Payroll › Menu › Reports &amp; Exports › Government remittances</Where>
        <p>
          Pick a month, then a tab: SSS, PhilHealth, Pag-IBIG or BIR 1601-C. Each tab shows a dot by how near its due date is, or a check once recorded. Once the month&apos;s second cutoff is approved, someone with Payroll Edit records each
          agency&apos;s remittance, and BIR&apos;s Monthly withholding return (BIR 1601-C) once it&apos;s filed: the date paid or filed (not before the month&apos;s
          last day, not in the future), the reference number and an optional note. The tab then says &ldquo;Remitted&rdquo; or &ldquo;Filed&rdquo; with the date. A
          record can be changed, never removed, and the month&apos;s second cutoff can&apos;t be sent back while it has one.
        </p>
        <HelpTable
          caption="When each month is due"
          head={["Agency", "Due"]}
          rows={[
            ["SSS", "The last day of the next month"],
            ["PhilHealth", "The 15th of the next month"],
            ["Pag-IBIG", "The 7th of the next month"],
            ["BIR", "The 10th of the next month; December's on January 15"],
          ]}
        />
        <p>
          These are the starting rules. The Super Admin changes them under <b>Set due dates</b>, picking a day on a calendar of the month it lands in. They apply to every month. A date on a weekend or holiday isn&apos;t moved for you.
        </p>
        <p>
          Before the second cutoff is approved, nothing is due. Then the tab shows &ldquo;Due&rdquo; with the date, in amber from 7 days before, and
          &ldquo;Late · was due&rdquo; in red once the date passes with nothing recorded (PAY-21).
        </p>
        <p>
          With Payroll Export, each agency&apos;s <b>Export</b> menu has its PDF and CSV lists and the month&apos;s <b>upload file</b> (PAY-22). PhilHealth&apos;s is the EPRS upload CSV, with no
          header row. SSS and Pag-IBIG get a plain CSV: government ID number, last, first and middle name, the month, the employee share (with what was paid by
          employer), the employer share and, for SSS, EC. Use the SSS file to check the contribution list My.SSS fills in. Each file says
          &ldquo;Unconfirmed&rdquo; because no upload with it has worked yet. An employee with no government ID number for that agency has it blank in the file, so
          add it on their page first.
        </p>
        <p>
          In March, June, September and December, once the month&apos;s second cutoff is approved, SSS&apos;s menu also has <b>R-3 (official form)</b>:
          SSS&apos;s own Contribution Collection List for the quarter, 15 employees a page, with each month&apos;s SS and EC on one row. SS includes the MPF
          part. An employee who left in the quarter shows their separation date. Download it after you record each month&apos;s remittance to include its
          reference number, date and amount; a month not yet recorded stays blank. Sign it by hand (PAY-21).
        </p>
        <p>
          Once the month&apos;s second cutoff is approved, PhilHealth&apos;s menu also has <b>RF-1 (official form)</b>: PhilHealth&apos;s own Employer&apos;s
          Remittance Report, with the month&apos;s figures drawn on it, 10 employees a page. An employee with no PIN gets their name, birth date and sex
          instead. Download it after you record the remittance to include the receipt number, date and amount; before that, those boxes stay blank. Sign it
          by hand (PAY-21).
        </p>
        <p>
          Pag-IBIG&apos;s menu has <b>MSRF (official form)</b> at the same point: Pag-IBIG&apos;s own Membership Savings Remittance Form, 12 employees a
          page. Names are cut to the form&apos;s 20 characters. The total remittance is on the last page. The MP2 account number and membership program stay
          blank (PAY-21).
        </p>
        <p>
          In a month with Pag-IBIG loan payments, it also has <b>STLRF (official form)</b>: Pag-IBIG&apos;s own Short-Term Loan Remittance Form, with
          separate pages for multi-purpose and calamity loans, each with its total. It lists only what was taken from pay. A loan&apos;s application
          number prints when its loan has one; otherwise write it in. Pag-IBIG&apos;s guide asks for the STLRF as an Excel file, so keep the PDF as your copy
          (PAY-4, PAY-21).
        </p>
        <p>
          <b>Reports &amp; Exports</b> sums it up. Pick a month, and switch between <b>Monthly remittances</b> (SSS, PhilHealth, Pag-IBIG and BIR
          1601-C) and <b>Year-end reports</b> (13th-month pay, BIR 2316, Alphalist and Annex F). Each report has a row with its figures and its next step.
          Show more opens its checklist. A step ticks itself only when the system sees the work done: the cutoff approved, missing government ID numbers added, the
          file downloaded after approval, the remittance or filing recorded. Clicking a step opens the page where you do it. A late row has a red border.
        </p>
        <p>
          From 7 days before a due date with nothing recorded, the top of Payroll shows one line for the most urgent month. It turns red
          once the date passes and goes away once that month is recorded.
        </p>
      </Section>

      <Section id="certificate" title={h("certificate")}>
        <Where>Payroll › Menu › Reports &amp; Exports › Year-end reports › BIR 2316</Where>
        <p>
          Each employee gets a Certificate of Compensation (BIR 2316) for the year by January 31. <b>BIR 2316 forms (PDF)</b> fills every
          employee&apos;s figures onto BIR&apos;s own form (the September 2021 version), one page each, sorted by last name. It needs Payroll Export. The
          figures are the same ones the worksheets and the table show, from approved payslips only. The table lists each employee&apos;s taxable
          pay and tax withheld. Click a name to see their whole certificate beside the table.
        </p>
        <p>
          Taxable compensation is the taxable pay on every approved payslip, plus the part of the 13th month and other benefits over the ₱90,000
          exemption. Tax withheld adds up the withholding tax on every approved payslip, year-end adjustments and refunds included. Pay and tax from
          previous employers are shown separately.
        </p>
        <p>
          The employer&apos;s signer is printed by name and title under their signature line. The Super Admin sets them on the Employer page under{" "}
          <b>BIR 2316 signer</b>. The employer and the employee still sign by hand. An employee with no TIN gets a form with the TIN boxes blank. The BIR 2316
          tab flags them and the 2316 card counts them, so add their TINs before you print.
        </p>
        <p>
          To reprint one employee&apos;s form, click their name on the BIR 2316 tab and use <b>Download this 2316</b>. Their employee page has it
          too: use <b>Download</b> and the year under Certificate of Compensation (BIR 2316). It shows last
          year&apos;s until the end of February, then this year&apos;s so far. A leaver&apos;s is for the year of their final pay and is dated on its pay day,
          so they get it with their final pay (PAY-26).
        </p>
      </Section>

      <Section id="annex-f" title={h("annex-f")}>
        <Where>Payroll › Menu › Reports &amp; Exports › Year-end reports › Annex F</Where>
        <p>
          With <b>substituted filing</b>, an employee&apos;s Certificate of Compensation (BIR 2316) counts as their income tax return. The system works it out
          for each employee and year. They qualify when all three hold (PAY-21):
        </p>
        <ul className="list-disc space-y-1.5 pl-5 marker:text-slate">
          <li>no previous employer&apos;s figures were entered for them that year,</li>
          <li>the year-end tax adjustment was made: on December 16–31, or on a leaver&apos;s final cutoff,</li>
          <li>tax due equals tax withheld, to the centavo.</li>
        </ul>
        <p>
          The Annex F tab lists everyone paid that year, and says why anyone doesn&apos;t qualify. Its PDF is the certified list for the notary: each qualified
          employee&apos;s name, TIN, compensation, tax due and tax withheld, the totals, then blank lines for the signature and the notary. Downloading it
          needs Payroll Export. Add any missing TIN first: the card and the PDF flag it.
        </p>
        <p>Have it notarized, then send it to BIR with the 2316 copies by February 28.</p>
      </Section>

      <Section id="alphalist" title={h("alphalist")}>
        <Where>Payroll › Menu › Reports &amp; Exports › Year-end reports › Alphalist</Where>
        <p>
          The alphalist lists every employee&apos;s pay and tax for the year, for the Annual information return (BIR 1604-C), due January 31. Its figures are the
          same as each employee&apos;s Certificate of Compensation (BIR 2316). <b>Schedule 1</b> lists employees with tax. <b>Schedule 2</b> lists anyone who was a
          minimum wage earner at any point in the year.
        </p>
        <p>
          With Payroll Export, download the <b>DAT file</b> and open it in BIR&apos;s Alphalist Validation Module. It needs the company&apos;s TIN with its branch code
          on the Employer page. If the module rejects the file, type the figures in from the two CSVs, one per schedule (PAY-21).
        </p>
        <p>
          Once December 16–31 is approved, the Export menu also has <b>1604-C (official form)</b>: BIR&apos;s own January 2018 return, with the
          Employer page&apos;s details and each month&apos;s 1601-C tax withheld. A month&apos;s filing date and reference number come from its recorded BIR
          filing, so a month left blank has none recorded. Item 11 says Yes, with December 16–31&apos;s pay day, when that cutoff&apos;s year-end tax adjustment refunded
          anyone. Fill in the drawee bank, and sign it by hand (PAY-21).
        </p>
        <Note>
          Check the file in BIR&apos;s Validation Module before sending it. It follows BIR&apos;s latest published layout (RMC 25-2024), but BIR doesn&apos;t publish the
          separator or the region codes, so the module may ask for changes.
        </Note>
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
          <b>Retirement pay</b> (RA 7641) is worked out on a Retired employee&apos;s final pay, under Adjustments / others. They qualify when they&apos;re 60 or older
          on the last day of work and have at least 5 years of service. Past 65, the compulsory age, someone kept on by agreement still qualifies. Part of a year counts as a whole year from 6 months. They get 22.5 days&apos; pay for each
          year: ₱700 a day for 12 years 7 months is 13 years × 22.5 × ₱700 = ₱204,750. When they don&apos;t qualify it says why. <b>Add</b> puts it on the
          payslip as &ldquo;Retirement pay&rdquo;. It isn&apos;t taxed, takes no contributions and isn&apos;t part of the ₱90,000. The 2316 shows it under
          non-taxable salaries and other forms of compensation (PAY-26).
        </p>
        <p>
          The company pays no other de minimis benefits. An allowance left unticked Taxable isn&apos;t taxed, with no limit, so the bookkeeper checks it against the
          BIR&apos;s de minimis ceilings.
        </p>
        <Source href="https://www.bir.gov.ph" site="bir.gov.ph">
          RA 7641 for retirement pay, NIRC Sec. 32(B)(6) for its exemption, NIRC Sec. 32(B)(7)(e) as amended by TRAIN (RA 10963), BIR Revenue Regulations No. 11-2018, and No. 29-2025 for the 12 days of unused leave.
        </Source>
      </Section>

      <Section id="minimum-wage" title={h("minimum-wage")}>
        <Where>Payroll › Menu › Deductions › Minimum wage</Where>
        <p>
          The minimum wage in force is <b>{minimum ? `${money(minimum.dailyRate)} a day` : "not set"}</b>
          {minimum ? `, from ${formatDate(minimum.effectiveDate)}` : ""}. A regular employee&apos;s daily rate can&apos;t be below it. A contractual or project-based employee&apos;s can.
        </p>
        <p>
          A regular employee whose daily rate on the cutoff&apos;s last day is at or below it is a <b>minimum wage earner</b>. Their basic, holiday, overtime and night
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
            company remits it. To recover it, add a deduction adjustment, except in a month with maternity leave. The agency bills it, so the remittance lists count it in the employee share and show it as <b>Covered by employer</b>.
          </li>
          <li>
            Until the cutoff&apos;s last day passes, its pay is only pay so far. A shortfall then is only a note on the payslip, not a warning. It&apos;s checked again
            once the last day passes or the cutoff is sent for review.
          </li>
          <li>
            <b>Maternity leave.</b> In a month with any maternity leave day, the month-end cutoff takes SSS and Pag-IBIG on at least her usual monthly salary
            (daily rate × 313 ÷ 12), and the payslip says when it uses that. PhilHealth is owed even with no pay, and the company pays its share as usual. Her share comes
            out of her pay, the maternity benefit advance and the salary differential on that payslip. The employer covers the rest and never takes it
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
          <li>The tables that came with the system match the agencies&apos; circulars (checked December 19, 2026). Check for new rates each January.</li>
        </SpecialCases>
        <StillDeciding>
          <li>Contributions after late.</li>
          <li>Each agency&apos;s upload layout. The upload files are unconfirmed until a real upload works.</li>
          <li>Whether retirement pay is tax-exempt and which 2316 box it goes in. For now it&apos;s untaxed and in non-taxable salaries.</li>
        </StillDeciding>
      </Section>
    </>
  );
}
