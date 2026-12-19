import type { Metadata } from "next";
import { headings } from "@/lib/help";
import { EXAMPLE_RATE } from "@/lib/help-examples";
import { guidePay, PAY_GUIDE, percentOf, type GuideDay } from "@/lib/holiday-pay";
import { formatPeso } from "@/lib/money";
import { Example, HelpArticle, HelpTable, Needs, Note, Section, SpecialCases, Steps, StillDeciding, Where } from "../../parts";

// Covers PAY-16, PAY-17 (with a field day's hours by calendar date) and PAY-18, and adr/0007 (holidays follow DOLE). The rates come from the payslip's own holiday pay guide.

export const metadata: Metadata = {
  title: "Holidays and rest days · Example ERP",
};

const h = headings("payroll", "holidays-and-rest-days");
const pay = (day: GuideDay, work: "whole" | "half" | "none" = "whole") => formatPeso(guidePay(EXAMPLE_RATE, day, work).pay);

export default function HolidaysHelpPage() {
  return (
    <HelpArticle
      chapter="payroll"
      page="holidays-and-rest-days"
      nextSteps={[
        { href: "/help/payroll/run-a-cutoff#attendance", label: "Enter attendance for a cutoff" },
        { href: "/help/payroll/deductions", label: "See how deductions are taken" },
      ]}
    >
      <Section id="regular" title={h("regular")}>
        <p>A regular holiday is paid one day <b>without work</b>, Sundays included. You don&apos;t enter it:</p>
        <ul className="list-disc space-y-1.5 pl-5 marker:text-slate">
          <li>Once its date has passed, it shows as <b>Holiday</b> on everyone&apos;s attendance sheet, marked automatic.</li>
          <li>It&apos;s paid to everyone hired by then and still on the payroll.</li>
          <li>Once the cutoff is sent for review, every holiday in it counts, even one that hasn&apos;t passed yet.</li>
        </ul>
        <p>A regular holiday is either worked (Present or Half day) or Holiday. It can&apos;t be Absent or service incentive leave.</p>
      </Section>

      <Section id="special" title={h("special")}>
        <p>
          A special non-working day is <b>no work, no pay</b>. It isn&apos;t paid unless worked, and it can&apos;t be marked Holiday. Someone who works it gets a premium
          on top of the day&apos;s pay.
        </p>
        <p>A <b>special working day</b> is an ordinary working day: it&apos;s paid only when worked, with no premium.</p>
      </Section>

      <Section id="pay" title={h("pay")}>
        <p>Working a rest day or a holiday earns DOLE&apos;s <b>premium</b> on top of the day&apos;s pay. Rest days are Sundays, set in Payroll&apos;s settings.</p>
        <HelpTable
          caption="What one day pays, as a share of the daily rate"
          head={["Kind of day", "Worked", "Half day worked", "Not worked"]}
          rows={PAY_GUIDE.map((r) => [
            <>
              {r.label}
              {r.note ? <span className="block text-xs font-normal text-slate">{r.note}</span> : null}
            </>,
            percentOf(r.shares.whole),
            percentOf(r.shares.half),
            r.shares.none ? percentOf(r.shares.none) : "Not paid",
          ])}
        />
        <p className="text-sm text-slate">
          A worked regular holiday keeps its full holiday pay on a half day. Overtime and night differential on these days are paid at their own rates. On a flexible schedule, a day&apos;s hours count on the date they fall on: 10:00 PM Dec 24 to 6:00 AM Dec 25 gets the holiday&apos;s extra 100% for the 6 hours after midnight.
        </p>
      </Section>

      <Section id="mark" title={h("mark")}>
        <Where>Attendance, then the employee&apos;s attendance sheet</Where>
        <Needs>Attendance Create</Needs>
        <Steps>
          <li>Open the day on the employee&apos;s attendance sheet.</li>
          <li>Choose <b>Present</b>, or <b>Half day</b> for one session, and enter the times.</li>
          <li>Save. The extra pay shows as <b>Premium</b> on the payslip.</li>
        </Steps>
        <Note>Leave can&apos;t be used on a rest day or a holiday, only on working days.</Note>
      </Section>

      <Section id="add" title={h("add")}>
        <Where>Payroll › Menu › Holidays</Where>
        <Needs>Payroll Edit</Needs>
        <p>The year&apos;s holidays are loaded from the yearly proclamation (2026: Proclamation No. 1006; 2027: Proclamation No. 1427). Add the ones proclaimed later, such as Eid&apos;l Fitr and Eid&apos;l Adha.</p>
        <p>Local special days, such as a city&apos;s or a province&apos;s, aren&apos;t loaded. Add them the same way when they&apos;re proclaimed.</p>
        <Steps>
          <li>Choose <b>Add holiday</b>.</li>
          <li>Enter the <b>Date</b> and <b>Name</b>, and pick its <b>Kind</b>: regular holiday, special non-working day or special working day.</li>
          <li>Choose <b>Add holiday</b>. Open cutoffs pay it from now on.</li>
        </Steps>
        <p>If the new holiday falls on an Open cutoff&apos;s pay day, you&apos;re told which cutoffs need another pay day.</p>
      </Section>

      <Section id="example" title={h("example")}>
        <Example title={`An employee at ${formatPeso(EXAMPLE_RATE)} a day`}>
          <HelpTable
            caption="What one day pays at ₱645 a day"
            head={["Day", "Pay"]}
            rows={[
              ["Works a Sunday (rest day)", pay("rest")],
              ["Works a special non-working day", pay("special")],
              ["Doesn't work a special non-working day", "₱0.00"],
              ["Works a regular holiday", pay("regular")],
              ["Doesn't work a regular holiday", pay("regular", "none")],
              ["Works half of a regular holiday", pay("regular", "half")],
              ["Works a regular holiday on a Sunday", pay("regular_rest")],
            ]}
          />
          <p>Each figure is worked out by payroll&apos;s own holiday pay rule.</p>
        </Example>
      </Section>

      <Section id="special-cases" title={h("special-cases")}>
        <SpecialCases>
          <li>
            Someone marked <b>Absent on the last working day before</b> a regular holiday isn&apos;t paid for it. The sheet says &ldquo;Not paid: absent the working day
            before&rdquo;.
          </li>
          <li>
            Looking back from the holiday, rest days and holidays they didn&apos;t work are skipped, for up to two weeks, into the previous cutoff if needed.
          </li>
          <li>A day worked, a half day, paid leave or a worked holiday keeps the holiday paid. So the second of two holidays in a row stays paid.</li>
          <li>Only an Absent entry blocks it. A day left unentered doesn&apos;t.</li>
          <li>Someone who works the holiday is paid for it anyway.</li>
          <li>A half day worked on a rest day or special day gets half the premium.</li>
          <li>Nobody hired after the holiday is paid for it.</li>
          <li>A separated employee is paid holidays up to their last day of work, under the same rules. A holiday after it pays nothing.</li>
        </SpecialCases>
        <StillDeciding>
          <li>Two holidays on one date (a double holiday) aren&apos;t built yet.</li>
        </StillDeciding>
      </Section>
    </HelpArticle>
  );
}
