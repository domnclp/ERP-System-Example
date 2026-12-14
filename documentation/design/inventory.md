# Design: Inventory

Part of the [design system](../DESIGN.md).

## Inventory

- The item table's Status column is the one tinted pill in the app (INV-14): In stock green, Low stock amber, Out of stock red.
- Charts are hand-drawn SVG (components.md › Charts).
- Category tags use the chart colours in their saved order (`categoryColour`).

## Count

- Count never shows the stock on record, so people count only what they see (INV-10).
- Your own count is decided by someone else (INV-11).
- The Year-end count can be sent only once every item has a number and none waits.

## Year-end

- A saved Year-end list never changes, and saving closes the year (INV-20, ADR 0008). Its confirm says so.

## Item page

- Delete shows only on Archived items, and only for an item on no movement line and no count (REC-1).
- A unit is locked once a count or a release uses it; a new unit relabels quantities and never converts them.
- A cancel can't be undone and needs a reason. A cancelled row stays, struck through, and counts for nothing.

## Movements

- Filters, dates, search and page are kept in the address and replace the history entry.

## Receive Items

- A field's error never moves the fields beside it (`items-start`).

## Release Items

- A Materials release needs a job order number.
- A quantity above the stock says "Only 12 piece in stock. Lower the quantity."
