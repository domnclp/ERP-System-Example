# Inventory: add when someone asks for it

Brief for `/grill-with-docs`. From the inventory audit on 2026-12-05. Nothing here is settled yet. The spec goes in `spec.md` after the grill.

Requirements: `documentation/requirements/inventory.md` (INV-13, INV-15, INV-18, INV-19, INV-4).

## 1. Downloads (INV-15, deferred 2026-12-03)

- The Inventory Export permission isn't checked anywhere yet. Only the receipt CSV exists, and it uses Inventory View.
- INV-15 planned PDF and CSV for each list: stock card, movements, a job order's kept total per item, a month's total per item.
- The Procurement Head will probably want a month-end stock value for accounting. Nothing shows stock value as of a past date today.

Questions to grill:
- Which files does the Procurement Head or bookkeeper actually ask for each month?
- Is a month-end stock value per item needed, and at which price (see `inventory-improvements` point 2)?
- PDF, CSV or both?

## 2. Inventory on the Dashboard

- Low stock and Out of stock items, and waiting counts, show only on the Inventory screen.

Questions to grill:
- Who opens the Dashboard daily: would the Procurement Head see waiting counts sooner there?
- Low stock list, or just a count with a link?

## 3. Price history (INV-13, deferred 2026-12-03)

- Each item's unit prices by date and supplier, last price per supplier, lowest in 6 months.
- "Needs a look" on Receipts already flags a line 20% above the average.

Questions to grill:
- Does anyone compare suppliers before buying? If not, keep it deferred.

## 4. Leave deferred until the paper process needs them

- Purchase orders (INV-18).
- Unit conversion: buying in rolls, counting in feet (INV-4).
- Client deliveries, tool loans, new categories (INV-19).

Questions to grill:
- Has any of these come up since go-live planning? If not, confirm they stay deferred.
