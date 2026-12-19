import type { Metadata } from "next";
import Link from "next/link";
import { CUTOFF_STATUS_LABEL } from "@/lib/labels";
import { headings } from "@/lib/help";
import { WorkflowSteps, type WorkflowStep } from "../../../payroll/cutoffs/[id]/workflow-steps";
import { HelpArticle, HelpTable, Needs, Note, Section, Steps, Where } from "../../parts";

// Covers PAY-1, PAY-3, PAY-4, PAY-19, PAY-20, ATT-1, ATT-2 and ATT-10, with the glossary's terms.
// The three cards and the register follow design/payroll.md.

export const metadata: Metadata = {
  title: "Payroll introduction · Example ERP",
};

const h = headings("payroll", "introduction");

// PAY-19: Open → In review → Approved → Locked.
const WORKFLOW: WorkflowStep[] = [
  {
    key: "open",
    label: CUTOFF_STATUS_LABEL.open,
    state: "current",
    sub: "Starting status",
    what: (
      <>
        <p>Prepare the cutoff while it&apos;s Open. Enter or import attendance, decide requests, and record cash advances and adjustments. The payroll register shows the draft payslips as you go. You can still change the cutoff dates at this stage.</p>
        <p>Clear the items that block review in <b>Needs attention</b>. A month-end cutoff also waits until the first cutoff is Approved or Locked. When the checks pass, an admin with Payroll Edit or Payroll Approve chooses <b>Send for review</b>.</p>
      </>
    ),
    extra: null,
  },
  {
    key: "in_review",
    label: CUTOFF_STATUS_LABEL.in_review,
    state: "later",
    sub: "Needs Payroll Edit or Approve",
    what: (
      <>
        <p>Attendance is frozen while the reviewer checks the payroll register. Open individual payslips to see how the system worked out earnings and deductions. Read the warnings and resolve every approval blocker before proceeding.</p>
        <p>If attendance needs a correction, an admin with Payroll Edit or Payroll Approve chooses <b>Send back</b> and records the reason. Once the register is ready, an admin with Payroll Approve chooses <b>Approve payroll</b>.</p>
      </>
    ),
    extra: null,
  },
  {
    key: "approved",
    label: CUTOFF_STATUS_LABEL.approved,
    state: "later",
    sub: "Needs Payroll Approve",
    what: (
      <>
        <p>Approval saves every payslip as it stands. Later changes to rates, holidays or settings leave the saved figures intact. The exports lose their DRAFT mark, and an admin with Payroll Export can download the payout list for payment.</p>
        <p>If you find a mistake before locking, an admin with Payroll Approve can use <b>Send back</b> with a reason, where the cutoff rules allow it. Once everyone is paid, an admin with Payroll Approve chooses <b>Lock cutoff</b>.</p>
      </>
    ),
    extra: null,
  },
  {
    key: "locked",
    label: CUTOFF_STATUS_LABEL.locked,
    state: "later",
    sub: "Needs Payroll Approve",
    what: (
      <>
        <p>Locking makes the cutoff final. Use the saved register or payslips to check what was approved, and <b>Workflow approval history</b> (under <b>Menu</b>, then <b>Settings</b>) to see who moved the cutoff through each status and when.</p>
        <p>If you find a mistake afterward, add an adjustment on a later Open cutoff. Enter the amount to pay or deduct, give the reason, and link it to the cutoff you&apos;re correcting.</p>
      </>
    ),
    extra: null,
  },
];

const CARDS = [
  ["Totals", "The cutoff's money as one sum: everyone's gross pay, minus deductions, plus or minus adjustments, equals net pay. Under it, the change from the same cutoff last month."],
  ["Deductions", "A ring chart of what was taken off pay: SSS, PhilHealth, Pag-IBIG, tax, cash advances, and late and undertime. Point at or tap a slice to see its amount."],
  ["Approval workflow status", "The four steps as dots on a line: which one the cutoff is on, when each was done, and what's needed next. While the cutoff is Open or In review, Needs attention at its foot lists anything to fix first."],
];

const COLUMNS = [
  ["Who", "Employee, Department, Employment type, Status"],
  ["What they earned", "Daily rate, Paid days, Overtime, Night diff., Premium, Leave, Gross"],
  ["What came off", "Cash advance, SSS, PhilHealth, Pag-IBIG, Withholding tax, Late / UT"],
  ["What they get", "Net pay"],
];

const PERMISSIONS = [
  ["Payroll View", "See cutoffs, payslips, the payroll register, attendance and Payroll's settings."],
  ["Payroll Create", "Create cutoffs and add cash advances."],
  ["Payroll Edit", "Add adjustments / others, change settings and tables, and send a cutoff for review."],
  ["Payroll Archive", "Archive cutoffs, holidays and cash advances."],
  ["Payroll Approve", "Decide cash advances, and take a cutoff through every step: send it for review, send it back, approve and lock it."],
  ["Payroll Export", "Download payslips, the payroll register, the payout list and the reports."],
  ["Attendance View", "See Attendance, every employee's sheet and Unused punches, with the work schedule and holidays. No rates, payslips or cash advances."],
  ["Attendance Create", "Enter attendance, import the terminal's file and fill in present days."],
  ["Attendance Edit", "Correct attendance and mark a day checked."],
  ["Attendance Archive", "Archive attendance days."],
  ["Attendance Approve", "Decide day requests, late, undertime and overtime."],
];

export default function PayrollIntroductionPage() {
  return (
    <HelpArticle
      chapter="payroll"
      page="introduction"
      hidePagination
    >
      <Section id="what-is-payroll" title={h("what-is-payroll")}>
        <p>Payroll is how we work out what each employee earns, and get it to them.</p>
        <p>
          At this company, every peso is counted with care and follows the rules of DOLE (the labor department), the BIR (taxes) and the law. One wrong
          figure means someone is paid too much or too little, so every step has a check before money goes out.
        </p>
        <p>
          Payroll leans on attendance. Pay comes from the days people actually worked, so if attendance is wrong, pay is wrong too. That&apos;s why the two
          always work together.
        </p>
        <p>The process starts from biometric attendance to the payslip.</p>
        <Steps>
          <li>Employees scan their face at the terminal by the door when they arrive and when they leave.</li>
          <li>The terminal sends each scan to that employee&apos;s attendance sheet.</li>
          <li>The attendance clerk goes through the sheets: decides requests like leave, absences and overtime, and sorts out anything unusual.</li>
          <li>The system turns the attendance into pay by itself. Nobody types in amounts.</li>
          <li>The payroll manager checks the numbers, approves them, and makes the big calls.</li>
        </Steps>
        <Note>The terminal isn&apos;t set up yet. Until it is, attendance comes in as a CSV file or is typed in on each sheet.</Note>
        <p>Only regular employees pay contributions and withholding tax, and only their daily rate must be at least the minimum wage. Leave is the same for every employment type.</p>
      </Section>

      <Section id="pay-cycle" title={h("pay-cycle")}>
        <p>
          A cutoff doesn&apos;t jump straight to pay day. It goes through four steps, one at a time, and the <b>Approval workflow status</b> card shows which
          one it&apos;s on. Every move is recorded with who made it and when.
        </p>
        <WorkflowSteps steps={WORKFLOW} initialStep={0} />
      </Section>

      <Section id="permissions" title={h("permissions")}>
        <p>What you can do depends on your role and any extra permissions the Super Admin gave you. Attendance has its own permissions, so an attendance clerk can work without seeing pay.</p>
        <HelpTable caption="Payroll and Attendance permissions" head={["Permission", "Lets you"]} rows={PERMISSIONS} />
        <Note>If a button you expect is missing, you probably don&apos;t have its permission. Ask the Super Admin.</Note>
      </Section>

      <Section id="cards" title={h("cards")}>
        <Where>Payroll, on any cutoff</Where>
        <p>Open a cutoff and three cards sit at the top. Together they give you the whole cutoff at a glance.</p>
        <HelpTable caption="What each cutoff card shows" head={["Card", "What it tells you"]} rows={CARDS} />
      </Section>

      <Section id="register" title={h("register")}>
        <p>
          Under the cards is the <b>register</b>: one row per employee, with their whole payslip laid out across the columns.
        </p>
        <HelpTable caption="The register's columns" head={["Group", "Columns"]} rows={COLUMNS} />
        <ul className="list-disc space-y-1.5 pl-5 marker:text-slate">
          <li>Choose an employee to see their full payslip beside the register.</li>
          <li>
            When some payslips need a look, an amber box above the register says how many. <b>Show them</b> narrows the register to just those people. So does the payslips line under <b>Needs attention</b>.
          </li>
          <li>Workflow approval history, under Menu, then Settings, lists the cutoff&apos;s latest moves.</li>
        </ul>
      </Section>

      <Section id="create-cutoff" title={h("create-cutoff")}>
        <p>
          Each month is paid in <b>two cutoffs</b>. The first usually covers the 1st to the 15th. The second, the month-end cutoff, covers the 16th to the
          last day of the month.
        </p>
        <Where>Payroll</Where>
        <p><Needs>Payroll Create</Needs></p>
        <Steps>
          <li>Choose <b>Create new cutoff</b>.</li>
          <li><b>Period start</b>: the first day the cutoff pays for. It&apos;s filled in for you with the day after the last cutoff.</li>
          <li><b>Period end</b>: the last day it pays for.</li>
          <li><b>Pay day</b>: the day employees get the money. It&apos;s on or after the period end, at most 16 days after it (Labor Code Art. 103), and never a Sunday or a holiday.</li>
          <li>Check the month and whether it&apos;s the first or the month-end cutoff, then save.</li>
        </Steps>
        <p>
          <Link href="/help/payroll/run-a-cutoff" className="font-medium text-link hover:text-link-hover hover:underline">Run a cutoff</Link> takes it from here.
        </p>
      </Section>
    </HelpArticle>
  );
}
