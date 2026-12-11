# Inventory

INV-* (inventory).

Status: **Settled** (agreed), **Built** (settled and in the code), **Open** (needs an answer), **Deferred** (agreed to decide later). Terms in **bold** are defined in [CONTEXT.md](../CONTEXT.md). [Back to the index](../REQUIREMENTS.md).

Find a requirement by its ID: each has its own heading below.

The second module (SYS-2). Work starts 2026-11-12 (Super Admin).

| ID | Topic | Status |
|---|---|---|
| INV-1 | Inventory screen | Built 2026-11-12; Inventory value over time 2026-12-06 |
| INV-2 | Movements, not rewritten lists | Built 2026-11-27 |
| INV-3 | Stockrooms and categories | Built 2026-11-27 |
| INV-4 | Items | Built 2026-11-27; editing, archiving and deleting 2026-12-06 |
| INV-5 | Receipts | Built 2026-11-27; Receipts page 2026-12-05 |
| INV-6 | Releases | Built 2026-11-27 |
| INV-7 | Returns and write-offs | Returns and write-offs built 2026-12-04 |
| INV-8 | Stock card | Built 2026-12-04; Average unit price chart 2026-12-06 |
| INV-9 | Changing a movement | Receipts and cancel built 2026-12-05; releases, returns and write-offs, a line's item and removing a line 2026-12-06 |
| INV-10 | Counts | Built 2026-12-04; Year-end count 2026-12-06 |
| INV-11 | Count differences | Built 2026-12-04 |
| INV-12 | Opening balances | Built 2026-12-04 |
| INV-13 | Price history | Replaced 2026-12-06 by the Average unit price chart (INV-8) |
| INV-14 | Reorder levels | Built 2026-12-04 |
| INV-15 | Movements, and downloads | Movements built 2026-12-05; downloads deferred |
| INV-16 | Access | Settled 2026-11-27 |
| INV-17 | Test data | Built 2026-11-27 |
| INV-18 | Purchase orders | Deferred 2026-11-27 |
| INV-19 | Client deliveries, tool loans, new categories | Deferred 2026-11-27 |
| INV-20 | Year-end list | Built 2026-12-06, with the closed year |

## INV-1: Inventory screen

**Status:** Built 2026-11-12

- An **Inventory** screen (`/inventory`) in the sidebar between Dashboard and Payroll, shown to anyone with Inventory View.
- It lists the active items by stockroom and category with each available stock, searched by name (INV-3, INV-4).
- Each item shows its **Average unit price**, the moving weighted average (changed 2026-12-06). Its lines are taken in order: date, then when they were recorded.
  - A priced receipt works it out again: (stock on hand × old average + quantity × unit price) ÷ (stock on hand + quantity). With no average before it, the average is the receipt's unit price.
  - A release, write-off, count shortage, count gain, return from job and unpriced receipt move the stock and leave the average.
  - A return to supplier takes out its quantity at its receipt's unit price for the item, and the average is worked out from what's left (INV-7). It never goes below 0.
  - An opening balance with a unit cost counts as a priced receipt (INV-12).
  - At 0 stock there's no average until the next priced receipt. Stock with no priced line shows "—" and is marked **No unit cost** (INV-12).
  - A change to an old receipt works the later averages out again. The average isn't rounded.
- Each item shows its **Stock value**: available stock × average unit price, rounded half-up to the centavo. The table adds up the stock value of the items in view; items with no average add nothing. Anyone with Inventory View sees prices.
- An item is marked **Low stock** or **Out of stock** in the item list's Status column (others show **In stock**), and on the item page beside its available stock (INV-14), and a Status filter shows only the **In stock**, **Low stock** or **Out of stock** items. Archived items stay off the list, the totals and the three cards; they are on **Archived items** in the Menu (INV-4, 2026-12-06). Out of stock is red. The list shows 15 items a page, with the total stock value of every shown item under it. Added 2026-12-04; Status filter and pages 2026-12-04.
- Above the list, three cards: **Total inventory value** (the stock value of the Office and Materials stockrooms and their total), **Inventory value over time** and **Waiting counts** (INV-11). Added 2026-12-04.
- **Inventory value over time** replaced the **Stock summary** card on 2026-12-06. It draws one line each for Office and Materials: the stockroom's stock value at each month's end, and today for this month. A month's value is each item's balance × its **Average unit price** at that month's end, half-up to the centavo, added up. Archived items count in the months they had stock. It covers the last 12 months and starts at the month of the first movement, so no month before go-live shows. Each month's two values can be read, and screen readers get a summary. The Status filter still gives the In stock, Low stock and Out of stock items.
- Each item's name opens its item page (`/inventory/items/<id>`): its name and size, category, stockroom, unit, available stock, average unit price and stock value, the same numbers as the list, its mark and reorder level (INV-14), then its **Stock card** (INV-8). The reorder level, and with Inventory Edit the item itself (INV-4), can be changed there. Added 2026-12-04.
- The old screen's archived items, counts, returns, adjustments and reports were removed on 2026-12-03 (INV-7 to INV-15). Counts came back on 2026-12-04: with Inventory Create, **Count** in the Inventory screen's Menu opens the Count screen (INV-10). **Movements** in the Menu opens every item's movements by month (INV-15, 2026-12-05).
- Inventory has its own permissions (View, Create, Edit, Delete, Approve, Export), already listed on the Roles page; the starter Admin role has none of them.
- A cancelled movement (INV-9) counts for nothing in the available stock, the average unit price, the stock value and the cards. Added 2026-12-05.

## INV-2: Movements, not rewritten lists

**Status:** Built 2026-11-27

- Inventory replaces the paper logbooks.
- Each **Movement** is recorded once. The system works out each item's **Available stock**; nobody rewrites a list.

## INV-3: Stockrooms and categories

**Status:** Built 2026-11-27

- Two **Stockrooms** that never exchange stock.
- The **Office stockroom** has one **Category**: Office Supplies.
- The **Materials stockroom** has Modular (tents), Plastic, Seaming (cutting materials), Printing, Tarp, Bolts, Acrylic and Box.

## INV-4: Items

**Status:** Built 2026-11-27. Editing, archiving and deleting built 2026-12-06.

- Each **Item** belongs to one category and has one **Unit**, such as piece or foot. Each size is its own item.
- An item's **Size** is its own field, such as A4, Long or 3 mm, so "Bond paper" in A4 and Long sit side by side. Size is optional. The same name and size can't be saved twice. Where one label is needed (pickers, messages, PDFs), the size follows the name: "Bond paper A4".
- Inventory Create can add an item while recording a receipt. Name, category and unit are required; size is optional. Similar names already saved show first.
- With Inventory Edit, **Edit** on the item page fixes the name, size, unit (a preset or typed) and category. Added 2026-12-06.
  - The name, size and a category in the same stockroom change any time. A name and size another item has is refused, naming the clash.
  - The unit, or a category in the other stockroom, changes only until the item's first count that wasn't refused, and while it has no release that isn't cancelled. The form shows them locked with the reason.
  - A unit change relabels the quantities and never converts them. The form says so.
  - The new name shows everywhere the item appears, old movements included. Item edits keep no change log (REC-4).
- With Inventory Archive, **Archive** and **Restore** on the item page, and **Restore** and **Delete** on **Archived items** (in Inventory's Menu), each after a confirm (REC-1). Added 2026-12-06; Delete moved to Archived items 2026-12-06.
  - An item is archived only at 0 available stock with no count waiting, so no stock value leaves the totals. A refusal says which. An archived item stays at 0: a return from job, a cancel or a change that would put stock back on it is refused until it is restored.
  - An archived item leaves the item list, the pickers and Count. Its page and stock card stay readable, marked **Archived**, with no Edit, Write off, Return, Change or Cancel. **Archived items**, in Inventory's Menu, lists it with the date it was archived (INV-1).
  - **Restore** puts it back everywhere.
  - An item on no movement line (cancelled ones included) and no count can be deleted. **Delete** shows only on **Archived items**, beside the item's Restore, while it is unused. An active item is archived first. A change-log mention doesn't count: the log keeps the old item's name and size as text.
- Unit conversion (buying in rolls, counting in feet) is deferred.

## INV-5: Receipts

**Status:** Built 2026-11-27. The Receipts page replaced Suppliers 2026-12-05.

- A **Receipt** records the **Supplier**, picked from a searchable list or added on the spot.
- A supplier has a name and address, as printed on its proof of purchase, and may have a phone number and a contact person. Address is up to 200 characters, phone number up to 40 and contact person up to 120.
- A new supplier needs its address. A saved supplier with no address, saved before 2026-12-04, needs one on its next receipt, and it is filled in.
- A phone number or contact person given on a receipt fills only an empty field. A receipt never changes a supplier's filled details, and a filled address can't be cleared.
- It records the **Proof of purchase**: its kind (sales invoice, official receipt or other receipt), its number and a required photo.
- It records who received the stock, picked from Employees.
- It records who delivered it: one of our riders, picked from Employees, or an outside delivery by name, such as the supplier's truck or Lalamove. Never both. Receipts saved before 2026-11-28 have none.
- Each line has an item, the quantity in the item's unit, and a price: VAT included, after any discount, before EWT. The price is for the whole line or for each unit. A price for each unit is multiplied by the quantity, rounded half-up to the centavo, and saved as the line total.
- The system works out the **Unit price** as line total ÷ quantity.
- One receipt can hold items from both stockrooms.
- The date is today in Manila unless changed, and can't be after today.
- Quantities take up to 2 decimals.
- An archived supplier can't be picked until it is restored.
- **Receipts** (`/inventory/receipts`, in the Inventory screen's Menu, Inventory View) lists every receipt, one row each, newest first: date, supplier, proof of purchase kind and number, items ("Tarp white 6 ft and 1 more", with "Returned some" when a return to supplier is linked to it), total, received by, and **View** and **Export**. It replaces Suppliers (settled 2026-12-05); old Suppliers links open Receipts.
- A cancelled receipt (INV-9) stays listed, its items and total struck through, marked **Cancelled**. It counts for nothing: not in the total spent under the list, **Spent** or the spend it is compared with, **Top suppliers**, **Needs a look**, the supplier card or the suppliers tab. A cancelled return to supplier isn't listed on its receipt.
- It shows this month in Manila unless another is picked. Picking a supplier shows its receipts over all months instead, under a card with its address, phone number, contact person, receipts, total spent and last receipt date. The search finds a supplier, item, proof of purchase number or receiver, in any case. It shows 15 receipts a page, with the total spent of every shown receipt. The month or supplier, search, **Needs a look** and page stay in the address.
- **View** shows the whole receipt: what needs a look, each line with its quantity, unit price and total, the returns to supplier linked to it, the receipt total and its proof photo. A changed receipt also lists what changed: field (with the line's item), old, new, who and when. With Inventory Edit, **Change** opens the receipt's Change form and **Cancel** asks for a reason and a confirm, as on the stock card, each only while allowed (INV-9). A cancelled receipt shows "Cancelled", the reason, who and when, and offers neither. **Export** downloads its lines as CSV with Inventory View (settled 2026-12-05), named like `receipt-2026-11-26-SI-345678.csv`; a cancelled receipt's file adds a Cancelled column with when, who and why.
- A month shows three cards. **Spent**: the month's receipts, their total, and the spend it is compared with. A past month is compared with the whole month before; this month with the same days of last month, so a month in progress doesn't look like a drop (settled 2026-12-05). **Top suppliers**: the three with the most spend that month, with their receipt counts. **Needs a look**: the receipts with no proof photo, a supplier with no address, or a line more than 20% above its item's **Average unit price** just before that receipt (INV-1, settled 2026-12-05; changed 2026-12-06). A line with no average before it isn't flagged for price. Receipts dated on or before the Year-end list the averages start from (INV-20) aren't checked for price, and the list says so. **Show** lists only those receipts, and each says why.
- A tab lists the suppliers, active or archived, with search: name, address (with "No address" when one is missing), receipts, total spent and last receipt over all months. Each opens Receipts for that supplier. Inventory Edit archives a supplier there, after a confirm, and restores an archived one.
- **Receive Items** on the Inventory screen records a receipt on one page: items (item, quantity, price, more items), then delivery (supplier, with its address, phone number and contact person for a new supplier or a saved one with no address; date, delivered by, received by), then proof of purchase (kind, number, upload).
- A saved item's category and unit fill in on their own and can't be changed here. Its last unit price, from its newest receipt that isn't cancelled, shows as a hint in the price field; it isn't filled in. A new item's unit is picked from a preset list (piece, box, ream, roll, foot and more) or typed.
- The proof number is typed. Reading it from an uploaded PDF, or scanning a barcode with a phone camera, is deferred.

## INV-6: Releases

**Status:** Built 2026-11-27

- A **Release** records the employee who took the stock and the quantity of each item.
- A Materials stockroom release needs a **Job order number**. An Office stockroom release is office use.
- A photo of a signed slip is optional.
- A release takes items from one stockroom. Its date is today in Manila unless changed, and can't be after today.
- A release can't take more than the available stock. The refusal names the item and its available stock. No approval is needed.
- A backdated release can't take stock that hadn't arrived by its date: no balance on the stock card goes below 0.
- **Release Items** on the Inventory screen records a release on one page: the stockroom and items (item, quantity, more items), then release details (date, taken by, job order number for Materials), then the optional signed slip. Only saved items in the chosen stockroom can be picked; each line shows the available stock and what is left after it.

## INV-7: Returns and write-offs

**Status:** Settled 2026-12-04. The stock card shows returns and write-offs (built 2026-12-04, INV-8), and its **Return** button and the return form are built (2026-12-04), and so is the write-off form (2026-12-04). First built 2026-11-27; its screens were removed on 2026-12-03. The database still holds it.

- A **Return to supplier** sends stock back and is linked to its receipt. It can't send back more of an item than that receipt brought in, less earlier returns, or take a balance below 0.
- A **Write-off** removes stock damaged in the stockroom, with a reason (up to 200 characters) and a required photo. It can't take a balance below 0. It needs no approval.
- A **Return from job** brings unused stock back and is linked to its release. It can't bring back more of an item than that release still has out. A release from the Office stockroom can take returns too; its rows say "Office use". The release's employee stands for who brought it back.
- With Inventory Create, a receipt or release row on the stock card that still has stock to return offers **Return**. The return lists every item on that receipt or release, with the clicked item filled in, so one return covers one trip.
- With Inventory Create, the item page offers **Write off** for that item.
- A return or write-off is dated today unless changed. A return can't be dated before its receipt or release. Neither can be dated after today or leave any balance on the stock card below 0. A return's reason and photo are optional.
- A receipt's or release's quantity can't be changed below what already came back.
- A receipt or release with a return that isn't cancelled can't be cancelled: cancel the return first. A cancelled return takes nothing back. Nothing comes back on a cancelled receipt or release, so its row offers no **Return** (INV-9, 2026-12-05).
- Stock returned to supplier goes out at its receipt's unit price, and the **Average unit price** is worked out from what's left (INV-1). A supplier usually replaces it for free and sometimes refunds it. A free replacement is recorded as a new receipt at the original unit price, with "Other receipt" as its proof of purchase and a photo of the document that came with it. A refund needs nothing more.

## INV-8: Stock card

**Status:** Built 2026-12-04. Change and the Changed mark added 2026-12-05, Cancel and cancelled rows 2026-12-05 (INV-9). The Average unit price chart added 2026-12-06. First built 2026-11-27; its screen was removed on 2026-12-03.

- Above the stock card, the item page charts its **Average unit price** over the last 12 months, from the same day a year before today in Manila. It is a step line that moves only where the average changes: at a priced receipt, a return to supplier, or 0 stock, where the line breaks until the next priced receipt. Each priced receipt in those months is a dot; its date, supplier and unit price can be read. Cancelled receipts don't show. An item with no priced receipt has no chart.
- Screen readers get a summary: the first and latest average in the 12 months and the highest and lowest receipt price.

- Each item's page shows its **Stock card**: every receipt and release, newest first, with the balance after each. Rows on the same date follow the order they were recorded. The newest balance equals the available stock.
- Each row shows its date, kind, the quantity as + or − in the item's unit, the balance after it and the employee who received or took the stock.
- A receipt row adds the supplier, the proof of purchase kind and number and the unit price (INV-5). A release row adds the job order number, or "Office use".
- A row with a photo links to it: a receipt's proof of purchase or a release's signed slip. Only Inventory View can open a photo.
- An adjustment row shows its reason, such as a count's "Opening balance" or "Count difference" (INV-10 to INV-12). A write-off row shows its reason. A return to supplier row shows its receipt's supplier and proof; a return from job row shows its release's job order number or "Office use". All of them count in the balance.
- The stock card filters by kind: **All movements**, **Received** (receipts), **Released** (releases) and **Returns and write-offs**, each with its count. Adjustments show under All movements only. Built 2026-12-04 with INV-7.
- An item with no movements says "No receipts or releases yet." Every row shows on one page.
- With Inventory Edit, every row but a count's adjustment offers **Change** (INV-9), except in a closed year (INV-20).
- With Inventory Edit, a row offers **Cancel** while a cancel is allowed (INV-9): not on a count's adjustment, under the count lock, while a return that isn't cancelled is linked to it, or in a closed year (INV-20).
- A cancelled row stays, struck through, with "Cancelled", its reason, who cancelled it and when. Its quantity is struck through; it has no balance of its own and adds nothing to the balances after it. It still counts under its kind's filter. It offers no Change, Cancel or Return.
- A row whose movement or line was changed shows **Changed**. Opening it lists each change: field, old, new, who and when.

## INV-9: Changing a movement

**Status:** Rewritten 2026-12-05. Changing a receipt and cancelling a movement are built (2026-12-05), and changing a release, return or write-off, a line's item and removing a line (2026-12-06).

- With Inventory Edit, **Change** on a receipt's stock card row or its View on Receipts opens the whole receipt on its own page: date, supplier, proof of purchase kind, number and photo, received by, delivered by (our rider or an outside delivery, never both) and each line's item, quantity and price.
- **Change** on a release's, return's or write-off's stock card row opens it the same way. A release: date, taken by, job order number (Materials only), signed slip and each line's quantity. A return: date, reason (optional), photo and quantity. A write-off: date, reason, photo and quantity. Added 2026-12-06.
- **A line's item.** A receipt line moves to any active item, a release line to an active item in the release's stockroom. An archived item can't be picked. This is how stock recorded on a duplicate item, such as "Tarp whte 6 ft", moves to the right one. A return's or write-off's line keeps its item. Added 2026-12-06.
- **Removing a line.** A wrong line comes off a receipt or release while another line stays. A movement's last line is fixed by **Cancel** instead. A line is never added: a missed line goes on a second receipt with the same proof number. Added 2026-12-06.
- A line's item change or removal is refused while some of that item already came back on that receipt or release ("Some Tarp white 6 ft already came back on this release. Cancel the return first."), and when it would leave the old item below 0 on any date. Added 2026-12-06.
- A release follows Release Items' rules (INV-6): an active employee, a job order for Materials, a date on or before today and no line above the available stock on its date. Its quantity can't go below what already came back from the job (INV-7). A return stays on or after its receipt's or release's date and can't take back more than is still out. A write-off keeps a reason (up to 200 characters) and its photo.
- The same rules as Receive Items apply (INV-5): an active supplier and employee, a proof number, a date on or before today, quantities above 0 with up to 2 decimals and line totals of 0 or more. A price is typed for the whole line or for each unit and saved as the line total. A new photo replaces the old one; leaving it empty keeps it.
- Only what changed is saved and logged.
- **The count lock.** After a count of one of the receipt's items (applied or waiting, not refused) saved after the receipt was recorded, its date is locked, and so are the item and quantity of each line whose item was counted, and its removal. A line moving to another item is checked against counts of both items; either one's count locks it. They show read-only with "Locked by the count on Dec 4, 2026." The price, supplier, proof and people still change, and so do a release's taken by, job order and slip and a return's or write-off's reason and photo. A count fixes a wrong quantity after that.
- A quantity can't go below what already came back on that receipt (INV-7). No change can leave a balance below 0 on any date; the refusal says how much the receipt needs ("This leaves Bolt M10 below 0. Enter at least 102 piece.").
- Every change keeps each old value, who changed it and when. A line's item change keeps the old item's name and size as text, so the change reads "Item: Tarp whte 6 ft → Tarp white 6 ft" even after that item is deleted. A removed line is logged with its item, quantity and price. The **Changed** mark on the stock card (INV-8), the receipt's View (INV-5) and Movements (INV-15) shows it. A past month's **Spent** on Receipts can change when a price is fixed later; only a closed year is locked (INV-20).
- An adjustment made by a count can't be changed.
- Only counts make adjustments. The manual adjustment was removed on 2026-12-05.
- **Cancelling.** With Inventory Edit, **Cancel** on a stock card row or a receipt's View (INV-5) cancels a movement that should never have been recorded, such as a receipt saved twice. A confirm asks for the reason (required, up to 200 characters). A cancel can't be undone, and a cancelled movement can't be changed.
- A cancel is refused for a count's adjustment, under the count lock, while a return that isn't cancelled is linked to it ("Cancel the return first."), when it would leave a balance below 0 on any date, and when someone already cancelled it ("Someone already cancelled this. Refresh the page."). Each refusal says what to do next.
- A cancelled movement stays on the stock card (INV-8), Receipts (INV-5) and Movements (INV-15), struck through, and counts for nothing: not in any balance, the below-0 checks, what a return may take back, the average unit price, the last unit price hint or the 2% window (INV-11). The change log keeps who cancelled it and when; it shows as Cancelled, not Changed.

## INV-10: Counts

**Status:** Built 2026-12-04

- Anyone with Inventory Create opens **Count** from the Inventory screen. They pick a stockroom, narrow to a category or search by name, and type what is on the shelf next to the items they counted: 0 or more, up to 2 decimals. Blank items aren't counted. There is no daily count list and no monthly Office count.
- Counts are blind: the Count screen doesn't show the available stock. The stock card still does, for anyone with Inventory View (an accepted risk, see [open questions](open-questions.md#known-risks)).
- Each item shows the date of its last count, in Manila, and whether it was refused. An item with a count waiting shows "Waiting for approval" and takes no new count. Archived items are left off.
- One button saves every filled row. A bad row shows its error and the others still save. Saving the same typed row twice changes nothing.
- Each saved row shows "Matches", "Adjusted −2" or "Adjusted +3" in the item's unit, or "Waiting for approval" (INV-11).
- A count is always dated today, except a Year-end count's.

**Year-end count** (added 2026-12-06, settles E1 in [open questions](open-questions.md)):

- In December, and in January for the year just ended, the Count screen shows **Year-end count for 2027** with each stockroom: sent (who and when), being counted, or **Start**. Starting it lists every active item in that stockroom, blind like any count, with the items still missing a number.
- It counts as of December 31 of that year. Its adjustments, and the adjustments approved for its differences, are dated December 31.
- **Send the Year-end count** sends every item at once. It's refused while an active item has no number, while a movement in the stockroom (not cancelled) is dated after December 31, or while an item in the stockroom has a count waiting. An item added during the count needs a number too.
- Each item's difference follows INV-11: within 2% it's applied, bigger it waits for approval. Each count locks its item's movements like any count (INV-9).
- One per stockroom per year. Typed numbers stay on the page only until it's sent.
- The database sends it only in December for that year, or in January for the year just ended (changed 2026-12-06).
- Once sent, the stockroom's stock up to December 31 is fixed until the Year-end list closes the year (INV-20). No movement of its items dated on or before that December 31 is recorded, cancelled or moved across it, and no line is added, removed or changes quantity or item. The message says to date it in the new year. Count adjustments still land, and prices, proof and photos can still be changed (added 2026-12-06).

## INV-11: Count differences

**Status:** Built 2026-12-04

- A **Count difference** becomes an adjustment at once when it stays within 2% of the balance together with the differences applied without approval since the item's last receipt, release, return, write-off, opening balance or approved count. Repeated counts can't take stock away 2% at a time. Added 2026-12-04. A cancelled movement (INV-9) doesn't restart the window. Added 2026-12-05.
- A bigger one waits for Inventory Approve. The balance stays as recorded until then.
- With Inventory Approve, the Inventory screen's **Waiting counts** card says how many counts are waiting (or "Nothing waiting.") and the short and over differences valued at the average unit price. An item with no average adds nothing to the pesos. It links to the **Waiting counts** page. Others don't see the card. Changed 2026-12-05.
- On the Waiting counts page, a count below half the available stock is marked **Large drop**. Added 2026-12-05.
- Waiting counts lists each waiting count, oldest first: the item, the counted quantity, the available stock, the difference, who counted it and when. With none it says "No counts waiting."
- **Approve** makes the adjustment, dated today (December 31 for a Year-end count, INV-10), with the reason "Count difference" on the stock card. **Refuse** changes nothing, so the item can be counted again. A count someone else already decided says so and asks for a refresh. Whoever counted an item can't decide that count; Waiting counts shows "You counted this. Someone else decides it." in place of the buttons. Added 2026-12-04.
- A balance of 0 has no tolerance: any difference waits.
- An item with a count waiting can't be counted again until it's decided. The Inventory Manager sees their own waiting counts, without the balance.

## INV-12: Opening balances

**Status:** Built 2026-12-04

- Before go-live, one full blind count of both stockrooms on the Count screen (INV-10) gives each item its **Opening balance**, before the first real receipt or release.
- The first count of an item with no movements and no counts becomes its opening balance at once: an adjustment with the reason "Opening balance". Its row shows it as an adjustment, such as "Adjusted +40 piece".
- Logbook history isn't typed in.
- **Opening unit cost** (added 2026-12-06): someone with Inventory Edit types the opening balance's unit cost on the item page, from the item's last invoice. It's saved as the opening line's total (unit cost × quantity, half-up to the centavo).
  - It enters the average like a priced receipt (INV-1), so the item's stock has a value from go-live.
  - It can be set and changed while the item has no receipt that isn't cancelled. After that it's fixed. Only an opening balance takes a unit cost.
  - An item with stock above 0 and no average is marked **No unit cost** on the item page and in the Inventory list, so the cost is typed before the year-end.

## INV-13: Price history

**Status:** Replaced 2026-12-06 by the Average unit price chart on the item page (INV-8). Built 2026-11-27; its screens were removed on 2026-12-03. The last unit price hint on Receive Items stays. The rules below are kept for the record.

- Each item's **Price history** lists every receipt line's unit price with its date and supplier, newest first.
- It shows the last price from each supplier and the lowest in the past 6 months, counted from the same day 6 months before today in Manila.
- Returns to supplier don't change it.

## INV-14: Reorder levels

**Status:** Built 2026-12-04

- Inventory Approve sets or clears each item's **Reorder level** (0 or more, up to 2 decimals) on its item page. Everyone else with Inventory View reads it there, or "Not set".
- An item is marked **Low stock** at or below its reorder level.
- An item at 0 is marked **Out of stock**, with or without a level.
- The marks show in the item list and on the item page. Out of stock is red. The item list filters by **In stock** (no mark), **Low stock** or **Out of stock**.
- Lead time and the suggested level were dropped on 2026-12-04. The database keeps each item's lead time, unused. Nothing is ordered automatically.

## INV-15: Movements, and downloads

**Status:** Movements built 2026-12-05. Downloads deferred 2026-12-03 (built 2026-11-27, their screens removed 2026-12-03).

- **Movements** (`/inventory/movements`, in the Inventory screen's Menu, Inventory View) lists every item's movement lines in one month, newest first. It replaces the old Adjustments and write-offs page and the list half of Materials by job order.
- One row per item line: date, kind (Receipt, Release, Return to supplier, Return from job, Write-off or Adjustment), the item with its size (opening its item page), the change ("+10 piece", or "−2 piece" in red), the supplier or job order with the same text as the stock card, the employee who received or took the stock (Recorded by), and the receipt photo (Receipt).
- It shows this month in Manila unless another is picked. Filters: **All movements**, **Received**, **Released**, **Returns and write-offs** (as on the stock card) and **Adjustments**. A date range picks some days of the month: a first and a last day, which can be the same. The search finds an item name, supplier name, job order number, proof of purchase number or the employee under Recorded by, in any case. The filters, dates and search apply at once, with no wait on the server. It shows 25 lines a page. The month, filter, dates, search and page stay in the address. With none it says "No movements in November 2026."
- Opened with a supplier (`?supplier=<id>`), it shows only that supplier's receipts and returns to supplier, over all months. Nothing links there since Receipts replaced Suppliers (INV-5).
- A line whose movement or line was changed shows **Changed** (INV-9). The stock card shows what changed.
- A cancelled line stays listed, its change and text struck through, marked **Cancelled** (INV-9). The stock card shows who cancelled it, when and why.
- Nothing is recorded or changed there. No Return button, money, stockroom filter, per-job or per-item totals (settled 2026-12-05).
- Deferred: each list, and the item list, downloads as PDF and Excel (CSV) with Inventory Export, with a job order's kept total per item (releases less returns from job) and a month's total per item. The file holds what the screen shows. Count differences need Inventory Approve. Files are named like `stock-card-m10-bolt-2026-11-27.csv`; a month's adjustments and write-offs like `adjustments-and-write-offs-2026-11.csv`.

## INV-16: Access

**Status:** Settled 2026-11-27

- Anyone with Inventory Create records movements, so others can cover when the Inventory Manager is away.
- Inventory Edit edits a supplier's name, address, phone number and contact person on Receipts (INV-5). A filled address can't be cleared, and a name another supplier has is refused. The change shows everywhere the supplier appears, old receipts included.
- The Super Admin gives the **Inventory Manager** role View, Create, Edit and Export, and the **Procurement Head** role View, Edit, Approve and Export.
- The **Procurement Head** starter role comes with Inventory Archive, which archives, restores and deletes items (INV-4, added 2026-12-06).

## INV-17: Test data

**Status:** Built 2026-11-27

- Local test data has the nine categories with at least 5 fake items each.
- `db:year` adds fake history (built 2026-12-04): 6 made-up suppliers, each with an address and some with a phone and contact person, and receipts and releases from 2026-09-01 to 2026-12-03, never after today.
  - Every item but 3 has 2–4 receipts and 3–8 releases. 3 items end at 0 available stock.
  - Each item is bought from 2 suppliers at different prices, so its average unit price is a blend.
  - Receipts use all three proof kinds and name a receiver and a rider or an outside delivery. Materials releases have job order numbers. Every receipt and some releases have a placeholder photo in the `inventory` bucket.
  - Of every 6 items in name order, one has a reorder level at or above its stock (Low stock), two have a level below it and three have none. Items at 0 show Out of stock.
  - 3 returns to supplier, the first followed by a free replacement receipt at the original unit price with "Other receipt" as its proof; 3 returns from job, one from an Office release; and 3 write-offs with a reason and a placeholder photo. Each is on its own item and dated on a day that item already moved, and none leaves a balance below 0 (added 2026-12-04, INV-7).
  - 14 counts on the last day of the history: 8 that matched, 4 small differences that became adjustments and 2 big ones waiting for approval (20% short and 15% over). The 3 items with no movements stay uncounted, to try an opening balance.
  - 2 of the 3 items with no receipts or releases have an opening balance on 2026-09-01: the first with an opening unit cost of ₱85.50, the second without one, so it shows **No unit cost**. The third stays uncounted, to try an opening balance (added 2026-12-06, INV-12).
  - A receipt on 2025-12-15 of 10 each of 8 items at their newest receipt's unit price, one unpriced, and a saved Year-end list for Dec 31, 2025 that matches it: the 8 lines, one with no unit cost. The averages start from it. It isn't saved through the app, since there's no 2025 Year-end count (added 2026-12-06, INV-20).
  - The admin test account records every movement and count. The data is the same on every reset, and every name and number is made up (SYS-9).

## INV-18: Purchase orders

**Status:** Deferred 2026-11-27

- **Purchase orders**, numbered like 2026-11-00052, with prepared, requested, funded and approved by. Planned for after the first version.

## INV-19: Client deliveries, tool loans, new categories

**Status:** Deferred 2026-11-27

- Whether stock delivered to a client is always under a job order.
- Lending and returning tools.
- Adding categories beyond the nine.

## INV-20: Year-end list

**Status:** Built 2026-12-06, with the closed year (ADR 0008).

- **Year-end** in the Inventory Menu shows, in December and January (and later while last year's Year-end count has no list), **Year-end list for 2027** with each stockroom's Year-end count (INV-10): **Not started**, **Waiting** (sent, with a difference waiting) or **Done**.
- Once both are done, someone with Inventory Approve sees the list and **Save the year-end list**. A confirm says the list never changes and that saving closes the year. Others see that someone with Inventory Approve saves it.
- Before saving, the page warns of items with stock and no unit cost (they add ₱0.00; type an opening unit cost first, INV-12) and of active items at 0 on Dec 31 (left off the list; check none is missing a receipt). The warnings don't stop the save.
- The list holds, for each stockroom, each item with stock at Dec 31: item, unit, quantity, unit cost (the moving weighted average at Dec 31, INV-1) and total cost (quantity × the unrounded average, half-up to the centavo), with each stockroom's total and the grand total. The page, CSV and PDF show the unit cost half-up to 4 decimals, so quantity × unit cost reads as the total. Item names and units are copied, so a later edit (INV-4) leaves the list as filed.
- Saving is refused without Inventory Approve, before both Year-end counts are sent, while a difference waits, when stock or a price changed since the page loaded (the page sends the lines it showed; the database works out each unit cost again, stores its own and refuses lines that differ), and for a year that already has a list. One list per year. A saved list never changes: the database refuses any change or delete.
**Closed year** (ADR 0008, built 2026-12-06):

- Saving a list closes its year. No movement dated on or before its December 31 can be added, changed or cancelled, and no line on one can be added, changed or removed. The database refuses it for every screen and script: "Movements up to Dec 31, 2027 are closed: that year's Year-end list is saved. Date the correction in 2028."
- Stock card rows and receipts in a closed year offer no **Change** or **Cancel**. **Return** stays: the return is dated in the new year and goes out at its receipt's unit price (INV-7).
- The new year's averages start from the list: each item's quantity and unit cost at December 31 (INV-1). The Inventory screen, its value chart, the Year-end page and Receipts' **Needs a look** read only the movements after the latest list before the chart's 12 months, so they read under two years however many years pass. Before any list, they read every movement. The item page still reads its whole stock card. There is no way to reopen a closed year.
- Anyone with Inventory View sees the saved lists by year and opens each. Anyone with Inventory Export downloads one as CSV or as PDF with Prepared by (who saved it) and Approved by (the Employer page's approver).

