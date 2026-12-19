import type { Metadata } from "next";
import { headings } from "@/lib/help";
import { HelpArticle, Needs, Section, SpecialCases, Steps, Where } from "../../parts";

// Covers REC-8 (the certificate of employment).

export const metadata: Metadata = {
  title: "Certificate of employment · Example ERP",
};

const h = headings("employees", "certificate-of-employment");

export default function CertificateOfEmploymentHelpPage() {
  return (
    <HelpArticle chapter="employees" page="certificate-of-employment">
      <Section id="print" title={h("print")}>
        <Where>Employees › an employee › Certificate of employment</Where>
        <Needs>Employees View</Needs>
        <Steps>
          <li>Open the employee. A leaver on the Archived list has the panel too.</li>
          <li>For proof of income, tick <b>Include monthly pay</b>. Only admins with Payroll View see the tick.</li>
          <li>Choose <b>Print</b>. The certificate opens in a new tab, ready to print.</li>
        </Steps>
      </Section>

      <Section id="what-it-says" title={h("what-it-says")}>
        <p>
          The letterhead has the logo and the business name, address, phone numbers and email from the Employer page. The certificate states the
          employee&apos;s full name, job designation and hire date: &quot;has been employed &hellip; since&quot; for someone who still works here, or
          &quot;was employed &hellip; from &hellip; to&quot; their last day of work for a leaver. It never states why they left.
        </p>
        <p>
          It says &quot;Ms&quot; or &quot;Mr&quot; from the sex on record, and only the name when sex isn&apos;t set. Monthly pay, when ticked, is the
          usual monthly salary: the daily rate today × 313 ÷ 12. The Approved by signatory from the Employer page signs by hand above their printed name and
          &quot;Proprietress / General Manager&quot;.
        </p>
      </Section>

      <Section id="release" title={h("release")}>
        <p>
          Each print gets its own number, such as 2026-0013, in its footer. The panel lists every print, newest first, with who printed it and when, and
          whether it showed pay. A reprint is a new print with a new number. Reloading the certificate&apos;s tab shows the same print and saves no new one.
        </p>
        <p>
          When you hand a certificate to the employee, choose <b>Mark as released</b> on its print. It saves who released it and when, and can&apos;t be
          undone. Prints are never changed or deleted.
        </p>
        <SpecialCases>
          <li>An employee with no hire date can&apos;t get a certificate. Add the hire date first.</li>
          <li>Monthly pay needs a daily rate that applies today. Without one, add a rate or print without pay.</li>
        </SpecialCases>
      </Section>
    </HelpArticle>
  );
}
