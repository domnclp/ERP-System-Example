# Inventory: should improve

Brief for `/grill-with-docs`. From the inventory audit on 2026-12-05. Nothing here is settled yet. The spec goes in `spec.md` after the grill.

Requirements: `documentation/requirements/inventory.md` (INV-1, INV-5, INV-10) and `documentation/requirements/open-questions.md` (E1).

## 1. Is stockroom stock BIR inventory? (E1, open)

- If yes, we need a full count of both stockrooms every December and a year-end list of balances with their cost.
- Today anyone with Inventory Create counts the items they pick, when they choose (INV-10). There is no December count.
- This needs the tax accountant. Ask before 2026-12-31.

Questions to grill:
- Who asks the tax accountant, and by when?
- If yes: does the go-live opening count (INV-12) stand in for the 2026 year-end count?
- What does the year-end file hold, and in what format?

## 2. Stock value uses the all-time average price (INV-1)

- **Average unit price** is total spent ÷ total quantity over every receipt ever saved, less returns to supplier.
- In a few years, stock value will still be pulled by 2026 prices.
- Accountants usually use a moving weighted average (recomputed on each receipt from what is on hand) or FIFO (first in, first out).
- Decide together with E1. Don't change it before the tax accountant answers.

Questions to grill:
- Which method does the tax accountant accept?
- Do old months' stock values stay as shown, or get worked out again under the new method?
- Does "Needs a look" on Receipts (a line 20% above the average) keep using the same average?

## 3. CSV exports don't escape formulas

- A supplier or item name starting with `=`, `+`, `-` or `@` runs as a formula when the file opens in Excel.
- papaparse 5.7.0 has `escapeFormulae: true` for this.
- Six exports: `src/app/(app)/inventory/receipts/[id]/export/route.ts`, `src/app/(app)/payroll/exports.ts` (two), `src/app/(app)/payroll/reports/export/[file]/route.ts` (two), `src/app/(app)/payroll/reports/thirteenth-month/export/[file]/route.ts`.
- Small fix. It can skip the spec.

Questions to grill:
- Does escaping change a negative amount like "-150.00" in a way the bank or BIR upload refuses? (It adds a leading `'`.) If so, escape text columns only.

## 4. The Inventory screen reads every receipt line ever saved

- `loadReceiptLines` and `loadAveragePrices` in `src/app/(app)/inventory/data.ts`, and `src/app/(app)/inventory/receipts/data.ts`, read the whole ledger to work out averages and last prices.
- Fine for years at today's volume. These pages slow down first.
- A database view of each item's average and last price would fix it.

Questions to grill:
- How many receipt lines a year do we expect?
- Do this now, or with the valuation change in point 2?

## Decisions (grill, 2026-12-06)

All settled by the Super Admin. The spec builds on these.

**Valuation (point 2, E1)**
1. Stockroom stock is BIR inventory: both Office and Materials. E1 is settled.
2. **Average unit price** becomes the moving weighted average (MWA). The term stays.
   - Receipt: new average = (on hand × old average + quantity × unit price) ÷ (on hand + quantity).
   - Release, write-off, count shortage: out at the current average; the average stays.
   - Count gain: in at the current average; the average stays.
   - Return to supplier: out at its receipt's unit price; the average is worked out again from what's left.
3. An opening balance gets a typed unit cost (from the last invoice), by someone with Inventory Edit, while the item has no receipt.
4. Changing or cancelling an old receipt works the averages out again from its date onward.
5. **Needs a look** flags a line more than 20% above the average just before that receipt.

**Year-end (point 1)**

6. **Year-end count**: on the Count screen, every active item in a stockroom; it can't be sent until each has a number. Done after December's last movement and before January's first; counts as of Dec 31. Blind. Differences go through approval as usual (INV-11).
7. **Year-end list**: per stockroom, item, unit, quantity, unit cost (MWA at Dec 31), total cost, with stockroom and grand totals. CSV (BIR soft copy) and PDF with Prepared by and Approved by. Saved once the year-end count is approved; never changes. Inventory Export downloads it.
8. Saving the list closes the year: no movement dated on or before Dec 31 can be added, changed or cancelled; corrections are dated in the new year ([ADR 0008](../../documentation/adr/0008-closed-inventory-year-never-changes.md)). Last ticket.
9. Inventory goes live the first week of January 2027. The first year-end in the system is 2027-12-31. 2026 stays outside it.

**Screens**

10. The **Stock summary** card on the Inventory screen becomes **Inventory value over time**: one line each for Office and Materials, month by month, last 12 months. In stock / Low stock / Out of stock counts go; the Status filter still gives each.
11. The item page gets an **Average unit price** chart above the stock card: a step line over the last 12 months, each receipt's unit price as a dot. No priced receipt, no chart. It replaces INV-13 Price history (deferred).

**CSV exports (point 3)**

12. One escape regex in a shared helper, used by all six exports: a value starting with `=`, `+`, `-`, `@`, tab or return gets escaped unless the whole value is a number (so `-150.00` stays a number). One ticket, no spec, with a unit test on `=SUM(1)`, `-150.00` and `@name`.

**Speed (point 4)**

13. The database read for averages and last prices is built with the MWA change.

**Docs already updated:** E1 settled in `open-questions.md`; **Average unit price**, **Year-end count** and **Year-end list** in `context/inventory.md`; ADR 0008. The INV-1, INV-10 and INV-13 changes and new INV IDs come with the spec.
