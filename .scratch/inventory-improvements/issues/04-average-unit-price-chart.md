# 04: Average unit price chart on the item page

**What to build:** The item page shows how its **Average unit price** moved over the last 12 months, above the stock card. It is a step line that changes only at receipts, and each receipt's unit price is a dot whose date, supplier and price can be read. An item with no priced receipt shows no chart. It replaces the deferred Price history (INV-13). Spec: `../spec.md` › Charts, stories 22–27. Brief decision 11.

**Blocked by:** 02

**Status:** done

**Model:** Sonnet, high effort

**Docs to update:** `documentation/requirements/inventory.md` (INV-8 the chart, INV-13 replaced), `documentation/context/inventory.md` (Price history), `documentation/DESIGN.md` and its inventory or components topic file (the chart)

- [x] Hand-drawn SVG in the style of the payroll totals charts. No chart library.
- [x] The step line uses the moving weighted average series from ticket 02 over the last 12 months in Manila time.
- [x] Each receipt in range is a dot. Hover and keyboard focus show its date, supplier and unit price.
- [x] A text summary for screen readers gives the first and latest average and the highest and lowest receipt price.
- [x] No chart when the item has no priced receipt.
- [x] Works at desktop and mobile widths, and in light and dark themes. Check it in the browser.
- [x] typecheck, lint, `npm test`, `npx next build` pass.
