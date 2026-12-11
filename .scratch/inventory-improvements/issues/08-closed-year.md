# 08: Closed year

**What to build:** Saving a Year-end list closes its year (ADR 0008). No movement dated on or before its December 31 can be added, changed or cancelled. The message says to date the correction in the new year. Change and Cancel are hidden on stock card rows in a closed year. The averages start from the latest saved list's quantity and unit cost, and the Inventory screen, item pages and Receipts read only movements dated after it, so they stay fast for years. Spec: `../spec.md` › Year-end list and closed year, stories 56–60 and 64. Brief decisions 8 and 13.

**Blocked by:** 07

**Status:** done

**Model:** Opus (guard triggers, money logic)

**Docs to update:** `documentation/requirements/inventory.md` (INV-9, INV-20 closed year), `documentation/architecture/` triggers and reads, the Inventory Help page for the year-end and for changing a movement

- [x] A guard trigger on movements and movement lines refuses an insert, change or cancel dated on or before a saved list's December 31. Its known error says to date the correction in the new year, through `explainDbError`.
- [x] Row actions treat a row in a closed year as locked; Change and Cancel are hidden.
- [x] The loaders start each item from the latest saved list's quantity and unit cost and read only movement lines dated after it. Before any list is saved, they read every line.
- [x] The numbers on the Inventory list, item page and Receipts are the same with and without the starting point.
- [x] pgTAP: insert, change and cancel refused in a closed year; allowed on January 1 of the next year.
- [x] Vitest: starting from a saved list's quantity and cost gives the same average as replaying the whole history.
- [x] typecheck, lint, `npm test`, `npm run test:db`, `npx next build` pass.

## Notes (2026-12-06)

- The closed-year guard is `inventory_closed_year` in `20261206121205_inventory_closed_year.sql`, on movements (insert, update) and lines (insert, update, delete). Its 23514 message passes through `explainDbError` as is, so no `KNOWN_ERRORS` entry was needed.
- The starting point is a `Year-end list` line that the loader adds for each list line, so `averageAt` and every caller work unchanged. `inventory_average_at` starts from the same list.
- `loadAverageRows` starts from the latest list **before the value chart's 12 months**, not simply the latest, so the chart's month ends before the newest list stay right. That's at most about two years of lines.
- The item page keeps reading its whole stock card (one item's lines), so its average comes from a full replay, which gives the same answer.
- Test data: a 2025-12-15 receipt now backs the fake 2025 list, and the list runs before reorder levels and counts.
- After the audit: an item at 0 on the list's Dec 31 now gets a 0 `Year-end list` line, so an older receipt line read for a return only prices it. Receipts says when older receipts aren't checked for price. Receive Items' hint and the suppliers tab read two views, `inventory_last_prices` and `inventory_supplier_totals`, instead of every receipt line.
