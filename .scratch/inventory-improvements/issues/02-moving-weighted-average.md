# 02: Average unit price becomes the moving weighted average

**What to build:** Each item's **Average unit price** is the moving weighted average. A receipt works it out again from the stock on hand. Stock going out, count gains and returns from job leave it as it is. A return to supplier goes out at its receipt's unit price. The Inventory list, the item page, **Total inventory value**, **Waiting counts** and Receipts' **Needs a look** all show the new average. Needs a look compares a line with the average just before its receipt. Spec: `../spec.md` › The moving weighted average, stories 1–14 and 20–21. Brief decisions 2, 4 and 5.

**Blocked by:** None (can start immediately)

**Status:** done

**Model:** Opus (money logic)

**Docs to update:** `documentation/requirements/inventory.md` (INV-1, INV-5, INV-7 where it describes the average), the Inventory Help pages that explain the average (search for INV-1)

- [x] One pure function replaces the all-time average. It takes an item's starting point (none for now) and its movement lines in order (moved on, recorded at, line). It returns the average and balance after each movement.
- [x] Receipt: (on hand × old average + quantity × unit price) ÷ (on hand + quantity). Release, write-off, count shortage, count gain and return from job move the balance and leave the average. Return to supplier takes out its quantity at its receipt's unit price for that item, and the average is worked out from what's left. A cancelled line counts for nothing.
- [x] Balance at 0 clears the average until the next priced line. Stock with no priced line has no average ("—") and adds nothing to the stock value.
- [x] The average isn't rounded; stock value is balance × average, half-up to the centavo, with `Decimal`.
- [x] The Inventory list, item page, Total inventory value and Waiting counts use it. The list and the item page show the same numbers.
- [x] Needs a look flags a receipt line more than 20% above the average just before that receipt. A line with no average before it isn't flagged for price.
- [x] The Receive Items last-price hint is unchanged.
- [x] Vitest:
  - the receipt formula over two prices
  - each kind that leaves the average
  - a return to supplier
  - a cancelled receipt
  - a changed receipt quantity working out later averages again
  - balance to 0 then a new receipt
  - stock with no cost
  - the average just before a receipt
  - the average and balance at a date
  - stock value rounding
- [x] The test data's numbers still make sense on the Inventory screen. Check it in the browser.
- [x] typecheck, lint, `npm test`, `npx next build` pass.
