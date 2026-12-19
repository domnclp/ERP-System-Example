# Itinerary

ITIN-* (a day's errands for drivers and liaison officers, printed for them to carry).

Status: **Settled** (agreed), **Built** (settled and in the code), **Open** (needs an answer), **Deferred** (agreed to decide later). Terms in **bold** are defined in [CONTEXT.md](../CONTEXT.md). [Back to the index](../REQUIREMENTS.md).

Find a requirement by its ID: each has its own heading below. The decisions come from the grilling of 2026-12-07 (`.scratch/itinerary/spec.md`).

| ID | Topic | Status |
|---|---|---|
| ITIN-1 | Itinerary module | Built 2026-12-08 |
| ITIN-2 | Making an itinerary | Built 2026-12-08 |
| ITIN-3 | Stops | Built 2026-12-08 |
| ITIN-4 | Contact numbers | Built 2026-12-08 |
| ITIN-5 | Itinerary list | Built 2026-12-08; filters Built 2026-12-08; grouped by day Built 2026-12-09 |
| ITIN-6 | Editing and keeping | Built 2026-12-08 |
| ITIN-7 | Warnings | Built 2026-12-08 |
| ITIN-8 | Places and the Office place | Built 2026-12-08 |
| ITIN-9 | Suggest order | Built 2026-12-09 |
| ITIN-10 | PDF | Built 2026-12-08 |
| ITIN-11 | Without Google | Built 2026-12-09 |
| ITIN-12 | Automatic archive and delete | Built 2026-12-09 |
| ITIN-13 | Route map | Built 2026-12-13 |

## ITIN-1: Itinerary module

**Status:** Built 2026-12-08

- An **Itinerary** module replaces the paper itinerary sheet. Its sidebar link sits after Maintenance and shows with Itinerary View.
- Permissions: View, Create, Edit, Archive and Export. Itinerary has no Approve (ACC-5).
- View opens the pages and reads the names of the employees and the vehicle on each itinerary, without Employees or Maintenance access.
- Create makes itineraries. Edit changes them (ITIN-6). Archive archives and restores them. Export downloads the PDF (ITIN-10).
- The Logistics Head and Logistics Assistant have the full module from the start (ACC-7).
- Help has an Itinerary chapter after Inventory, shown only with Itinerary View (SYS-11). Its three pages are Make an itinerary (ITIN-2 to ITIN-7), Put the stops in order (ITIN-6, ITIN-8, ITIN-9, ITIN-11, ITIN-13) and Print it (ITIN-10). A page changes in the same change as the rule it explains.

## ITIN-2: Making an itinerary

**Status:** Built 2026-12-08

- An admin with Itinerary Create makes an itinerary on New itinerary.
- The date defaults to today. A date before today, Manila time, is refused with "Pick today or a later date."
- They pick one or more employees. Any employee who hasn't separated can be picked, not only Field staff. A separated employee is refused.
- A vehicle is required. Only active equipment in a vehicle category (Passenger car, Motorcycle, Utility vehicle, MAINT-13) is offered and accepted.
- A **Departure time** is required.
- At least one employee and one stop are required. A missing vehicle shows "Pick a vehicle." and a missing Departure time "Enter a departure time."
- The itinerary keeps the admin who prepared it.
- Saving writes the itinerary, its people and its stops together, or nothing.

## ITIN-3: Stops

**Status:** Built 2026-12-08

- An itinerary holds 1 to 10 **Stops**. An 11th is refused with "An itinerary holds at most 10 stops. Make a second itinerary."
- Each stop needs a place (ITIN-8) and a purpose (up to 1,000 characters, several lines allowed).
- A contact person (up to 120 characters), a contact number (ITIN-4), a time and **Instructions** (up to 500 characters) are optional. The contact person and contact number became optional on 2026-12-19.
- An **Address** (up to 200 characters) is optional too (2026-12-19). The admin types it in their own words, and it prints on the PDF (ITIN-10) so the driver knows where to go. It is never filled or suggested from Google's name or address, because Google's terms allow keeping only place IDs (ITIN-8).
- A stop can be removed before saving. Removing stops from a saved itinerary is ITIN-6.

## ITIN-4: Contact numbers

**Status:** Built 2026-12-08

- A contact number is optional. When given, it is an 11-digit mobile number starting with 09. Spaces and dashes are allowed while typing and taken out when saved.
- A wrong number shows "Enter a mobile number like 0917 123 4567."
- Numbers are shown and printed as "0917 123 4567". Landlines aren't accepted.

## ITIN-5: Itinerary list

**Status:** Built 2026-12-08; filters Built 2026-12-08; grouped by day Built 2026-12-09

- The Itinerary list shows itineraries that aren't archived, grouped by day. **Upcoming** (the default) shows today on, the nearest day first. **Past** shows the days before today, the latest first. Itineraries more than 7 days past are archived (ITIN-12), so Past holds the last 7 days. Within a day, itineraries go by Departure time, those without one last.
- Each itinerary shows its Departure time, the people, the vehicle and the number of stops. It opens the itinerary. With Itinerary Export, a download button on each one downloads its A4 PDF (ITIN-10).
- The list filters by a range of dates and by employee, and searches people and vehicle. A date range replaces Upcoming and Past and shows its days oldest first. The filters, Upcoming or Past, stay in the address, so a reload or a shared link shows the same itineraries.
- **Archived**, beside New itinerary, swaps the list for the archived itineraries.

## ITIN-6: Editing and keeping

**Status:** Built 2026-12-08 (the PDF download is ITIN-10)

- An itinerary can be edited until the end of its date, Manila time: its people, vehicle, Departure time and stops, with Move up and Move down or by dragging a stop in the Stops list. Removing a stop renumbers the rest.
- From the next day it is read-only. The database refuses any change to the itinerary, its people and its stops, even from trusted code. It can still be downloaded, archived and restored.
- Itinerary Archive archives and restores an itinerary on any date. An archived itinerary leaves the list and shows under Archived. It can't be edited until it is restored.
- An admin without Itinerary Edit sees the itinerary read-only.
- Admins never delete an itinerary. Old ones are archived and deleted on their own (ITIN-12). A removed stop on an editable itinerary was never used, so the save replaces it (ADR 0003).

## ITIN-7: Warnings

**Status:** Built 2026-12-08

- A warning, not a block, shows when an employee or the vehicle is on another itinerary that day, naming it, or the vehicle is Out of service.
- Each warning names the other itinerary by its Departure time (when set) and its people: "Reyes, Ana is also on the 8:00 AM itinerary with Ana Reyes, Carl Diaz."
- The warnings show on the form as the date, the people and the vehicle change. Saving is never blocked.
- Archived itineraries don't count. An itinerary never warns against itself when it is edited.

## ITIN-8: Places and the Office place

**Status:** Built 2026-12-08

- A stop can have a Google place, picked by searching Google Maps, limited to the Philippines. It is required while Google Maps is set up: a stop without one shows "Pick a place from Google Maps." The stop then shows the Google name, looked up from Google each time, and an "Open in Google Maps" link with driving directions to it. The Stops list names a stop by its place ("Stop 2" until it has one).
- The Super Admin sets the **Office place** on the Employer page (PAY-25).
- A new itinerary starts and ends at the Office place. The admin can change the start, and change the end or set it to "Finish at the last stop". The itinerary keeps the places it was saved with, so a later change to the Office place doesn't move it.
- Only Google place IDs are kept, never Google's names, addresses or coordinates (Google's terms). The database refuses anything but a place ID in a place field. A stop's Address is separate: the admin types it (ITIN-3).
- Like the rest of the itinerary, the places can't change once the date has passed (ITIN-6).

## ITIN-9: Suggest order

**Status:** Built 2026-12-09

- When every stop has a place and there is a start, Suggest order asks Google for the fastest order between the start and the end. It shows the new order and the total drive time, with Use this order and Keep mine. Nothing changes until the admin picks Use this order and saves.
- Times stay as typed: each stop keeps its own time when it moves, and no time is changed. Nothing checks that the times still run in order, so the admin sets them after.
- With "Finish at the last stop", the stop that is last now stays last. Google orders only the stops before it.
- When it can't ask, it says why:
  - "Add a place to every stop to suggest an order."
  - "Set the Office place in Employer settings, or pick a start."
  - "Pick an end, or choose Finish at the last stop, to suggest an order." (no end place and no "Finish at the last stop")
- When Google fails or sends no usable order: "Google couldn't suggest an order. Try again, or order the stops yourself."
- The button shows with two or more stops, the browser key (ITIN-11) and the server key. Without the server key it is hidden.
- It needs Itinerary Create or Edit. Google's drive time is shown and never saved.

## ITIN-10: PDF

**Status:** Built 2026-12-08

- An admin with Itinerary Export downloads the itinerary as a PDF in A4 (default) or A6 from the Download A4 and Download A6 buttons in the itinerary page's header, or in A4 from its download button in the Itinerary list (ITIN-5, added 2026-12-19), at any time, including after its date and when it is archived.
- It is laid out like the paper sheet, with the company logo and light brand colours (Super Admin, 2026-12-19). At the top are the logo, the business name and the address (with the phone and email lines on A4), then "ITINERARY" and the date with its weekday ("Monday, December 21, 2026").
- One strip holds the Departure time (left out when there is none), the vehicle ("No vehicle" when none), the names and the TIN ("—" when none).
- A table follows with No., Time, Purpose (the stop's Address under it as "Address: …", then the Instructions as "Note: …"), Contact (the person, then the number as "0917 123 4567") and Status. A time, address, contact person or contact number that isn't given is left blank.
- Status has empty boxes to tick by hand: Done and Not done on A4, and one box on A6, ticked when the stop is done. The app doesn't record them.
- A blank Remarks box fills the space left over, so it shrinks as stops are added.
- The PDF leaves out the start and end places and the stops' places. Only Google place IDs are kept (ITIN-8), and Google's terms don't allow a name to be saved or printed from them. The Address the admin typed (ITIN-3) prints in their place.
- The business name and TIN come from the Employer settings. Itinerary View and Export are enough to print them, without Payroll or Admins access (2026-12-19). When they can't be read, the download is refused with "Couldn't load the itinerary. Try again." Prepared by is the name of the admin who made the itinerary, and Received by is a blank line to sign.
- It runs to more pages when the stops don't fit; the table heading repeats and every page says "Page 1 of 2". A stop stays whole on one page, unless its text (over 700 characters on A6) is too long for a page. Remarks and the signatures stay together on the last page. Ten stops fit on one A4 page with Remarks and the signatures when each purpose and address takes one line. Longer addresses move Remarks and the signatures, and sometimes the last stops, to a second page. Ten stops on A6 run to two pages or more.

## ITIN-11: Without Google

**Status:** Built 2026-12-09

- Without the browser key, the place field and Suggest order are hidden with "Google Maps isn't set up yet.", a stop needs no place, and everything else works. Without the server key Suggest order is hidden and the route map has no line.
- Without the browser key or the Map ID there is no route map (ITIN-13), and Summary is the top of the right column. Without the server key the map shows the pins only: no line, no drive time and no error.
- Saving keeps the places already on the itinerary, and the Office place on the Employer page.

## ITIN-12: Automatic archive and delete

**Status:** Built 2026-12-09

- Every night, at 00:05 Manila time, an itinerary whose date is more than 7 days before today is archived. An itinerary for Dec 1 is archived on Dec 9.
- An itinerary archived more than 30 days ago, by hand or on its own, is deleted with its people and stops. It can't be recovered (ADR 0009).
- Restoring clears the archive date. An itinerary more than 7 days past is archived again that night and gets a fresh 30 days.
- Nothing else can delete an itinerary. The date lock (ITIN-6) still holds for everyone but the nightly clean-up.

## ITIN-13: Route map

**Status:** Built 2026-12-13 (`.scratch/itinerary-route-map/spec.md`).

- New itinerary and an editable itinerary have a Route card at the top of the right column, above Summary: a live Google map with a pin for the Start, each stop that has a place, and the End.
- Stop pins carry the stop's number from the Stops list. The Start pin is a home, the End pin a flag. When the Start and the End are the same place there is one home pin. With "Finish at the last stop" there is no End pin.
- A stop with no place gets no pin, and the other pins keep their numbers. A line under the map names it: "Stop 2 has no place, so it isn't on the map." or "Stops 2 and 4 have no place, so they aren't on the map." A saved stop always has a place (ITIN-8), so the line only shows on the form while a stop is still being filled in.
- A place Google can't find gets no pin. The rest of the map still shows.
- Clicking a pin shows that stop, or Start or End, in the editor. The pin of the stop in the editor is highlighted.
- The map fits all the pins each time they change, and keeps the admin's own pan and zoom until then. The pins follow every change to the places, the order, the stops, Start, End, "Finish at the last stop" and Use this order.
- The pins' positions come from Google each time the page opens, in the same lookup as the place's name. They are never posted or saved (ITIN-8).
- The map draws the driving line from the Start through each stop that has a place to the End (or the last stop with a place, with "Finish at the last stop"), in the form's current order. Under the map: the total drive time, "1 h 25 min of driving". With fewer than two points that have a place there is no line.
- The line and the drive time update by themselves about a second after the last change to the places, the order, Start, End or "Finish at the last stop". A reply to an older change never replaces a newer one. While a Suggest order suggestion is on screen the map keeps the form's order; Use this order redraws it.
- When Google can't draw the line, the pins stay and "Google couldn't draw the route." shows in slate. The line and the drive time are never saved.
- A read-only itinerary (ITIN-6: past, archived, or opened without Itinerary Edit) shows the same Route card beside the stops, with the saved places. Its pins don't respond to clicks and none is highlighted. The line is asked for once when the page opens.
- The map follows the app's light or dark theme. Nothing on the map changes the itinerary, and saving never depends on it.
