# Itinerary: plan a day's errands and print the sheet

Status: ready-for-agent

Decisions: grilling of 2026-12-07 (this spec records them). Glossary: `documentation/context/itinerary.md`. Research: `research.md` (Google Maps). Requirements: a new `documentation/requirements/itinerary.md` with ITIN-* IDs, written by the first ticket.

## Problem Statement

Each day an admin writes an itinerary by hand on a paper sheet for the drivers and liaison officers. It lists the date, the names, the vehicle, then the stops: a time, a purpose ("Drop Team Andy, National Museum Manila"), a contact and notes such as "bring cash". The sheet has a blank Status column, a "Prepared by" and a "Received by" line.

Writing it by hand is slow and messy:

- Lists of items and notes squeeze into small rows.
- Contact numbers are often left out.
- Nothing helps put stops spread across Metro Manila in a sensible order, so drivers backtrack.
- There is no record of who went where on which day, and no check that a vehicle or person isn't on two sheets.

## Solution

A new **Itinerary** module, placed after Maintenance in the sidebar.

- An admin creates an **Itinerary** for today or a later date. They pick one or more active employees, an optional vehicle from Maintenance and an optional **Departure time**.
- They add 1 to 10 **Stops**. Each has a purpose, a contact person and an 09 mobile number. A time, **Instructions** and a Google place are optional.
- The route starts and ends at the **Office place** from the Employer settings by default. Either can be changed on each itinerary, and the end can be "Finish at the last stop".
- Stops move with Move up and Move down. When every stop has a place, **Suggest order** asks Google for the fastest order. It shows the new order and the total drive time, with **Use this order** and **Keep mine**. Times are still typed by hand.
- Warnings, not blocks, show when the same employee or vehicle is on another itinerary that day, or the vehicle is Out of service.
- The itinerary downloads as a PDF in A4 (default) or A6. The PDF has the same layout as the paper sheet, with a blank Status column and Received by line.
- It can be edited until the end of its date, Manila time. After that it is read-only: it can be downloaded, archived and restored, never deleted.
- Without a Google key, the place field and Suggest order are hidden, and everything else works.

## User Stories

**Making an itinerary**

1. As the Logistics Head, I want to create an itinerary instead of writing a paper sheet, so that it is legible and kept.
2. As the Logistics Head, I want to pick the date, defaulting to today, so that most itineraries need no date change.
3. As the Logistics Head, I want a date before today refused, with "Pick today or a later date.", so that itineraries are plans and not after-the-fact records.
4. As the Logistics Head, I want to pick one or more active employees, so that a driver and a liaison officer can share one itinerary.
5. As the Logistics Head, I want separated employees left out of the list, so that I can't send someone who has left.
6. As the Logistics Head, I want any active employee to be pickable, not only Field staff, so that office staff sent on an errand can be named.
7. As the Logistics Head, I want to pick an optional vehicle from the active vehicles in Maintenance, so that the sheet shows which vehicle to take.
8. As the Logistics Head, I want only vehicles (Passenger car, Motorcycle, Utility vehicle) in the vehicle list, so that office equipment isn't offered.
9. As the Logistics Head, I want an optional Departure time, so that the sheet says when they leave ("ETD" on the paper).
10. As the Logistics Head, I want at least one employee and one stop required, so that an empty itinerary can't be saved.

**Stops**

11. As the Logistics Head, I want to add up to 10 stops, so that a full day fits on one sheet.
12. As the Logistics Head, I want an 11th stop refused with "An itinerary holds at most 10 stops. Make a second itinerary.", so that I know what to do.
13. As the Logistics Head, I want each stop's purpose to allow several lines, so that "Pick up items, Dera: 2000 pcs brochure, 1000 pcs info kits, receipts" fits.
14. As the Logistics Head, I want a contact person required on every stop, so that the driver knows whom to ask for.
15. As the Logistics Head, I want a contact number required on every stop, so that the driver can call ahead.
16. As the Logistics Head, I want the number checked as an 11-digit mobile number starting with 09, with spaces and dashes allowed while typing, so that wrong numbers are caught.
17. As the Logistics Head, I want a wrong number to show "Enter a mobile number like 0917 123 4567.", so that I know the format.
18. As the Logistics Head, I want numbers shown and printed as "0917 123 4567", so that they are easy to read and dial.
19. As the Logistics Head, I want an optional time on each stop, so that I can type times after the order is settled.
20. As the Logistics Head, I want optional Instructions on each stop, such as "Bring cash" or "Submit approved sample of flyers", so that reminders stay with the stop.
21. As the Logistics Head, I want to remove a stop while the itinerary is still editable, so that a cancelled errand disappears.

**Places and order**

22. As the Logistics Head, I want to search for a stop's place with Google and pick it, so that the system knows where the stop is.
23. As the Logistics Head, I want the place to be optional, so that a stop like "Buy load" doesn't need one.
24. As the Logistics Head, I want each stop with a place to show the Google name and an "Open in Google Maps" link, so that I can check I picked the right one.
25. As a driver, I want "Open in Google Maps" to give directions to that stop, so that I can navigate.
26. As the Super Admin, I want to set the Office place once on the Employer settings page, so that every itinerary starts and ends there by default.
27. As the Logistics Head, I want to change an itinerary's start to another place, so that a day that starts elsewhere is ordered correctly.
28. As the Logistics Head, I want to change the end to another place or to "Finish at the last stop", so that a day that doesn't return to the office is ordered correctly.
29. As the Logistics Head, I want to move a stop up or down, so that I can set the order myself.
30. As the Logistics Head, I want Suggest order to give the fastest order of the stops between the start and the end, so that drivers don't backtrack.
31. As the Logistics Head, I want Suggest order to show the new order and the total drive time before anything changes, with Use this order and Keep mine, so that I stay in control.
32. As the Logistics Head, I want Suggest order to say "Add a place to every stop to suggest an order." when a stop has no place, so that I know why it is off.
33. As the Logistics Head, I want Suggest order to say "Set the Office place in Employer settings, or pick a start." when there is no start, so that I know what to fix.
34. As the Logistics Head, I want a Google error to show "Google couldn't suggest an order. Try again, or order the stops yourself.", so that I can carry on.
35. As the Logistics Head, I want Suggest order to leave times as they are, so that my typed times aren't overwritten.

**Warnings**

36. As the Logistics Head, I want a warning when an employee is on another itinerary that day, naming it, so that I don't double-book them by mistake.
37. As the Logistics Head, I want a warning when the vehicle is on another itinerary that day, so that two teams don't expect the same vehicle.
38. As the Logistics Head, I want a warning when the vehicle is Out of service, so that I pick another.
39. As the Logistics Head, I want to save in spite of a warning, so that two short errands with one vehicle on the same day are still possible.
40. As the Logistics Head, I want archived itineraries ignored by the warnings, so that a cancelled itinerary doesn't warn.

**Editing and keeping**

41. As the Logistics Head, I want to edit an itinerary until the end of its date, Manila time, so that I can fix it during the day.
42. As the Logistics Head, I want it read-only from the next day, so that the record of the day stays as it was.
43. As the Logistics Head, I want to archive an itinerary, so that a cancelled one leaves the list.
44. As the Logistics Head, I want to see archived itineraries and restore one, so that a mistaken archive can be undone.
45. As the Super Admin, I want itineraries never deleted, so that the history stays complete.
46. As the Logistics Head, I want the itinerary to keep the admin who made it, so that the sheet says who prepared it.

**List**

47. As the Logistics Head, I want a list of itineraries, newest date first, so that today's and upcoming ones are on top.
48. As the Logistics Head, I want to filter the list by date and by employee, so that I can find a past itinerary.
49. As the Logistics Head, I want each row to show the date, the people, the vehicle and the number of stops, so that I can tell them apart.

**PDF**

50. As the Logistics Head, I want to download the itinerary as a PDF, so that the driver carries a printed copy as before.
51. As the Logistics Head, I want to choose A4 or A6, with A4 first, so that I can print on the paper I have.
52. As a driver, I want the PDF laid out like the paper sheet (title, date, TIN, names, vehicle, start and end, departure time), so that it is familiar.
53. As a driver, I want a table of Time, Purpose (with Instructions under it as "Note: …"), Contact (person and number) and a blank Status column, so that I can tick stops by hand.
54. As the Logistics Head, I want "Prepared by" filled with my name and a blank "Received by" line, so that the driver signs for it.
55. As the Logistics Head, I want the PDF to carry on to a second page when the stops don't fit, so that nothing is cut off on A6.
56. As the Logistics Head, I want to download the PDF after the itinerary's date, so that I can reprint an old one.

**Access**

57. As the Super Admin, I want a new Itinerary module with View, Create, Edit, Archive and Export, so that I choose who uses it.
58. As the Logistics Head and Logistics Assistant, I want the full Itinerary module from the start, so that we can use it on day one.
59. As an admin without Itinerary View, I don't want the sidebar link, the pages or the Help chapter, so that I only see what I can use.
60. As an admin with Itinerary View, I want to see employee names and vehicles on an itinerary without Employees or Maintenance access, so that the page is complete.

**Without Google**

61. As the developer, I want the module to work without a Google key, hiding the place field and Suggest order with "Google Maps isn't set up yet.", so that local development and tests don't need Google.

**Help**

62. As an admin, I want a Help chapter for Itinerary with three pages (make an itinerary, put the stops in order, print it), so that I can learn it without asking.

## Implementation Decisions

**Data**

- Add `itinerary` to the module list with the actions View, Create, Edit, Archive and Export. Grant the full module to the Logistics Head and Logistics Assistant starter roles, as was done for Attendance (ACC-5, ACC-7).
- New tables:
  - **itineraries**: date; optional vehicle (a Maintenance equipment row in a vehicle category); optional departure time; optional start place ID; optional end place ID; a flag for "Finish at the last stop"; the admin who prepared it; created at; archived at.
  - **itinerary people**: itinerary and employee, at least one per itinerary.
  - **itinerary stops**: itinerary, position 1–10, optional time, purpose (1–1000 characters), contact person (1–120), contact number (exactly `09` and 9 more digits, stored as digits only), optional instructions (up to 500), optional place ID.
- Store only Google place IDs, never Google names, addresses or coordinates. Google's terms allow keeping place IDs and limit caching other content (`research.md` §4).
- Add an optional **Office place** (a place ID) to the Employer settings. Only the Super Admin changes it, as with the rest of that page.
- RLS on every new table with `has_permission('itinerary', …)`. Delete is revoked.
- Guard triggers, Manila time:
  - An itinerary can't be created with a date before today.
  - Once its date has passed, an itinerary, its people and its stops can't change, except archiving and restoring.
  - At most 10 stops.
  - The vehicle must be in a vehicle category.
  - The people must be employees who aren't separated when the itinerary is saved.
- Saving is one database function that writes the itinerary, its people and its stops together. It is the only path that removes a stop row from an editable itinerary. A removed stop on a future itinerary was never used (ADR 0003 spirit); the function refuses once the date has passed.
- Itinerary View also reads the names of the employees and vehicles on an itinerary, as Payroll View does for employees (ACC-7).

**Pure logic (one deep module)**

- An itinerary module in `lib` holds:
  - the mobile number check, cleanup and display format
  - the clash warnings (given this itinerary and the others on the same date: same employee, same vehicle, vehicle Out of service, archived ones ignored)
  - applying Google's suggested waypoint order to the stops
  - the stop count limit message
  - the "editable" rule (date not before Manila today)

  The form, the Server Actions and the PDF use it.

**Google**

- Three APIs: Maps JavaScript API with Places API (New) in the browser, and Routes API on the server.
- Two keys, named in `.env.example` and `SETUP.md`:
  - a browser key restricted by HTTP referrer and to Maps JavaScript and Places
  - a server-only key restricted to Routes, never `NEXT_PUBLIC_`
- The place picker uses Google's Place Autocomplete element through `@vis.gl/react-google-maps`, with no map on screen. Fetch Context7 docs before writing it.
- On screen, each stop's Google name is looked up live from its place ID (Place Details, name field only).
- Suggest order is a Server Action. It calls Routes `computeRoutes` with `optimizeWaypointOrder`, using place IDs:
  - the start as origin
  - the end (or the last stop when "Finish at the last stop") as destination
  - the other stops as intermediates

  It returns the order and total duration; nothing is saved until the admin uses the order and saves. With "Finish at the last stop", the stop picked as the end is the one currently last. Google orders only the stops between.
- "Open in Google Maps" uses a Maps URL with the destination's place ID. It costs nothing.
- When the browser key is missing, the place field, the Google names and Suggest order don't render, and the page shows "Google Maps isn't set up yet."
- Set a billing budget alert and daily quotas in Google Cloud. This is a `GO-LIVE.md` task.

**Pages**

- An Itinerary list page, a new itinerary page and an itinerary page that edits while editable and shows read-only after.
- These follow the page rules in `CLAUDE.md` (Suspense with a skeleton, `metadata.title`, `PageHeader`, `DataTable`, `EmptyState`).
- Address state for the list filters uses `history.replaceState`.
- The sidebar link goes after Maintenance, shown with Itinerary View.
- The PDF is a new document in the existing PDF documents module. It has an A4 and an A6 page size and the paper sheet's layout. Prepared by is the preparer's employee name, or the account name for the Proprietress, using the existing admin name lookup. The TIN and business name come from the Employer settings.

**Docs**

- New `documentation/requirements/itinerary.md` (ITIN-*), indexed in `REQUIREMENTS.md`.
- The glossary is already written.
- `ARCHITECTURE.md` database tables gets the three tables and the save function.
- `system-access.md` ACC-5 and ACC-7 get the module and starter grants.
- A `DESIGN.md` topic covers the itinerary form and PDF.
- `SETUP.md` and `.env.example` get the two keys.
- `GO-LIVE.md` gets the Google Cloud project, billing, keys, budget and quotas.
- A Help chapter cites the ITIN IDs.

## Testing Decisions

- Tests check behaviour through public seams only: what the database accepts or refuses, what the pure functions return, and what the PDF contains. They don't check internal structure.
- **pgTAP**, `itinerary.test.sql`, like `attendance_module.test.sql` and `employer.test.sql`. It checks:
  - the module and starter grants
  - RLS for an admin with and without each action
  - a past date refused
  - an 11th stop refused
  - a bad number refused
  - a non-vehicle refused
  - a separated employee refused
  - edits refused after the date while archive and restore work
  - delete refused
  - the save function adding, reordering and removing stops
  - the Office place changed by the Super Admin only

  Update `access.test.sql`'s permission counts if they change.
- **Vitest**, a test beside the itinerary module in `lib`, like `maintenance.test.ts`. It checks the number check and format, the clash warnings, applying a waypoint order (including Finish at the last stop) and the editable rule across Manila midnight.
- **PDF**, a case in `lib/pdf/documents.test.ts`. It checks that A4 and A6 render the names, vehicle, stops, Instructions as "Note:", the blank Status, Prepared by and Received by, and that 10 stops on A6 run to a second page.
- Google isn't called in tests. The Server Action stays a thin call; reading the reply is in the pure module.

## Out of Scope

- A map on screen.
- Tracking stop status in the app. Status is filled in by hand on paper.
- Working out times from travel time.
- Traffic-aware ordering and departure-time traffic.
- Drivers signing in to see their itineraries.
- Copying an itinerary, or repeating itineraries.
- More than 10 stops, or splitting a long day automatically.
- One Maps link for the whole day (Maps URLs take too few stops on mobile).
- Landline contact numbers.
- Linking an itinerary to inventory releases, payroll or attendance.

## Further Notes

- **Before building the Google tickets:** check against Google's own docs (`developers.google.com`, blocked in the research session) the items `research.md` marks Unverified:
  - the free monthly limits and prices for Autocomplete, Place Details Essentials and Compute Routes
  - the waypoint limit with `optimizeWaypointOrder`
  - that a billing account is required

  Expected use is about 5 itineraries a day with 8 stops, which stays within the free limits.
- The owner prints on A4 and A6. A6 is small; the PDF runs to more pages there.
- The developer adds the Google keys to `.env.local`. Keys never go in chat or commits.
- Suggested ticket order:
  1. the database and module
  2. the pages, list and form without Google
  3. the PDF
  4. Google places and the Office place
  5. Suggest order
  6. Help and docs
