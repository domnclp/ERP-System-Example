import type { Metadata } from "next";
import { headings } from "@/lib/help";
import { HelpArticle, Needs, Note, Section, SpecialCases, Steps, StillDeciding, Where } from "../../parts";

// Covers PAY-9 (service incentive leave from the hire month), PAY-27 (paternity, solo parent and Confidential leave, special leave for women, the maternity leave allocation, the maternity leave period and maternity pay), PAY-3, PAY-4 (the month-end cutoff waits for the first), PAY-6, PAY-18, PAY-19, PAY-11 (field-day overtime and the regular-hours night differential), PAY-13 (field-day undertime), PAY-8 and PAY-20 (adjustment kinds and basic pay, the salary differential in the 13th month, the 13th-month payment and shortfall, an SSS sickness benefit advance), ATT-4, ATT-6 (field days, and their import rows), ATT-8, ATT-11 (field staff punches), ATT-9, ATT-10, ACC-3 (nobody changes their own attendance, pay or record) and PAY-28 (fixed pay: full and partial cutoffs, maternity leave, no leave payout, the 13th-month estimate).

export const metadata: Metadata = {
  title: "Run a cutoff · Example ERP",
};

const h = headings("payroll", "run-a-cutoff");

export default function RunACutoffPage() {
  return (
    <HelpArticle
      chapter="payroll"
      page="run-a-cutoff"
      nextSteps={[
        { href: "/help/payroll/deductions", label: "See how SSS, PhilHealth, Pag-IBIG and tax are taken" },
        { href: "/help/payroll/holidays-and-rest-days", label: "See how holidays and rest days are paid" },
      ]}
    >
      <Section id="create" title={h("create")}>
        <Where>Payroll</Where>
        <Needs>Payroll Create</Needs>
        <Steps>
          <li>Choose <b>Create new cutoff</b>.</li>
          <li>Enter the <b>period start</b>, the <b>period end</b> and the <b>pay day</b>. The period start is filled in with the day after the last cutoff.</li>
          <li>Check the <b>month</b> and whether it&apos;s the month&apos;s <b>first cutoff</b> or <b>month-end cutoff</b>. They fill themselves in from the dates; change them if they&apos;re wrong.</li>
          <li>Save. The cutoff starts as <b>Open</b>.</li>
        </Steps>
        <p>The form refuses dates that break a rule:</p>
        <ul className="list-disc space-y-1.5 pl-5 marker:text-slate">
          <li>A cutoff covers at most 16 days, counting both ends, and never overlaps another (Labor Code Art. 103).</li>
          <li>The pay day is on or after the period end, at most 16 days after it (Labor Code Art. 103), and on a working day: never a rest day or a holiday.</li>
          <li>The pay day is at most 16 days from the pay day of the cutoff just before and the cutoff just after (Labor Code Art. 103). The calendar greys out days that break this. Cutoffs with a gap between them aren&apos;t compared.</li>
          <li>A month has one first cutoff and one month-end cutoff, and the first ends before the month-end one starts.</li>
        </ul>
        <p>
          While the cutoff is Open you can still change its dates in <b>Payroll › Menu › Settings › Change dates</b>.
        </p>
      </Section>

      <Section id="attendance" title={h("attendance")}>
        <Where>Attendance</Where>
        <Needs>Attendance Create</Needs>
        <Steps>
          <li>Choose <b>Import CSV</b> to upload the punch terminal&apos;s file, one row per employee per day.</li>
          <li>Open an employee&apos;s attendance sheet to enter or correct a day by hand: Present, Half day, Absent, Service incentive leave, Sick leave, Paternity leave, Solo parent leave, Special leave for women, Confidential leave or Maternity leave allocation, with the times in and out. The list shows only the statutory leave the employee can have, from their sex, civil status, solo parent mark and deliveries; one they can&apos;t take yet is greyed out with the reason. Drivers and other off-site staff are entered this way.</li>
          <li>A <b>field staff</b> employee works on a <b>flexible schedule</b>: a day has one <b>Time in</b> and one <b>Time out</b>, with no lunch break taken out. The time in can be any time on the date; tick <b>Next day</b> for a time out after midnight, up to 7:00 AM. There&apos;s no late. Undertime is the time short of 8 hours, or 4 on a half day: 8:00 AM to 2:00 PM is 2 hours of undertime. Overtime is every minute past the 8th hour, with no 30-minute cut-offs: 6:00 AM to 5:00 PM is 3 hours, waiting for approval. A half day has none. Night hours (10 PM to 6 AM) inside the first 8 hours get night differential on their own payslip line, <b>Night differential, regular hours</b>: 6:00 PM to 2:00 AM at ₱645 a day is 4 hours × ₱80.63 × 10% = ₱32.25. Night hours past the 8th hour are paid with the approved overtime. Hours after midnight take the next date&apos;s rate, holidays included.</li>
          <li>The terminal never fills field staff&apos;s days: their punches show on <b>Unused punches</b> as <b>Field staff</b>. In the import, put the day&apos;s time in under <code>morning_in</code> and its time out under <code>afternoon_out</code>, and leave <code>morning_out</code> and <code>afternoon_in</code> empty. The preview marks the row <b>Flexible schedule</b>.</li>
          <li>Check everyone marked <b>Needs a look</b>. A Present day missing a time can be <b>marked checked</b> once you&apos;ve confirmed it (Needs Attendance Edit).</li>
        </Steps>
        <Note>Regular holidays fill themselves in once their date has passed. You don&apos;t enter them.</Note>
        <p>
          <b>Fixed pay.</b> An employee switched to fixed pay on their employee page is paid their daily rate × 13 days on every cutoff, whatever they attend.
          Absences and holidays don&apos;t lower it, and no late or undertime is taken. No overtime, premium or night differential is added.
          Nobody needs to enter their attendance: the cutoff doesn&apos;t count them as missing, and nothing of theirs holds up Send for review.
          Their attendance page says &ldquo;On fixed pay. No attendance is kept.&rdquo; and still takes a bale. They get no time record. Attendance entered before the switch stays saved, unused.
          Their payslip shows one line, <b>Fixed days</b>, such as 13 × ₱800.00 = ₱10,400.00. Bale, SSS, PhilHealth, Pag-IBIG, tax, government loans and adjustments work as for anyone else.
        </p>
        <p>
          A cutoff they weren&apos;t employed for all of pays fewer days. A new hire&apos;s first cutoff counts each day from the hire date that isn&apos;t a rest day, at most 13.
          A leaver&apos;s final cutoff counts each day up to their last day of work the same way. Final pay&apos;s 13th month and year-end tax adjustment work as for anyone else.
          Maternity leave days that aren&apos;t rest days come off the fixed days, since maternity pay covers them. Other statutory leave needs no entry.
          Fixed pay uses up no leave, and pays out no unused service incentive leave in December or at final pay.
        </p>
        <p>
          <b>Nobody changes their own attendance, pay or employee record.</b> If your account is linked to an employee record, your attendance sheet and employee page are read-only for you, the import skips your rows, and Fill in present days skips your days. You can&apos;t add your own adjustments, bale, rates or leave either. Ask another admin with Attendance, Payroll or Employees access. The Super Admin is no exception. Only the Super Admin decides the days of another admin, such as the Logistics Head or Logistics Assistant.
        </p>
        <p>
          <b>Service incentive leave</b> and <b>sick leave</b> are two balances a year, set on Payroll › Menu › Settings › Leave. Someone hired this year gets the days for their hire month, and from January the full days.
          The days start from the hire month. That&apos;s more generous than the law, which gives service incentive leave only after 12 months of service.
          Unused service incentive leave is paid out on December&apos;s second cutoff and at final pay, except on fixed pay. Sick leave never is.
          If SSS approves a sickness benefit, advance it on each cutoff as an adjustment with Taxable unticked. SSS pays it back.
        </p>
        <p>
          <b>Paternity leave</b> is for a married man: 7 working days for each of his wife&apos;s first 4 deliveries, on or after the delivery.
          Each day is paid like a day worked, shows on the payslip as its own line, and counts for the 13th month. A regular holiday after it is still paid.
          When someone doesn&apos;t qualify, the choice is greyed out with what to fix on the employee page, such as his civil status or the delivery.
        </p>
        <p>
          <b>Solo parent leave</b> is for someone marked a solo parent on the employee page, once 6 months have passed since their hire date: 7 working days a year, starting again in January.
          Unused days aren&apos;t carried over. It&apos;s paid and shown like paternity leave. A missing or expired solo parent ID shows a warning on the employee page and doesn&apos;t stop the leave.
        </p>
        <p>
          <b>Special leave for women</b> is for a woman recovering from surgery for a gynaecological disorder, once 6 months have passed since her hire date.
          Mark each working day she&apos;s off. The leave lasts up to 2 months from its first day: a leave from Mar 2 ends on May 1. Rest days, holidays and other leave in between don&apos;t end it early; a day worked does. It&apos;s paid and shown like paternity leave.
        </p>
        <p>
          <b>Confidential leave</b> is for a woman: 10 working days a year, more when a protection order gives extra days.
          Enter the extra days under the Leave table on the employee page, with the order&apos;s reference only. It&apos;s paid and shown like paternity leave, and only ever as Confidential leave. Don&apos;t write the reason anywhere.
        </p>
        <p>
          <b>Maternity leave allocation</b> is up to 7 of a mother&apos;s maternity days, given by her written notice to the child&apos;s father or a caregiver. Anyone can take it except the mother herself. If the same delivery is recorded on two employees, they share the 7 days.
          Record the delivery on their employee page first. It&apos;s 7 working days per delivery, on or after the delivery date. Each day is paid at the daily rate, like paternity leave, and a holiday after them is still paid.
        </p>
        <p>
          <b>Maternity leave</b> is recorded once, on her employee page under Maternity leave: the first day, the length (105 days; 120 for a solo parent; 60 after a miscarriage or emergency termination) and the date she filed with SSS. <Needs>Payroll Approve</Needs>
          Every working day in the period becomes Maternity leave on her attendance, even in cutoffs not created yet, and replaces what was entered. Each day pays ₱0, since her pay comes from the maternity benefit advance, and a regular holiday after the period is still paid. A regular holiday inside the period isn&apos;t paid on her payslip, because her maternity pay already covers it. The page shows when the advance is due: 30 days after she filed. The days can&apos;t be changed on the sheet. If the period is wrong, archive it, which clears its days, and record it again.
        </p>
        <p>
          <b>Her maternity pay.</b> When the SSS notice comes, enter the SSS maternity benefit under the period and choose an open cutoff. <Needs>Payroll Approve</Needs>
          The page works out her full pay for the period: her daily rate on every working day in it, plus each regular holiday in it. The <b>salary differential</b> is full pay less the benefit, never below ₱0. Add maternity pay puts two adjustments on that cutoff, both untaxed: the maternity benefit advance (the benefit) and the salary differential. Her contributions can come out of them only on a month-end cutoff. The salary differential counts in her basic pay for the 13th month; the advance doesn&apos;t, since SSS pays it. Pay it within 30 days of her filing. After that the period can&apos;t change or be archived, and the two adjustments can&apos;t be removed. Correct a mistake with another adjustment. That correction doesn&apos;t change her basic pay, so check her 13th month by hand: each ₱1,000 of correction changes it by ₱83.33.
          For example, Liza earns ₱700 a day, Monday to Saturday, and is on leave from Mar 2 to Jun 14, 2026. That&apos;s 84 working days and 5 regular holidays, so her full pay is ₱62,300. Her SSS benefit is ₱63,000, more than her full pay, so her salary differential is ₱0 and she&apos;s paid the ₱63,000 advance.
        </p>
      </Section>

      <Section id="requests" title={h("requests")}>
        <Where>Attendance, then the employee&apos;s attendance sheet</Where>
        <Steps>
          <li>
            Decide each request in the sheet&apos;s <b>Attendance requests</b> and <b>Leave requests</b> cards: absences, half days, leave, late, undertime and overtime. Choose <b>Review request</b>, pick a decision and choose <b>Confirm decision</b>. <b>Undo</b> puts a decided request back to Waiting. You can&apos;t decide your own. <Needs>Attendance Approve</Needs>
          </li>
          <li>
            Add a <b>cash advance</b> (bale) with <b>Add cash advance</b>, in days. It waits for Payroll Approve, but it&apos;s already taken off the draft payslip. Under its decision it shows <b>Consent not signed</b> until the form comes back. In the row&apos;s <b>Menu</b>, <b>Print consent form</b> opens a page for the employee to sign, agreeing to the deduction. When it comes back signed, someone with Payroll Edit chooses <b>Enter signed date</b>, picks the day and saves. You can do this even after the cutoff locks, and the date can&apos;t be changed later. <Needs>Payroll Create</Needs>
          </li>
          <li>
            Add <b>Adjustments / others</b> on the employee&apos;s payslip page: an amount paid or deducted, with a reason. Tick <b>Taxable</b> when it&apos;s taxable pay: it then counts toward tax, SSS and Pag-IBIG. Choose <b>Unpaid days worked</b> for working days missed on an earlier cutoff, and <b>Overpaid days</b> for working days paid by mistake: they count as basic pay, like the days they correct, so they change taxable pay, contributions and the 13th month. <b>Other back pay</b> (an unpaid holiday or overtime) and <b>Other overpaid pay</b> don&apos;t count in basic pay. A wage differential does. A deduction has <b>Print consent form</b> in its <b>Menu</b> too: the employee signs it to agree to the amount. Enter the date it was signed the same way. <Needs>Payroll Edit</Needs>
          </li>
        </Steps>
        <p>The Attendance page&apos;s <b>Ready for review</b> column lists who still has requests waiting.</p>
      </Section>

      <Section id="review" title={h("review")}>
        <Where>Payroll</Where>
        <Needs>Payroll Edit or Payroll Approve</Needs>
        <Steps>
          <li>Look at <b>Needs attention</b> under the totals and fix what it lists.</li>
          <li>Choose <b>Send for review</b>. The dialog shows what&apos;s still waiting.</li>
          <li>Confirm. Attendance can&apos;t be changed while the cutoff is In review.</li>
        </Steps>
        <p>Send for review stays off until all of these are true:</p>
        <ul className="list-disc space-y-1.5 pl-5 marker:text-slate">
          <li>Every request is decided, absences from empty days included.</li>
          <li>No employee&apos;s attendance says Needs a look.</li>
          <li>The pay day is still a working day.</li>
          <li>No regular employee&apos;s daily rate is below the minimum wage.</li>
          <li>On a month-end cutoff, the month&apos;s first cutoff is approved or locked.</li>
        </ul>
      </Section>

      <Section id="approve" title={h("approve")}>
        <Where>Payroll</Where>
        <Needs>Payroll Approve</Needs>
        <Steps>
          <li>Check the <b>payroll register</b>. Open a payslip to see its lines and their working.</li>
          <li>Fix every <b>approval blocker</b>, such as a day with no daily rate or net pay below ₱0. Read each warning; warnings don&apos;t stop approval.</li>
          <li>Choose <b>Approve payroll</b>. Every payslip is saved as it stands, and downloads lose their DRAFT mark.</li>
        </Steps>
        <p>An approved payslip never changes, even if a rate, holiday or setting changes later.</p>
      </Section>

      <Section id="lock" title={h("lock")}>
        <Where>Payroll</Where>
        <Needs>Payroll Approve</Needs>
        <Steps>
          <li>Download the payout list and pay everyone. Downloads need Payroll Export.</li>
          <li>Once everyone is paid, choose <b>Lock cutoff</b>.</li>
        </Steps>
        <p>A locked cutoff never changes. A mistake found later is fixed with an adjustment on a later cutoff&apos;s payslip.</p>
      </Section>

      <Section id="send-back" title={h("send-back")}>
        <p>A cutoff In review or Approved can go back a step. Choose <b>Send back</b> and say why; the move is recorded with your name.</p>
        <ul className="list-disc space-y-1.5 pl-5 marker:text-slate">
          <li>In review back to Open needs Payroll Edit or Payroll Approve.</li>
          <li>Approved back to In review or Open needs Payroll Approve. Its saved payslips are set aside and worked out again from attendance.</li>
          <li>A locked cutoff can&apos;t be sent back.</li>
        </ul>
      </Section>

      <Section id="thirteenth-month" title={h("thirteenth-month")}>
        <Where>Payroll › Menu › Reports &amp; Exports › Year-end reports › 13th month</Where>
        <Needs>Payroll Approve</Needs>
        <Steps>
          <li>Approve December&apos;s first cutoff. The 13th month tab then shows what each employee is owed.</li>
          <li>Check the amounts, then choose <b>Pay 13th month</b>. Pay everyone from the 13th-month payslips. Downloads need Payroll Export.</li>
        </Steps>
        <p>
          Basic pay leaves out holiday pay, overtime and adjustments / others. Late and undertime don&apos;t count in it: each late hour lowers it by one hour&apos;s pay, on any kind of day. What&apos;s owed is basic pay on approved payslips, plus December 16–31 estimated at full attendance, ÷ 12. The estimate counts each working day on the schedule that isn&apos;t a holiday, at the employee&apos;s daily rate on December 1–15. On fixed pay it counts the fixed days instead: 13, fewer for a leaver or maternity leave. Once saved, the payment never changes. Pay it by December 24. From December 25 the tab warns until you do.
        </p>
        <p>
          After December&apos;s second cutoff is approved, the tab shows what each employee earned. Any <b>13th-month shortfall</b> is added to January&apos;s first cutoff by itself, untaxed. An overpayment isn&apos;t taken back. A leaver whose final pay comes after the payment gets the year&apos;s 13th month less the payment.
        </p>
        <p>
          The admin who runs payroll files DOLE&apos;s 13th-month report online by January 15, with the 13th-month register&apos;s employee count and total.
        </p>
      </Section>

      <Section id="special-cases" title={h("special-cases")}>
        <SpecialCases>
          <li>A first cutoff can&apos;t go back while its month&apos;s month-end cutoff is past Open, because the month-end cutoff uses its payslips. Send the month-end one back first.</li>
          <li>A December month-end cutoff can&apos;t go for review while an earlier cutoff of the year isn&apos;t approved. An approved cutoff can&apos;t go back while a later cutoff of the year is approved or locked.</li>
          <li>A second cutoff can&apos;t go back once a remittance or BIR filing for its month is recorded. Correct it with an adjustment on a later cutoff (PAY-21).</li>
          <li>The 13th month waits for every earlier cutoff of the year to be approved. Once it&apos;s paid, December&apos;s first cutoff can&apos;t go back, and December&apos;s second can&apos;t once January&apos;s first cutoff is approved (PAY-8).</li>
          <li>A holiday added on a pay day, or a rest day change, flags the cutoff. Change its pay day before sending it for review.</li>
          <li>A gap since the last cutoff is warned about but allowed.</li>
          <li>
            A cutoff added by mistake can be removed while it&apos;s Open, once its adjustments and cash advances are removed: <b>Payroll › Menu › Settings › Archive this cutoff</b>. One that never left Open is deleted; one that went to review and came back is archived.
          </li>
        </SpecialCases>
        <StillDeciding>
          <li>The bank upload file. For now, pay from the payout list (CSV).</li>
          <li>Whether SSS pays back any maternity leave allocation days. For now the employer pays them.</li>
          <li>Whether the salary differential is taxed. For now it&apos;s untaxed.</li>
        </StillDeciding>
      </Section>
    </HelpArticle>
  );
}
