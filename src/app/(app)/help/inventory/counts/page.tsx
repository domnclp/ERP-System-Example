import type { Metadata } from "next";
import { headings } from "@/lib/help";
import { HelpArticle, Needs, Note, Section, SpecialCases, Steps, Where } from "../../parts";

// Covers INV-10 (counts and the Year-end count), INV-11 (count differences and Waiting counts) and INV-12 (opening balances).

export const metadata: Metadata = {
  title: "Counts · Acme Enterprises",
};

const h = headings("inventory", "counts");

export default function CountsHelpPage() {
  return (
    <HelpArticle
      chapter="inventory"
      page="counts"
      nextSteps={[
        { href: "/help/inventory/fixing-mistakes#count-lock", label: "See what a count locks" },
      ]}
    >
      <Section id="count" title={h("count")}>
        <Where>Inventory › Menu › Count</Where>
        <Needs>Inventory Create</Needs>
        <p>Counts are <b>blind</b>: the Count screen doesn&apos;t show the available stock. Type what you see on the shelf.</p>
        <Steps>
          <li>Pick the stockroom. Narrow to a category or search by name.</li>
          <li>Type the quantity on the shelf next to each item you counted: 0 or more. Leave the rest blank; blank items aren&apos;t counted.</li>
          <li>Choose <b>Save 3 counts</b>. The button names how many rows are filled, and every filled row saves, even ones out of view.</li>
        </Steps>
        <p>Each saved row shows &ldquo;Matches&rdquo;, &ldquo;Adjusted −2&rdquo;, &ldquo;Adjusted +3&rdquo; or &ldquo;Waiting for approval&rdquo;. A row with an error shows it, and the others still save. A count is always dated today, except a Year-end count&apos;s.</p>
      </Section>

      <Section id="year-end" title={h("year-end")}>
        <Where>Inventory › Menu › Count, in December and January</Where>
        <Needs>Inventory Create</Needs>
        <p>Each year, both stockrooms get one <b>Year-end count</b>. It counts every active item as of December 31, even when you count on January 2. Count after December&apos;s last movement and before January&apos;s first.</p>
        <Steps>
          <li>On the <b>Year-end count</b> card, choose <b>Start Materials</b> or <b>Start Office</b>. Every active item in that stockroom is listed, blind as usual.</li>
          <li>Type what is on the shelf for every item. <b>Still to count</b> lists the items without a number. Numbers stay on the page only until you send, so send in the same sitting.</li>
          <li>Choose <b>Send the Year-end count</b>. It sends every item at once.</li>
        </Steps>
        <p>Each item&apos;s difference follows the 2% tolerance below. Its adjustment, and an approved one, is dated December 31.</p>
        <p>The count is refused while:</p>
        <ul className="list-disc space-y-1.5 pl-5 marker:text-slate">
          <li>an item has no number. An item added during the count needs one too, so refresh the page.</li>
          <li>a movement in the stockroom is dated after December 31. Change its date or cancel it, then send.</li>
          <li>an item in the stockroom has a count waiting. Have it decided on Waiting counts, then send.</li>
        </ul>
        <p>Once sent, the stockroom&apos;s stock up to December 31 is fixed. A movement dated on or before December 31 can&apos;t be recorded, cancelled or moved, and its quantities and items can&apos;t change. Date it in the new year. Prices, proof and photos can still be fixed.</p>
        <Note>A stockroom has one Year-end count a year, sent in December or in January. Once sent, the card shows who sent it and when.</Note>
      </Section>

      <Section id="opening" title={h("opening")}>
        <p>Before go-live, count both stockrooms in full on the Count screen, before the first real receipt or release. Logbook history isn&apos;t typed in.</p>
        <p>The first count of an item with no movements becomes its <b>Opening balance</b> at once. Its stock card row shows the reason &ldquo;Opening balance&rdquo;.</p>
        <p>Then type its <b>Opening unit cost</b> on the item page, from the item&apos;s last invoice. It counts in the <b>Average unit price</b> like a receipt, so the stock has a value from go-live. You need Inventory Edit.</p>
        <Note>You can change the opening unit cost until the item has a receipt. After that it&apos;s fixed. An item with stock and no cost is marked <b>No unit cost</b> until one is typed.</Note>
      </Section>

      <Section id="tolerance" title={h("tolerance")}>
        <p>A <b>Count difference</b> is what the shelf has more or less than the balance.</p>
        <ul className="list-disc space-y-1.5 pl-5 marker:text-slate">
          <li>Within 2% of the balance, it becomes an adjustment at once, with the reason &ldquo;Count difference&rdquo;.</li>
          <li>Bigger, it waits for approval. The balance stays as recorded until it&apos;s decided.</li>
        </ul>
        <p>The 2% covers every difference applied without approval since the item&apos;s last receipt, release, return, write-off, opening balance or approved count. So repeated counts can&apos;t take stock away 2% at a time.</p>
        <Note>A balance of 0 has no tolerance. Any difference waits.</Note>
      </Section>

      <Section id="waiting" title={h("waiting")}>
        <Where>Inventory › the Waiting counts card</Where>
        <Needs>Inventory Approve</Needs>
        <p>The Procurement Head decides waiting counts. The card says how many are waiting, and the short and over differences in pesos.</p>
        <Steps>
          <li>Open <b>Waiting counts</b>. Each count shows the item, the counted quantity, the available stock, the difference, who counted it and when. A count below half the available stock is marked <b>Large drop</b>.</li>
          <li>Choose <b>Approve</b> to make the adjustment, dated today. A Year-end count&apos;s is dated December 31.</li>
          <li>Or choose <b>Refuse</b> to change nothing. The item can then be counted again.</li>
        </Steps>
        <p>Whoever counted an item can&apos;t decide that count. The page says &ldquo;You counted this. Someone else decides it.&rdquo;</p>
      </Section>

      <Section id="special-cases" title={h("special-cases")}>
        <SpecialCases>
          <li>An item with a count waiting shows &ldquo;Waiting for approval&rdquo; on the Count screen and takes no new count until it&apos;s decided.</li>
          <li>Each item shows the date of its last count, and whether it was refused.</li>
          <li>Archived items aren&apos;t on the Count screen.</li>
          <li>The stock card still shows the balance to anyone with Inventory View. Counts stay blind only on the Count screen.</li>
          <li>A count saved after a movement locks parts of it. See Fixing mistakes.</li>
        </SpecialCases>
      </Section>
    </HelpArticle>
  );
}
