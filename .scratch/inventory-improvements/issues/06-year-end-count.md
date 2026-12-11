# 06: Year-end count

**What to build:** Someone with Inventory Create starts a **Year-end count** of a stockroom on the Count screen in December, or January of the next year. It lists every active item in the stockroom, stays blind, and counts as of December 31 of the year that's ending. It can't be sent until every item has a number. It's refused while a movement in that stockroom is dated after December 31 or while any item has a count waiting. Differences go through approval as usual (INV-11), and each counted item is fixed up to December 31 by the existing count lock. There is one per stockroom per year. Spec: `../spec.md` › Year-end count, stories 34–44. Brief decision 6.

**Blocked by:** None (can start immediately)

**Status:** done

**Model:** Opus (migration, guard rules)

**Docs to update:** `documentation/requirements/inventory.md` (INV-10, INV-11 if approval wording changes), `documentation/architecture/` tables and triggers, the Inventory Help page on counts

- [x] Counts can be marked as a stockroom's Year-end count for a year, dated December 31 of that year. One per stockroom per year.
- [x] The Count screen offers it in December and January, listing every active item in the stockroom, with the items still missing a number shown.
- [x] The database refuses to send it when an active item has no number, when a movement in the stockroom is dated after December 31, or when an item in the stockroom has a count waiting. Each refusal has a known error that says what to do next.
- [x] Differences follow the 2% window and approval. The count lock fixes each item's movements up to December 31.
- [x] pgTAP: each refusal; a second Year-end count for the same stockroom and year refused; RLS for Inventory Create.
- [x] Check the Count screen in the browser.
- [x] typecheck, lint, `npm test`, `npm run test:db`, `npx next build` pass.

## Notes (2026-12-06, after the audit)

- A sent Year-end count now fixes its stockroom's stock up to Dec 31 until the list is saved: trigger `inventory_counted_year` in `20261206125450_inventory_counted_year.sql`. Before, a movement recorded after the count but dated Dec 30 changed the list's quantity.
- The database sends it only in December (this year) or January (last year), reading today from `inventory_today()`, which the tests replace.
