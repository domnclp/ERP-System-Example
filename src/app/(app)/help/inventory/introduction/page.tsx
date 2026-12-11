import type { Metadata } from "next";
import { headings } from "@/lib/help";
import { HelpArticle, HelpTable, Note, Section } from "../../parts";

// Covers INV-1 (the Inventory screen, average unit price, stock value), INV-2, INV-3, INV-4 (items),
// INV-8 (stock card), INV-14 (Low stock and Out of stock) and INV-16 (access).

export const metadata: Metadata = {
  title: "Inventory introduction · Acme Enterprises",
};

const h = headings("inventory", "introduction");

export default function InventoryIntroductionHelpPage() {
  return (
    <HelpArticle
      chapter="inventory"
      page="introduction"
      nextSteps={[
        { href: "/help/inventory/receive-and-release#receive", label: "Receive items" },
        { href: "/help/inventory/counts#opening", label: "Set opening balances" },
      ]}
    >
      <Section id="what-is-inventory" title={h("what-is-inventory")}>
        <p>Inventory replaces the paper logbooks. Each <b>Movement</b> is recorded once: a receipt, a release, a return, a write-off or a count&apos;s adjustment. The system works out what is left. Nobody rewrites a list.</p>
        <p>There are two <b>Stockrooms</b>. They never exchange stock.</p>
        <ul className="list-disc space-y-1.5 pl-5 marker:text-slate">
          <li>The <b>Office stockroom</b> has one category: Office Supplies.</li>
          <li>The <b>Materials stockroom</b> has Modular (tents), Plastic, Seaming (cutting materials), Printing, Tarp, Bolts, Acrylic and Box.</li>
        </ul>
        <p>The <b>Inventory</b> screen lists the active items by stockroom and category. Search by name, or filter by <b>In stock</b>, <b>Low stock</b> or <b>Out of stock</b>. Its <b>Menu</b> opens Movements, Receipts, Archived items and Count.</p>
      </Section>

      <Section id="items" title={h("items")}>
        <p>Each <b>Item</b> belongs to one category and has one <b>Unit</b>, such as piece or foot. Each size is its own item.</p>
        <ul className="list-disc space-y-1.5 pl-5 marker:text-slate">
          <li>The <b>Size</b> is its own field, such as A4, Long or 3 mm. It&apos;s optional. &ldquo;Bond paper A4&rdquo; and &ldquo;Bond paper Long&rdquo; are two items.</li>
          <li>The same name and size can&apos;t be saved twice.</li>
          <li>A new item is added while recording a receipt. Similar names already saved show first, so check them before adding one.</li>
          <li>Quantities take up to 2 decimals.</li>
        </ul>
        <p>An item&apos;s name opens its item page: its details, available stock, average unit price, stock value, reorder level and stock card.</p>
      </Section>

      <Section id="stock" title={h("stock")}>
        <p>An item&apos;s <b>Available stock</b> is what the movements leave. Its <b>Stock card</b> lists every movement, newest first, with the balance after each. The newest balance equals the available stock.</p>
        <p>The stock card filters by <b>All movements</b>, <b>Received</b>, <b>Released</b> and <b>Returns and write-offs</b>. A count&apos;s adjustment shows under All movements only.</p>
        <ul className="list-disc space-y-1.5 pl-5 marker:text-slate">
          <li><b>Low stock</b>: at or below the item&apos;s <b>Reorder level</b>. The Procurement Head sets the level on the item page.</li>
          <li><b>Out of stock</b>: at 0, with or without a level. It shows in red.</li>
          <li><b>In stock</b>: everything else.</li>
        </ul>
        <p>Nothing is ordered automatically. The marks tell you what to buy.</p>
      </Section>

      <Section id="value" title={h("value")}>
        <p>An item&apos;s <b>Average unit price</b> is the moving weighted average: what each unit on hand cost. Each receipt works it out again from the stock on hand, so bigger buys count for more. Prices include VAT, after any discount, before EWT.</p>
        <p>Its <b>Stock value</b> is the available stock × the average unit price, rounded to the centavo.</p>
        <ul className="list-disc space-y-1.5 pl-5 marker:text-slate">
          <li>A release, write-off, count or return from a job leaves the average as it is.</li>
          <li>Stock returned to the supplier goes out at its receipt&apos;s unit price, and the average is worked out from what&apos;s left.</li>
          <li>At 0 stock the average starts again from the next receipt&apos;s price.</li>
          <li>An item with no priced receipt shows &ldquo;—&rdquo; and adds nothing to the totals.</li>
          <li>A change to an old receipt works the later averages out again.</li>
          <li>A cancelled movement counts for nothing.</li>
        </ul>
        <p>The item page charts the average over the last 12 months, above the stock card. Each receipt&apos;s unit price is a dot: point at it, tap it or tab to it to see its date and supplier.</p>
        <p>The <b>Total inventory value</b> card adds up both stockrooms. Anyone with Inventory View sees prices.</p>
        <p>The <b>Inventory value over time</b> card draws a line for each stockroom: its stock value at each month&apos;s end, and today for this month, over the last 12 months. Point at a month, tap it or tab to it to read its values. To find items by stock, use the list&apos;s Status filter.</p>
      </Section>

      <Section id="permissions" title={h("permissions")}>
        <p>The Super Admin gives each role its Inventory permissions on the Roles page. A missing button usually means a missing permission.</p>
        <HelpTable
          caption="What each Inventory permission allows"
          head={["Permission", "What it allows"]}
          rows={[
            ["Inventory View", "See the items, stock cards, prices, Receipts and Movements"],
            ["Inventory Create", "Receive Items, Release Items, returns, write-offs and counts"],
            ["Inventory Edit", "Change or cancel a movement, edit an item, edit or archive a supplier"],
            ["Inventory Approve", "Decide waiting counts and set reorder levels"],
            ["Inventory Archive", "Archive, restore and delete items"],
            ["Inventory Export", "Nothing yet. List downloads aren't built. A receipt's Export needs only Inventory View."],
          ]}
        />
        <HelpTable
          caption="Who does what"
          head={["Role", "Permissions", "Does"]}
          rows={[
            ["Inventory Manager", "View, Create, Edit, Export", "Records the movements and counts, and fixes mistakes"],
            ["Procurement Head", "View, Edit, Approve, Archive, Export", "Decides waiting counts, sets reorder levels, and archives items"],
          ]}
        />
        <Note>Anyone with Inventory Create can record movements, so someone else can cover when the Inventory Manager is away.</Note>
      </Section>
    </HelpArticle>
  );
}
