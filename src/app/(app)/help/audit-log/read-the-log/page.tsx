import type { Metadata } from "next";
import { headings } from "@/lib/help";
import { HelpArticle, Needs, Section, SpecialCases, Steps, Where } from "../../parts";

// Covers REC-4 (the audit log) and the download record of REC-3.

export const metadata: Metadata = {
  title: "Read the audit log · Example ERP",
};

const h = headings("audit-log", "read-the-log");

export default function ReadTheAuditLogHelpPage() {
  return (
    <HelpArticle chapter="audit-log" page="read-the-log">
      <Section id="read" title={h("read")}>
        <Where>Admins › Audit log</Where>
        <Needs>Audit View and Users View</Needs>
        <Steps>
          <li>Open <b>Admins</b>, then <b>Audit log</b>. It shows the last 30 days, newest first.</li>
          <li>Pick other dates at the top to go further back.</li>
          <li>Choose an admin or a record, or search a name or value, to narrow the list.</li>
        </Steps>
        <p>
          The changes are grouped by day, with the time, the admin and one sentence for each change, such as &quot;Added the daily rate for Juan
          Dela Cruz: Daily rate ₱600.00 → ₱700.00&quot;. Values before the arrow are grey. An employee&apos;s or a cutoff&apos;s name opens its page.
          Government ID numbers show their last four digits only.
        </p>
        <p>A sentence too long for its line ends in &quot;…&quot;. Open the row with the arrow at its end to see every value, one a line.</p>
        <p>
          Each day has its own table. Click a day&apos;s heading to hide its table, and again to show it. Sort by a column to see every day in one
          table.
        </p>
      </Section>

      <Section id="what-is-logged" title={h("what-is-logged")}>
        <p>
          Changes to employees and their personal details, daily rates, roles, permissions, accounts, the Employer and cutoffs, and to everything that
          changes pay: minimum wages, contribution and tax tables, adjustments, cash advances, government loans, previous employer pay, leave,
          holidays and payroll settings. Every delete is logged too. Opening a page is not.
        </p>
        <p>
          A change to an admin&apos;s own sign-in is logged as well: a security key or authenticator code added or removed, and a password set or changed.
        </p>
        <p>
          Cutoff downloads and payslip PDFs are recorded with the report downloads, not on this page.
        </p>
        <SpecialCases>
          <li>Nobody can edit or delete a line, the Super Admin included. Lines are kept for 5 years (REC-9).</li>
          <li>&quot;No signed-in admin · Database&quot; or &quot;No signed-in admin · Server key&quot; means a script or the system made the change.</li>
          <li>Attendance has its own trail on each attendance sheet, and an inventory item has its own change log.</li>
        </SpecialCases>
      </Section>
    </HelpArticle>
  );
}
