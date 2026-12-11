# Glossary: inventory

Part of the [glossary](../CONTEXT.md). Equipment kept for repairs and servicing is in [Attendance, requests and maintenance](attendance.md).

**Stockroom**:
A room where stock is kept. There are two, and they never exchange stock. The **Office stockroom** holds office supplies such as paper, tape and ballpens. The **Materials stockroom** holds labor materials such as plastic, tarp and bolts.
_Avoid_: warehouse, storage, location

**Category**:
A group of items in one stockroom, matching one of the old logbooks. The Office stockroom has Office Supplies. The Materials stockroom has Modular (tents), Plastic, Seaming (cutting materials), Printing, Tarp, Bolts, Acrylic and Box.
_Avoid_: type, class, logbook

**Item**:
One kind of thing counted on its own in a stockroom. Each size is its own item: an M10 × 50 mm bolt and an M12 × 50 mm bolt are two items, and so are two box sizes. The size is kept in its own **Size** field, apart from the name. An item is not **Equipment**. A discontinued item is archived at 0 available stock; one never on a movement or a count can be deleted.
_Avoid_: product, SKU, material, stock

**Unit**:
What an item is counted in, such as piece or foot. Each item has one unit. Tarp is counted in feet; boxes and bolts in pieces.
_Avoid_: UOM, measure

**Movement**:
One recorded change to stock in a stockroom, with a line for each item: a receipt, a release, an adjustment, a return to supplier, a write-off or a return from job. Until a count of one of its items, a mistake in it can be changed, or the whole movement cancelled when it should never have been recorded. After that count it is fixed.
_Avoid_: transaction, entry, log

**Cancelled movement**:
A movement recorded by mistake, such as a receipt saved twice. It stays on the stock card, struck through, and counts for nothing.
_Avoid_: voided, deleted, reversed

**Supplier**:
A business the company buys stock from. Suppliers change often, so the Inventory Manager picks a saved one or adds a new one while recording a receipt. A supplier has a name and address as printed on its proof of purchase, and may have a phone number and a contact person.
_Avoid_: vendor, seller, store

**Receipt**:
A movement that brings stock into a stockroom from a supplier, with a photo of its proof of purchase. **Receive Items** is the screen that records one.
_Avoid_: stock in, delivery, incoming

**Unit price**:
What the company paid for one unit of an item on a receipt, VAT included, after any discount.
_Avoid_: cost, rate, amount

**Average unit price**:
An item's moving weighted average: what each unit on hand cost. Each receipt works it out again from the stock on hand and the new stock's unit price. Stock going out, and a count's gain, uses the current average and leaves it as it is. Stock returned to supplier goes out at its receipt's unit price. An opening balance gets a typed unit cost.
_Avoid_: average cost, mean price, MWA

**Stock value**:
An item's available stock × its average unit price: what that stock cost.
_Avoid_: inventory value, worth

**Year-end count**:
A full blind count of every active item in a stockroom, as of December 31. It is done after the year's last movement and before the next year's first.
_Avoid_: annual count, stocktake, physical inventory

**Year-end list**:
Each stockroom's items at December 31, with quantity, unit cost and total cost: the inventory list for BIR. Once saved it never changes, and its year is closed: no movement dated in it can be added, changed or cancelled.
_Avoid_: inventory report, BIR list

**Price history**:
An item's unit prices across its receipts, with the date and supplier of each. It shows the last price from each supplier and the lowest in the past 6 months. Replaced by the item page's Average unit price chart, where each receipt's unit price is a dot.
_Avoid_: price list, cost history

**Reorder level**:
The available stock at which an item should be bought again, set by the Procurement Head. An item at or below it is marked Low stock. An item at 0 is marked Out of stock, with or without a level.
_Avoid_: reorder point, minimum stock, threshold

**Lead time**:
The days between ordering an item and receiving it. Planned; not in the first version.
_Avoid_: delivery time, turnaround

**Purchase order**:
The company's numbered order to a supplier, such as 2026-11-00052: what to buy, how many, the unit cost, and who prepared, requested, funded and approved it. Planned; not in the first version.
_Avoid_: PO, order form, requisition

**Proof of purchase**:
The supplier's document for a receipt: a sales invoice, an official receipt or another receipt. Its photo is required.
_Avoid_: DR, voucher, attachment

**Adjustment**:
A movement that corrects an item's available stock after a count, with the reason "Opening balance" or "Count difference". Only a count makes one.
_Avoid_: correction, edit

**Return to supplier**:
A movement that sends received stock back to its supplier, such as a torn roll of tarp, linked to the receipt it came in on.
_Avoid_: refund, supplier return, RTV

**Write-off**:
A movement that removes stock damaged in a stockroom, such as cracked acrylic or wet boxes, with a reason and a photo. Missing stock is a count difference, not a write-off.
_Avoid_: damage, loss, spoilage

**Return from job**:
A movement that brings unused stock back, linked to the release it went out on. 100 ft of tarp released and 30 ft returned means the job used 70 ft. An Office stockroom release can take one too.
_Avoid_: leftover, return, give-back

**Count**:
A blind tally of an item on the shelf by someone with Inventory Create: they type what they see without seeing the available stock. They pick which items to count, from one item to a whole stockroom.
_Avoid_: stock take, inventory, audit

**Count difference**:
A count that doesn't match the available stock. A difference of 2% of the available stock or less, counting the differences applied without approval since the item last moved, becomes an adjustment at once. A bigger one waits for an admin with Inventory Approve, and the available stock stays as recorded until then.
_Avoid_: variance, discrepancy, shortage

**Opening balance**:
An item's first available stock, from the full blind count of both stockrooms before the system goes live. Logbook history isn't typed in.
_Avoid_: beginning inventory, starting stock, carry-over

**Release**:
A movement that takes stock out of a stockroom, recorded with the employee who took it and its purpose: a job order number for the Materials stockroom, office use for the Office stockroom. **Release Items** is the screen that records one.
_Avoid_: issue, stock out, withdrawal

**Job order number**:
The number of the job order that materials were released for.
_Avoid_: JO, project number, PO number

**Available stock**:
How much of an item a stockroom has now: its receipts and returns from job, minus its releases, returns to supplier and write-offs, plus or minus its adjustments. The system works it out; nobody writes it down.
_Avoid_: stock on hand, balance, running total, quantity

**Stock card**:
An item's movements in date order, with the available stock after each one. It replaces rewriting the logbook every day.
_Avoid_: bin card, ledger, history
