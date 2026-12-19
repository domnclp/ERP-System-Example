import type { Metadata } from "next";
import { headings } from "@/lib/help";
import { HelpArticle, Section } from "../../parts";

// Lists every open question for the tax accountant in requirements/open-questions.md (A to D and F), and PAY-22's sample files.
// When one is answered, take it off this page in the same change as the rule.

export const metadata: Metadata = {
  title: "Questions for the accountant · Example ERP",
};

const h = headings("payroll", "questions-for-the-accountant");
const link = "font-medium text-link hover:text-link-hover hover:underline";

/** One question: what to ask, why it matters, what the system does until it's answered, and its requirement. */
function Question({ title, why, today, refs, children }: { title: string; why: React.ReactNode; today: React.ReactNode; refs: string; children?: React.ReactNode }) {
  return (
    <div className="max-w-[68ch]">
      <h3 className="font-semibold">{title}</h3>
      {children}
      <dl className="mt-2 space-y-1.5">
        <div><dt className="inline font-medium">Why it matters: </dt><dd className="inline">{why}</dd></div>
        <div><dt className="inline font-medium">Today: </dt><dd className="inline">{today}</dd></div>
        <div><dt className="inline font-medium">Requirement: </dt><dd className="inline text-slate">{refs}</dd></div>
      </dl>
    </div>
  );
}

const list = "mt-2 list-disc space-y-1.5 pl-5 marker:text-slate";

export default function AccountantQuestionsHelpPage() {
  return (
    <HelpArticle chapter="payroll" page="questions-for-the-accountant">
      <Section id="before-you-call" title={h("before-you-call")}>
        <p>Each question says why it matters and what the system does today. The system keeps today&apos;s choice until the accountant answers.</p>
        <p>Ask these first:</p>
        <ul className={list}>
          <li><a href="#bir" className={link}>eFPS or eBIRForms</a>. The first Monthly withholding return (BIR 1601-C), for January 2027, is due in February 2027.</li>
          <li><a href="#agencies" className={link}>One sample file from each agency</a>. The first remittances are due in February 2027 too.</li>
        </ul>
        <p>Write down each answer with its date. The Super Admin then changes the system and takes the question off this page.</p>
      </Section>

      <Section id="contributions" title={h("contributions")}>
        <Question
          title="Should an adjustment ticked Taxable count toward the SSS base?"
          why="It can move an employee into another SSS bracket, for example with a driver's trip allowance or back pay for an unpaid holiday."
          today="Yes. Every adjustment ticked Taxable counts, and a taxable deduction lowers the base. Wage differentials count. Other benefits stay out."
          refs="PAY-4, PAY-20 · question A2"
        />
        <Question
          title="During maternity leave, do contributions continue on her usual monthly salary?"
          why="PhilHealth says the employer keeps paying during maternity leave. DOLE takes the employee shares out of full pay when it works out the salary differential."
          today="Yes. Contributions are on at least her usual monthly salary: her daily rate × 313 ÷ 12. Her share comes out of her pay and maternity pay. The company pays what they can't cover and never takes it back."
          refs="PAY-27 · question A3"
        />
        <Question
          title="Is a full month of PhilHealth owed for someone who leaves in the first half of a month?"
          why="It decides the leaver's last PhilHealth deduction and the employer share."
          today="A full month, on the monthly basic salary."
          refs="PAY-4 · question A5"
        />
      </Section>

      <Section id="tax" title={h("tax")}>
        <Question
          title="For a minimum wage earner's other taxable pay, does the bracket come from that pay alone or from their full pay?"
          why="RR 11-2018 doesn't say. Both ways give ₱0 tax at today's amounts, but a large taxable adjustment could differ."
          today="The withholding table is applied to the other taxable pay alone, each cutoff."
          refs="PAY-14 · question B2"
        />
        <Question
          title="Is a 13th-month shortfall paid in January counted in the right year?"
          why="It moves 13th-month pay between two years' tax and Certificates of Compensation (BIR 2316)."
          today="On the 13th month register it counts in the year it was earned. For tax and the Certificate of Compensation (BIR 2316) it counts in the year it was paid."
          refs="PAY-8 · question B4"
        />
        <Question
          title="Is retirement pay under RA 7641 tax-exempt? Which box of the Certificate of Compensation (BIR 2316) does it go in?"
          why="The company has no retirement plan, so RA 7641 applies. NIRC Sec. 32(B)(6) exempts qualifying retirement pay, but we haven't checked the official text."
          today="Final pay saves it as retirement pay: untaxed, outside the 13th month and contributions, and in the certificate's non-taxable salaries box (item 37)."
          refs="PAY-26 · question F1"
        />
      </Section>

      <Section id="certificate" title={h("certificate")}>
        <Question
          title="Are our three choices for minimum wage earners right?"
          why="RR 11-2018 doesn't cover these points, and each one changes the figures on the employee's certificate. Ask the bookkeeper too."
          today="All three, as listed."
          refs="PAY-21 · question B3"
        >
          <ol className="mt-2 list-decimal space-y-1.5 pl-6 marker:text-slate">
            <li>The statutory minimum wage box is net of contributions.</li>
            <li>Rest-day premium is exempt, and goes in the holiday pay box with holiday pay.</li>
            <li>Someone who was a minimum wage earner for only part of the year is ticked as a minimum wage earner.</li>
          </ol>
        </Question>
      </Section>

      <Section id="maternity" title={h("maternity")}>
        <Question
          title="Is the maternity salary differential taxed?"
          why="DOLE's sources conflict. Department Advisory 01 s. 2019 says it's taxable and part of basic salary. In November 2019, DOLE said it's tax exempt."
          today="It's untaxed. It counts toward the 13th month as basic salary, as DOLE's handbook says."
          refs="PAY-27 · question C1"
        />
        <Question
          title="Is the maternity benefit advance untaxed, and left out of the SSS, PhilHealth and Pag-IBIG base?"
          why="It decides the tax and contributions in a month with maternity leave."
          today="It's untaxed. It stays out of the SSS and Pag-IBIG base, since only adjustments ticked Taxable count. PhilHealth is on the monthly basic salary, so it never counts."
          refs="PAY-27 · question C2"
        />
        <Question
          title="When a mother gives some of her leave days to the father or a caregiver, does SSS pay any of those days back?"
          why="RA 11210 lets her give up to 7 days, and its rules say their employer grants them as leave with pay. Ask too whether her salary differential covers those days."
          today="Each day is paid at the daily rate, like paternity leave."
          refs="PAY-27 · question C3"
        />
      </Section>

      <Section id="bir" title={h("bir")}>
        <Question
          title="Do you file through eFPS or eBIRForms?"
          why="The Monthly withholding return (BIR 1601-C) is due on different days. eBIRForms: the 10th of the next month, December by January 15. eFPS: the 11th to the 15th, by filing group."
          today="Remittances shows the 10th as BIR's due date, which is on time either way."
          refs="PAY-21 · question F3"
        />
        <Question
          title="Is the company a micro or small taxpayer under the EOPT Act?"
          why="Micro and small taxpayers pay a 10% surcharge on a late return instead of 25%, and lower interest."
          today="The system shows no penalties. The answer changes the cost of filing late, not the payroll."
          refs="PAY-21 · question F2"
        />
      </Section>

      <Section id="agencies" title={h("agencies")}>
        <Question
          title="Can you send one sample upload file from each agency portal?"
          why="The upload files were built from published layouts and haven't been checked against a real one."
          today="Each agency's tab on Remittances has an upload file. PhilHealth's follows the 2017 EPRS layout, with no header row. SSS and Pag-IBIG get a plain CSV."
          refs="PAY-22"
        >
          <ul className={list}>
            <li><b>SSS:</b> the contribution list (e-CCL) from the My.SSS employer portal, or an R3 file. SSS doesn&apos;t publish the R3 layout.</li>
            <li><b>PhilHealth:</b> the EPRS upload file. Ask whether the 2017 layout still applies and whether EPRS wants a header row.</li>
            <li><b>Pag-IBIG:</b> the remittance template from eSRS in Virtual Pag-IBIG. Pag-IBIG stops over-the-counter payments on March 1, 2027, so the accountant needs eSRS access before then.</li>
          </ul>
        </Question>
      </Section>
    </HelpArticle>
  );
}
