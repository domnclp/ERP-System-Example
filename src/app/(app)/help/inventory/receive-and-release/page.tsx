import type { Metadata } from "next";
import { headings } from "@/lib/help";
import { HelpArticle, Needs, Note, Section, SpecialCases, Steps, Where } from "../../parts";

// Covers INV-5 (receipts and the Receipts page), INV-6 (releases), INV-7 (returns, write-offs and free
// replacements) and INV-15 (Movements).

export const metadata: Metadata = {
  title: "Receive and release · Acme Enterprises",
};

const h = headings("inventory", "receive-and-release");

export default function ReceiveAndReleaseHelpPage() {
  return (
    <HelpArticle
      chapter="inventory"
      page="receive-and-release"
      nextSteps={[
        { href: "/help/inventory/counts#count", label: "Count the stock" },
        { href: "/help/inventory/fixing-mistakes#change", label: "Fix a saved movement" },
      ]}
    >
      <Section id="receive" title={h("receive")}>
        <Where>Inventory › Receive Items</Where>
        <Needs>Inventory Create</Needs>
        <Steps>
          <li>Add each item: pick a saved one or add a new one, then the quantity and the price. A saved item&apos;s last unit price shows as a hint.</li>
          <li>Type the price for the whole line or for each unit: VAT included, after any discount, before EWT.</li>
          <li>Pick the <b>Supplier</b>, or add one with its address as printed on its proof of purchase.</li>
          <li>Check the date, then pick who delivered it (one of our riders, or an outside delivery by name) and who received it.</li>
          <li>Pick the proof of purchase kind (sales invoice, official receipt or other receipt), type its number and upload its photo.</li>
          <li>Choose <b>Save</b>.</li>
        </Steps>
        <p>One receipt can hold items from both stockrooms.</p>
      </Section>

      <Section id="receipts" title={h("receipts")}>
        <Where>Inventory › Menu › Receipts</Where>
        <Needs>Inventory View</Needs>
        <p>Receipts lists every receipt for the month, newest first. Pick a supplier to see all of its receipts. Search finds a supplier, item, proof number or receiver.</p>
        <ul className="list-disc space-y-1.5 pl-5 marker:text-slate">
          <li><b>Spent</b>: the month&apos;s total, compared with last month.</li>
          <li><b>Top suppliers</b>: the three with the most spend.</li>
          <li><b>Needs a look</b>: receipts with no proof photo, a supplier with no address, or a line more than 20% above its item&apos;s average unit price just before that receipt.</li>
        </ul>
        <p><b>View</b> shows the whole receipt, and <b>Export</b> downloads its lines as CSV. The suppliers tab lists every supplier; Inventory Edit edits or archives one there.</p>
      </Section>

      <Section id="release" title={h("release")}>
        <Where>Inventory › Release Items</Where>
        <Needs>Inventory Create</Needs>
        <Steps>
          <li>Pick the stockroom. A release takes items from one stockroom only.</li>
          <li>Add each item and its quantity. Each line shows the available stock and what is left after it.</li>
          <li>Check the date and pick who took the stock.</li>
          <li>For the Materials stockroom, type the <b>Job order number</b>. An Office release is office use.</li>
          <li>Upload a photo of the signed slip if there is one, then choose <b>Save</b>.</li>
        </Steps>
        <p>A release can&apos;t take more than the available stock. No approval is needed.</p>
      </Section>

      <Section id="return" title={h("return")}>
        <Where>Inventory › the item&apos;s stock card › Return</Where>
        <Needs>Inventory Create</Needs>
        <ul className="list-disc space-y-1.5 pl-5 marker:text-slate">
          <li>A <b>Return to supplier</b> sends stock back on a receipt. It can&apos;t send back more than that receipt brought in.</li>
          <li>A <b>Return from job</b> brings unused stock back from a release. It can&apos;t bring back more than is still out.</li>
        </ul>
        <Steps>
          <li>Choose <b>Return</b> on the receipt or release row.</li>
          <li>The form lists every item on it, with the one you clicked filled in. Fill in each item that came back.</li>
          <li>Add a reason and photo if you have them, then choose <b>Save return</b>.</li>
        </Steps>
        <Note>One return covers one trip. Record everything that came back together on one return.</Note>
      </Section>

      <Section id="write-off" title={h("write-off")}>
        <Where>The item&apos;s page › Write off</Where>
        <Needs>Inventory Create</Needs>
        <p>A <b>Write-off</b> removes stock damaged in the stockroom. It needs a reason and a photo, and no approval.</p>
        <Steps>
          <li>Choose <b>Write off</b> on the item page.</li>
          <li>Enter the quantity, the reason and the photo.</li>
          <li>Choose <b>Save write-off</b>.</li>
        </Steps>
      </Section>

      <Section id="replacement" title={h("replacement")}>
        <p>Record the bad stock as a <b>Return to supplier</b> first. Then:</p>
        <ul className="list-disc space-y-1.5 pl-5 marker:text-slate">
          <li><b>A free replacement</b> is a new receipt at the original unit price, with <b>Other receipt</b> as its proof of purchase and a photo of the document that came with it.</li>
          <li><b>A refund</b> needs nothing more.</li>
        </ul>
      </Section>

      <Section id="special-cases" title={h("special-cases")}>
        <SpecialCases>
          <li>A date can&apos;t be after today. A backdated release, return or write-off can&apos;t take stock that hadn&apos;t arrived by its date: no balance goes below 0.</li>
          <li>A return can&apos;t be dated before its receipt or release.</li>
          <li>A release from the Office stockroom can take returns too. Its rows say &ldquo;Office use&rdquo;.</li>
          <li>Nothing comes back on a cancelled receipt or release, so its row has no Return.</li>
          <li>An archived supplier can&apos;t be picked until it&apos;s restored.</li>
          <li><b>Movements</b> in the Menu lists every item&apos;s movements by month. Nothing is recorded or changed there.</li>
        </SpecialCases>
      </Section>
    </HelpArticle>
  );
}
