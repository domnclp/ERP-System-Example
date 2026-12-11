import type { Metadata } from "next";
import { headings } from "@/lib/help";
import { HelpArticle, Needs, Note, Section, SpecialCases, Steps, Where } from "../../parts";

// Covers INV-9 (changing and cancelling a movement, the count lock, the closed year of INV-20) and INV-4 (editing, archiving and
// deleting items).

export const metadata: Metadata = {
  title: "Fixing mistakes · Acme Enterprises",
};

const h = headings("inventory", "fixing-mistakes");

export default function FixingMistakesHelpPage() {
  return (
    <HelpArticle
      chapter="inventory"
      page="fixing-mistakes"
      nextSteps={[
        { href: "/help/inventory/counts#count", label: "Fix a quantity with a count" },
      ]}
    >
      <Section id="change" title={h("change")}>
        <Where>Inventory › the item&apos;s stock card › Change</Where>
        <Needs>Inventory Edit</Needs>
        <p>A receipt also has <b>Change</b> on its View on Receipts. Change opens the whole movement on its own page.</p>
        <ul className="list-disc space-y-1.5 pl-5 marker:text-slate">
          <li><b>A receipt</b>: date, supplier, proof of purchase kind, number and photo, received by, delivered by, and each line&apos;s item, quantity and price.</li>
          <li><b>A release</b>: date, taken by, job order number, signed slip, and each line&apos;s item and quantity.</li>
          <li><b>A return</b>: date, reason, photo and quantity.</li>
          <li><b>A write-off</b>: date, reason, photo and quantity.</li>
        </ul>
        <Steps>
          <li>Choose <b>Change</b> on the row.</li>
          <li>Fix what is wrong. A new photo replaces the old one; leave it empty to keep it.</li>
          <li>Choose <b>Save changes</b>.</li>
        </Steps>
        <p>The same rules as recording apply. Only what changed is saved. The row is then marked <b>Changed</b>; open the mark to see each old and new value, who changed it and when.</p>
        <Note>A count&apos;s adjustment can&apos;t be changed or cancelled. Once a year&apos;s Year-end list is saved, nothing dated in that year can: its rows offer no Change or Cancel. Date the correction in the new year.</Note>
      </Section>

      <Section id="lines" title={h("lines")}>
        <p>Stock saved on a duplicate item, such as &ldquo;Tarp whte 6 ft&rdquo;, moves to the right one by changing the line&apos;s item.</p>
        <ul className="list-disc space-y-1.5 pl-5 marker:text-slate">
          <li>A receipt line moves to any active item. A release line moves to an active item in the release&apos;s stockroom. A return&apos;s or write-off&apos;s line keeps its item.</li>
          <li>A wrong line comes off a receipt or release with the line&apos;s remove button while another line stays. A movement&apos;s last line is fixed with Cancel.</li>
          <li>A line is never added. A missed line goes on a second receipt with the same proof number.</li>
        </ul>
        <p>Once the duplicate has no stock left on it, archive or delete it.</p>
      </Section>

      <Section id="cancel" title={h("cancel")}>
        <Where>Inventory › the item&apos;s stock card › Cancel</Where>
        <Needs>Inventory Edit</Needs>
        <p>Cancel a movement that should never have been recorded, such as a receipt saved twice. A receipt also has <b>Cancel</b> on its View on Receipts.</p>
        <Steps>
          <li>Choose <b>Cancel</b> on the row.</li>
          <li>Type the reason, then confirm.</li>
        </Steps>
        <p>The row stays, struck through, with &ldquo;Cancelled&rdquo;, the reason, who and when. It counts for nothing: no balance, no average unit price, no spend.</p>
        <Note>A cancel can&apos;t be undone, and a cancelled movement can&apos;t be changed. To bring it back, record it again.</Note>
      </Section>

      <Section id="count-lock" title={h("count-lock")}>
        <p>A count saved after a movement was recorded locks part of it. Only a count that is applied or waiting locks; a refused count doesn&apos;t.</p>
        <ul className="list-disc space-y-1.5 pl-5 marker:text-slate">
          <li><b>Locked</b>: the date, and each counted item&apos;s line: its item, its quantity and removing it. Cancel is locked too.</li>
          <li><b>Still changes</b>: the price, supplier, proof of purchase and people, a release&apos;s job order and slip, and a return&apos;s or write-off&apos;s reason and photo.</li>
        </ul>
        <p>A locked field shows read-only with &ldquo;Locked by the count on Dec 4, 2026.&rdquo; A wrong quantity is then fixed by counting the item again.</p>
      </Section>

      <Section id="items" title={h("items")}>
        <Where>Inventory › the item&apos;s page</Where>
        <Needs>Inventory Edit to edit, Inventory Archive to archive, restore or delete</Needs>
        <p><b>Edit</b> fixes the name, size, unit and category. The new name shows everywhere, old movements included.</p>
        <ul className="list-disc space-y-1.5 pl-5 marker:text-slate">
          <li>The name, size and a category in the same stockroom change any time. A name and size another item has is refused.</li>
          <li>The unit, or a category in the other stockroom, changes only until the item&apos;s first count and while it has no release. The form shows them locked with the reason.</li>
          <li>A unit change relabels the quantities. It never converts them.</li>
        </ul>
        <p><b>Archive</b> takes an item off the item list, the pickers and Count. It needs 0 available stock and no count waiting. It moves to <b>Archived items</b> in the Menu. Its page and stock card stay readable, marked <b>Archived</b>. Nothing can put stock back on it, such as a return from job or cancelling a release, until it is restored. <b>Restore</b>, on its page or on Archived items, puts it back.</p>
        <p><b>Delete</b> is only on Archived items, and only while the item was never used: on no movement, cancelled ones included, and no count. Archive an item first to delete it.</p>
      </Section>

      <Section id="special-cases" title={h("special-cases")}>
        <SpecialCases>
          <li>No change or cancel can leave a balance below 0 on any date. The message says how much is needed.</li>
          <li>A quantity can&apos;t go below what already came back on that receipt or release.</li>
          <li>A line&apos;s item can&apos;t change, and the line can&apos;t be removed, while some of it already came back. Cancel the return first.</li>
          <li>A receipt or release with a return can&apos;t be cancelled. Cancel the return first.</li>
          <li>&ldquo;Someone already cancelled this.&rdquo; means another admin got there first. Refresh the page.</li>
          <li>A price fixed later can change a past month&apos;s Spent on Receipts. Inventory has no locked period.</li>
          <li>An archived item&apos;s rows offer no Change or Cancel. Restore it first.</li>
        </SpecialCases>
      </Section>
    </HelpArticle>
  );
}
