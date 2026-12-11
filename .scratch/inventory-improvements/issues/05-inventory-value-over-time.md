# 05: Inventory value over time card

**What to build:** On the Inventory screen, the **Stock summary** card becomes **Inventory value over time**. It has one line each for Office and Materials, with the stock value at each month's end (this month: today) over the last 12 months, and only months since go-live. Each month's values can be read. In stock, Low stock and Out of stock stay reachable through the list's Status filter. Spec: `../spec.md` › Charts, stories 28–33. Brief decision 10.

**Blocked by:** 02

**Status:** done

**Model:** Sonnet, high effort

**Docs to update:** `documentation/requirements/inventory.md` (INV-1 overview cards), `documentation/DESIGN.md` and its inventory topic file, the Inventory Help page that describes the cards

- [x] A month's value for a stockroom is the sum of each item's balance × its average at that month's end, half-up to the centavo, from the ticket 02 function.
- [x] Months before the first movement aren't shown.
- [x] Hand-drawn SVG, the same style as ticket 04's chart. Each month's two values are readable on hover and keyboard focus, with a text summary for screen readers.
- [x] The Stock summary card is gone; the Status filter still offers each status.
- [x] Vitest: month-end values over a few months with receipts and releases.
- [x] Works at desktop and mobile widths, light and dark. Check it in the browser.
- [x] typecheck, lint, `npm test`, `npx next build` pass.
