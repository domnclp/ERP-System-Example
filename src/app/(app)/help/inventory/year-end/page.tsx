import type { Metadata } from "next";
import { headings } from "@/lib/help";
import { HelpArticle, Needs, Note, Section, SpecialCases, Steps, Where } from "../../parts";

// Covers INV-20 (the Year-end list and the closed year).

export const metadata: Metadata = {
  title: "The Year-end list · Acme Enterprises",
};

const h = headings("inventory", "year-end");

export default function YearEndHelpPage() {
  return (
    <HelpArticle
      chapter="inventory"
      page="year-end"
      nextSteps={[
        { href: "/help/inventory/counts#year-end", label: "Send the Year-end count first" },
      ]}
    >
      <Section id="save" title={h("save")}>
        <Where>Inventory › Menu › Year-end</Where>
        <Needs>Inventory Approve</Needs>
        <p>The <b>Year-end list</b> is the stock on hand at December 31, at each item&apos;s average unit price then, for BIR. It&apos;s saved once a year, after both stockrooms&apos; Year-end counts.</p>
        <Steps>
          <li>Open <b>Year-end</b>. The <b>Year-end list for 2027</b> card shows each stockroom&apos;s Year-end count: <b>Not started</b>, <b>Waiting</b> (a difference waits for approval) or <b>Done</b>.</li>
          <li>Once both are done, the list shows under the card. Check it, and the warnings above it.</li>
          <li>Choose <b>Save the year-end list</b>, then <b>Save and close the year</b>.</li>
        </Steps>
        <p>The list holds each item with stock at December 31: item, unit, quantity, unit cost and total cost, with each stockroom&apos;s total and the grand total. The unit cost is the average unit price at December 31, shown to 4 decimals. The total cost is quantity × unit cost, to the centavo.</p>
        <p>The new year&apos;s average unit prices start from the list: each item&apos;s quantity and unit cost at December 31.</p>
        <Note>A saved list never changes, and saving closes the year. Movements dated on or before December 31 can&apos;t be added, changed or cancelled after that, so date a correction in the new year.</Note>
      </Section>

      <Section id="warnings" title={h("warnings")}>
        <p>Above the list, the page warns of two things. Neither stops the save.</p>
        <ul className="list-disc space-y-1.5 pl-5 marker:text-slate">
          <li><b>Stock with no unit cost</b> adds ₱0.00. Type its opening unit cost on the item page first.</li>
          <li><b>Items at 0</b> on December 31 aren&apos;t on the list. Check none is missing a receipt.</li>
        </ul>
      </Section>

      <Section id="download" title={h("download")}>
        <Where>Inventory › Menu › Year-end › Saved lists</Where>
        <Needs>Inventory View to see; Inventory Export to download</Needs>
        <p><b>Saved lists</b> shows each year&apos;s list, newest first, with who saved it and when. Open one to see it.</p>
        <p><b>Download CSV</b> gives the soft copy, with the unit cost to 4 decimals. <b>Download PDF</b> gives the paper copy, with Prepared by (who saved it) and Approved by (the approver on the Employer page) to sign.</p>
      </Section>

      <Section id="special-cases" title={h("special-cases")}>
        <SpecialCases>
          <li>Saving is refused while a Year-end count difference waits. Have it decided on Waiting counts, then save.</li>
          <li>&ldquo;Stock or a price changed while you looked&rdquo; means a movement or a price changed after the page loaded. Refresh the page, then save.</li>
          <li>A year has one list. A second save for the same year is refused.</li>
          <li>Renaming an item later leaves the saved list as it was filed.</li>
        </SpecialCases>
      </Section>
    </HelpArticle>
  );
}
