# 03: Opening unit cost

**What to build:** Someone with Inventory Edit types a unit cost for an item's opening balance on its item page, taken from the last invoice. It enters the moving weighted average like a receipt, so the item's stock has a value from go-live. It can be changed until the item has a receipt that isn't cancelled; after that it is fixed. An item with stock but no cost is marked so the cost gets typed before the year-end. Spec: `../spec.md` › Opening unit cost, stories 15–19. Brief decision 3.

**Blocked by:** 02

**Status:** done

**Model:** Opus (migration, guard trigger, money logic)

**Docs to update:** `documentation/requirements/inventory.md` (INV-12), `documentation/GO-LIVE.md` (step 9: type the opening unit costs), `documentation/architecture/` database triggers, the Inventory Help page on opening balances, `documentation/requirements/inventory.md` INV-17 (test data)

- [x] The unit cost is stored as the price on the opening balance's own adjustment line. No new table.
- [x] A guard trigger allows a price on an adjustment line only for an opening balance whose item has no receipt that isn't cancelled. Any other adjustment price is refused.
- [x] The item page shows the opening balance's unit cost, with Set or Change for Inventory Edit while allowed. The action validates with zod, translates the database error with `explainDbError` and revalidates.
- [x] The moving weighted average treats an opening balance with a unit cost as a priced line coming in.
- [x] An item with stock above 0 and no average is marked on the item page and the Inventory list.
- [x] pgTAP: price set on an opening balance with no receipt; refused once a receipt exists; refused on a count difference; refused without Inventory Edit.
- [x] Vitest: an opening unit cost then a receipt averages both.
- [x] Test data: opening unit costs on the seeded opening balances, and one item left without a cost.
- [x] typecheck, lint, `npm test`, `npm run test:db`, `npx next build` pass.
