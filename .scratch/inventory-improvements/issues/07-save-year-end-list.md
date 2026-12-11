# 07: Save the Year-end list

**What to build:** A Year-end page in the Inventory Menu shows each stockroom's Year-end count as not started, waiting or done. When both are done with nothing waiting, someone with Inventory Approve sees the list with its warnings (items at 0, items with stock and no unit cost) and saves it after a confirm that says the year will close. The saved list holds, for each stockroom, each item with stock at December 31: item, unit, quantity, unit cost (average at December 31) and total cost, with stockroom and grand totals. It never changes. Anyone with Inventory View sees the saved lists by year. Anyone with Inventory Export downloads one as CSV or as PDF with Prepared by and Approved by. Spec: `../spec.md` › Year-end list, stories 45–55. Brief decision 7.

**Blocked by:** 01, 02, 06

**Status:** done

**Model:** Opus (migration, RLS, money logic)

**Docs to update:** `documentation/requirements/inventory.md` (new INV-20 Year-end list; the REQUIREMENTS index), `documentation/architecture/` tables, RLS and triggers, `documentation/DESIGN.md` and its reports or inventory topic file (page and PDF), a new Inventory Help page for the year-end, `documentation/requirements/inventory.md` INV-17 (test data)

- [x] New tables for the list and its lines, with RLS on `has_permission('inventory', …)`: View to read, Approve to save. Delete and update are revoked, and a guard trigger refuses any change.
- [x] Saving is one database function: it checks Approve and both Year-end counts with nothing waiting, then copies each line from the moving weighted average at December 31.
- [x] The Year-end page shows count states, warnings, **Save the year-end list** with a confirm, and saved lists by year.
- [x] CSV through the ticket 01 helper; PDF with the report header and Prepared by (who saved) and Approved by. Both need Inventory Export.
- [x] pgTAP: save refused without Approve, with a count missing or waiting; a saved line can't be changed or deleted; a second list for the same year refused; RLS.
- [x] Vitest: list lines and totals from a set of movements at December 31.
- [x] Test data: a saved year-end list for a past year.
- [x] Check the page, CSV and PDF in the browser.
- [x] typecheck, lint, `npm test`, `npm run test:db`, `npx next build` pass.

## Notes (2026-12-06, after the audit)

- The page sends the lines it showed, so the saved list is the one the approver saw.
- The page, CSV and PDF show the unit cost to 4 decimals, so quantity × unit cost reads as the total.
