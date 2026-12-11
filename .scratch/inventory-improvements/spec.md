# Inventory: moving weighted average, year-end count and year-end list

Status: ready-for-agent

Decisions: `brief.md` › Decisions (grill, 2026-12-06). Glossary: `documentation/context/inventory.md`. Decision record: ADR 0008. Requirements: INV-1, INV-5, INV-8, INV-10, INV-11, INV-12, INV-13 in `documentation/requirements/inventory.md`; E1 in `open-questions.md` (settled).

## Problem Statement

Stockroom stock is BIR inventory (E1, settled 2026-12-06). BIR expects each year's inventory at December 31 with its quantity, unit cost and total cost, filed as a soft copy. Today the system can't give that:

- The **Average unit price** is total spent ÷ total quantity over every receipt ever saved. Old prices keep pulling it for years, and it isn't a costing method an accountant uses.
- An **Opening balance** has no cost, so an item never received again has no value.
- Counts happen when someone chooses, item by item. There is no full count at December 31 and no year-end list.
- Nothing stops a movement in a year already filed from changing, so the system and the filed list could disagree.
- CSV exports let a name starting with `=`, `+`, `-` or `@` run as a formula in Excel.
- The Inventory screen reads every receipt line ever saved to work out averages.

## Solution

- The **Average unit price** becomes the moving weighted average. Each receipt works it out again from the stock on hand. The Inventory screen, the item page, Receipts' **Needs a look** and the waiting counts' pesos all use it.
- An opening balance gets a typed unit cost.
- The item page shows how the item's average moved over the last 12 months. The Inventory screen shows the inventory value of each stockroom over the last 12 months, in place of the Stock summary card.
- A **Year-end count** counts every active item in a stockroom as of December 31.
- Once both stockrooms' year-end counts are decided, someone with Inventory Approve saves the **Year-end list**. It downloads as CSV and PDF, never changes, and closes its year (ADR 0008).
- The averages start from the latest saved year-end list, so reads cover about one year of movements.
- Every CSV export escapes text that could run as a formula, and leaves numbers as numbers.

Inventory goes live in the first week of January 2027. The first Year-end count and Year-end list in the system are for 2027-12-31.

## User Stories

**Average unit price (moving weighted average)**

1. As the Procurement Head, I want each item's **Average unit price** to reflect what the stock on hand cost, so that the stock value isn't pulled by prices from years ago.
2. As the Procurement Head, I want a receipt to work out the average again as (stock on hand × old average + quantity received × unit price) ÷ (stock on hand + quantity received), so that a big buy counts for more than a small one.
3. As the Procurement Head, I want a release, a write-off and a count shortage to go out at the current average and leave it as it is, so that using stock doesn't change what the rest cost.
4. As the Procurement Head, I want a count gain to come in at the current average and leave it as it is, so that found stock doesn't change the price.
5. As the Procurement Head, I want a return to supplier to go out at its receipt's unit price, with the average worked out again from what's left, so that returned stock counts as never bought (INV-7).
6. As the Procurement Head, I want a return from job to come back at the current average and leave it as it is, so that a return doesn't change the price.
7. As the Procurement Head, I want a cancelled movement to count for nothing in the average, so that a mistake leaves no trace in the price (INV-9).
8. As the Inventory Manager, I want a change to an old receipt's quantity or price to work the averages out again from its date onward, so that every later stock value stays right.
9. As the Procurement Head, I want the average to show "—" while an item has no stock with a cost, so that a made-up price never shows.
10. As the Procurement Head, I want the average to start again from the next receipt's price when stock drops to 0, so that an empty shelf doesn't carry an old price forward.
11. As anyone with Inventory View, I want the Inventory list's **Average unit price** and **Stock value** columns to use the moving weighted average, so that the list matches the year-end list.
12. As anyone with Inventory View, I want the item page's average unit price and stock value to match the list, so that the two never disagree.
13. As the Procurement Head, I want the **Total inventory value** card to add up stock values at the moving weighted average, so that the total matches the list.
14. As the Procurement Head, I want the **Waiting counts** card to value short and over differences at the moving weighted average, so that the pesos match the rest of the screen.

**Opening unit cost**

15. As someone with Inventory Edit, I want to type a unit cost for an item's opening balance on its item page, so that its stock has a value from go-live.
16. As someone with Inventory Edit, I want to change that unit cost while the item has no receipt, so that I can fix a typo.
17. As someone with Inventory Edit, I want the unit cost to be fixed once the item has a receipt, so that later averages don't shift under me.
18. As the Procurement Head, I want an opening balance with a unit cost to enter the average like a receipt, so that the first real receipt averages with it.
19. As the Procurement Head, I want an opening balance with no unit cost to have no value, and its item to be marked as needing one, so that a missing cost is found before the year-end.

**Needs a look**

20. As the Procurement Head, I want **Needs a look** on Receipts to flag a line more than 20% above the item's average just before that receipt, so that the line's own price doesn't hide a jump.
21. As the Procurement Head, I want a receipt for an item with no average before it to not be flagged for price, so that a first buy isn't flagged.

**Average unit price chart (item page)**

22. As anyone with Inventory View, I want the item page to show a chart of its **Average unit price** over the last 12 months, so that I can see how its cost moved.
23. As anyone with Inventory View, I want the chart to be a step line that changes only at receipts, so that it shows when the price changed.
24. As anyone with Inventory View, I want each receipt's unit price as a dot on the chart, so that I can see which buys pulled the average up or down.
25. As anyone with Inventory View, I want to read a dot's date, supplier and unit price, so that I know which receipt it is.
26. As anyone with Inventory View, I want no chart on an item with no priced receipt, so that an empty chart doesn't take space.
27. As a screen reader user, I want the chart to have a text summary (the first and latest average and the highest and lowest receipt price), so that I get the same information.

**Inventory value over time (Inventory screen)**

28. As the Procurement Head, I want the Stock summary card replaced by **Inventory value over time**, so that I see how much stock the business holds month by month.
29. As the Procurement Head, I want one line each for Office and Materials, so that I can compare the two stockrooms.
30. As the Procurement Head, I want each month's point to be the stock value at that month's end (the current month: today), so that each point is a real balance.
31. As the Procurement Head, I want the chart to cover the last 12 months, and only months since go-live, so that it shows no made-up months.
32. As the Procurement Head, I want to read each month's value for each stockroom, so that I can quote a figure.
33. As anyone with Inventory View, I want to still find In stock, Low stock and Out of stock items through the list's Status filter, so that removing the card loses nothing.

**Year-end count**

34. As someone with Inventory Create, I want to start a **Year-end count** of a stockroom on the Count screen in December or January, so that the count is ready for the year-end.
35. As someone with Inventory Create, I want the Year-end count to list every active item in the stockroom, so that nothing is left out.
36. As someone with Inventory Create, I want the count to stay blind, so that I count what is on the shelf.
37. As someone with Inventory Create, I want to be told which items still need a number, and to be unable to send the count until each has one, so that the count is full.
38. As someone with Inventory Create, I want the Year-end count to count as of December 31 of the year that's ending, so that it matches the year-end even when counted on January 2.
39. As someone with Inventory Create, I want the Year-end count refused while a movement in that stockroom is dated after December 31, so that the count can't include January's stock.
40. As someone with Inventory Create, I want the Year-end count refused while any item in the stockroom has a count waiting, so that two counts don't race.
41. As the Procurement Head, I want Year-end count differences to go through approval like any count (INV-11), so that big differences are checked.
42. As the Procurement Head, I want an item's Year-end count to fix its movements up to December 31, like any count (INV-9), so that the counted stock can't change afterwards.
43. As someone with Inventory Create, I want an item added during the count to be included, so that a new item isn't missed.
44. As someone with Inventory Create, I want only one Year-end count per stockroom per year, so that the year has one answer.

**Year-end list**

45. As the Procurement Head, I want to see whether each stockroom's Year-end count is done, waiting or not started, so that I know what's left before the list.
46. As the Procurement Head with Inventory Approve, I want to **Save the year-end list** only when both stockrooms' Year-end counts are sent and none of their differences is waiting, so that the list holds counted stock.
47. As the Procurement Head, I want a confirm before saving that says the year will be closed, so that I don't close it by accident.
48. As the Procurement Head, I want the list to hold, for each stockroom, each item with stock at December 31: item, unit, quantity, unit cost (the average at December 31) and total cost, so that it matches BIR's inventory list.
49. As the Procurement Head, I want a total for each stockroom and a grand total, so that I can check the figure against the books.
50. As the Procurement Head, I want items at 0 and items with no unit cost listed separately as a warning before saving, so that I can type a missing cost first.
51. As someone with Inventory Export, I want to download the list as CSV, so that I can file the soft copy with BIR.
52. As someone with Inventory Export, I want to download the list as PDF with Prepared by (who saved it) and Approved by, so that I have a signed paper copy.
53. As the Procurement Head, I want the saved list to never change, so that what was filed stays true.
54. As anyone with Inventory View, I want to see each saved list by year, so that I can find last year's.
55. As the Super Admin, I want the database to refuse any change to a saved list, so that no screen or script can alter it.

**Closed year**

56. As the Procurement Head, I want saving the list to close its year, so that no movement dated on or before December 31 can be added, changed or cancelled (ADR 0008).
57. As the Inventory Manager, I want a clear message when I try to record or change a movement in a closed year, saying to date the correction in the new year, so that I know what to do.
58. As the Inventory Manager, I want Change and Cancel hidden on stock card rows in a closed year, so that I'm not offered what will fail.
59. As the Procurement Head, I want the averages in the new year to start from the saved list's quantity and unit cost, so that the new year carries on from what was filed.
60. As the Super Admin, I want the database to enforce the closed year, so that no screen or script can reopen it.

**CSV exports**

61. As the Procurement Head, I want a supplier or item name starting with `=`, `+`, `-`, `@`, tab or return to open as text in Excel, so that a file can't run a formula.
62. As the payroll officer, I want an amount like `-150.00` to stay a number in Excel, so that totals still add up.
63. As the developer, I want every CSV export, the year-end list's included, to use one escape helper, so that a new export can't miss it.

**Speed**

64. As anyone with Inventory View, I want the Inventory screen, item pages and Receipts to read only the movements since the latest saved year-end list, so that they stay fast for years.

## Implementation Decisions

**The moving weighted average (one pure module)**

- A pure function in the inventory logic module replaces `averageUnitPrices`. It takes an item's starting point (quantity and unit cost from the latest saved year-end list, or nothing) and the item's movement lines since then, in order (moved on, then recorded at, then line). It returns the **Average unit price** after each movement and the running balance.
- Rules, from the brief's decision 2: a priced line coming in (receipt, or an opening balance with a unit cost) works the average out again. A return to supplier takes out its quantity at its receipt's unit price for that item and works the average out from what's left. Every other line (release, write-off, adjustment, return from job, a cancelled line of any kind) moves the balance and leaves the average.
- When the balance reaches 0, there's no average until the next priced line. When the balance is above 0 with no priced line yet, the average is "—" and the stock adds nothing to the stock value.
- Averages aren't rounded. Stock value is balance × average, rounded half-up to the centavo with `Decimal` (`lib/money.ts`), as today.
- The callers read their answers from this one function: the current average (list, item page, Total inventory value, Waiting counts), the average just before each receipt (Needs a look), the average and balance at a date (Year-end list at December 31, month ends for the value chart), and the series for the item chart.
- `lastUnitPrices` stays for the Receive Items hint.

**Opening unit cost**

- The unit cost is stored as the price (line total) on the opening balance's own adjustment line. No new table.
- Someone with Inventory Edit sets or changes it on the item page. The database allows a line total on an adjustment line only when it's an opening balance and the item has no receipt that isn't cancelled. A guard trigger enforces this.
- The item page shows the opening unit cost with the opening balance and marks an item that has stock but no cost.

**Year-end count**

- It's built on the existing counts (INV-10, INV-11), with a mark that the count is a year-end count for a stockroom and year. One per stockroom per year.
- Its counted date is December 31 of that year. It can be started in December of that year or January of the next.
- The database refuses to send it when: an active item in the stockroom has no number; a movement in the stockroom is dated after December 31 of that year; or any item in the stockroom has a count waiting.
- Differences follow the existing 2% window and approval. Each counted item's movements up to December 31 are fixed by the existing count lock.

**Year-end list and closed year**

- There's a new year-end list record (year, saved by, saved at, approved by) and its lines (stockroom, item, unit, quantity, unit cost, total cost). The lines are copied from the moving weighted average at saving, so the list never depends on later reads.
- Saving needs Inventory Approve and both stockrooms' Year-end counts sent with nothing waiting. Saving runs as one database function, so the checks and the copy are one transaction.
- The new tables get RLS with `has_permission('inventory', …)`: View to read, Approve to save. Delete and update are revoked, and a guard trigger refuses any change, matching how saved payslips work.
- The closed year: a guard trigger on movements and movement lines refuses an insert, update or cancel whose moved-on date is on or before a saved list's December 31, with a known error that says to date the correction in the new year. Server Actions translate it through `explainDbError`.
- `rowActions` treats a row in a closed year as locked.
- Reads: the loaders read the latest saved list's lines as each item's starting point and only movement lines dated after it. Until a list is saved, they read every line, which is at most about one year.
- Downloads: the CSV uses the shared escape helper. The PDF uses `@react-pdf/renderer` with the existing report header and Prepared by / Approved by, like the payroll reports. Both need Inventory Export.
- Where the list lives: a Year-end page under the Inventory Menu, showing each stockroom's Year-end count state, the warnings (story 50), **Save the year-end list**, and the saved lists by year.

**Charts**

- Both charts are hand-drawn SVG in the style of the payroll totals charts. No chart library.
- Item page: **Average unit price** step line over the last 12 months, receipt prices as dots, above the stock card, with a text summary for screen readers.
- Inventory screen: **Inventory value over time** replaces the **Stock summary** card. One line per stockroom, month ends over the last 12 months since go-live, with each month's values readable.

**CSV escaping**

- One pure helper wraps `Papa.unparse` with `escapeFormulae` set to a regex. A value starting with `=`, `+`, `-`, `@`, tab or return is escaped unless the whole value is a plain number.
- All six existing exports and the year-end list CSV use it.

**Docs in the same change**

- `requirements/inventory.md`:
  - INV-1: the moving weighted average and the value chart.
  - INV-5: Needs a look uses the average before the receipt.
  - INV-8: the item chart.
  - INV-10: the Year-end count.
  - INV-12: the opening unit cost.
  - INV-13: replaced by the item chart.
  - A new **INV-20 Year-end list** with the closed year.
- `context/inventory.md`: Price history replaced by the chart.
- `ARCHITECTURE.md` database tables and triggers.
- `DESIGN.md` for the charts.
- The Inventory Help pages that explain these rules.
- `GO-LIVE.md` step 9: type the opening unit costs.
- The test data (INV-17): opening unit costs and a saved year-end list for a past year.

## Testing Decisions

- A good test checks what a user would see: given these movements, this average, value or list. It doesn't check how the code gets there.
- **Seam 1, the moving weighted average** (Vitest, beside the inventory logic, like the current `inventory.test.ts` cases for `averageUnitPrices`). It covers:
  - the receipt formula with two receipts at different prices
  - a release, write-off and count shortage leaving the average
  - a count gain and a return from job leaving it
  - a return to supplier at its receipt's price
  - a cancelled receipt counting for nothing
  - a changed receipt quantity working out the later averages again
  - balance to 0, then a new receipt
  - stock with no cost
  - an opening unit cost
  - starting from a saved list's quantity and cost
  - the average just before a receipt (Needs a look)
  - the average and balance at December 31 and at month ends
  - rounding of stock value half-up to the centavo
- **Seam 2, database guard rules** (pgTAP, like the existing inventory count and cancel tests):
  - an opening unit cost is refused once the item has a receipt
  - a Year-end count is refused with a missing item, a movement after December 31 or a count waiting
  - saving the list is refused without Approve or with a count waiting
  - a saved list's lines can't be changed or deleted
  - a movement dated in a closed year is refused on insert, change and cancel
  - RLS on the new tables
- **Seam 3, CSV escaping** (Vitest): `=SUM(1)`, `+1`, `@name` and a leading tab are escaped; `-150.00`, `150` and `0.5` stay numbers; ordinary text is unchanged.
- The charts and screens are checked in the browser in Verify, not by unit tests.

## Out of Scope

- The cost of each release (cost of materials per job).
- A 2026 year-end. Inventory isn't live, so 2026 stays outside the system.
- FIFO or any other costing method.
- A separate Price history page (INV-13 is replaced by the item chart).
- Reopening a closed year. There's no screen or script for it.
- A BIR template beyond the CSV and PDF described here.
- Purchase orders (INV-18) and Movements downloads (INV-15).

## Further Notes

- Tickets should follow the seams. In order:
  1. The CSV escape helper. It stands alone and can go first.
  2. The moving weighted average and its callers.
  3. The opening unit cost.
  4. The two charts.
  5. The Year-end count.
  6. The Year-end list and closed year, last, as decided.
- Money logic, migrations and RLS: tickets 2, 3, 5 and 6 need Opus.
- The year-end list's warnings (story 50) and the Year-end page's place in the Inventory Menu were decided while writing this spec, not in the grill. Check them at `/to-tickets`.
