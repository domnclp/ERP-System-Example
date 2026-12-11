# 01: Create and list itineraries

**What to build:** An admin with Itinerary Create makes an itinerary for today or a later date. They pick one or more active employees, an optional vehicle, an optional Departure time, and 1 to 10 stops. Each stop has a purpose, a contact person and an 09 mobile number, plus an optional time and Instructions. The itinerary appears on the Itinerary list. No Google yet. Spec: `../spec.md` › Making an itinerary, Stops, Access, Data.

**Blocked by:** None (can start immediately)

**Status:** done

**Model:** Opus (migration and RLS)

**Docs to update:**
- New `documentation/requirements/itinerary.md` (ITIN-*), indexed in `REQUIREMENTS.md`
- `requirements/system-access.md` ACC-5 and ACC-7
- `architecture/` database tables (three tables, the save function)
- A `DESIGN.md` topic for the itinerary form

- [x] Migration:
  - adds the `itinerary` module (View, Create, Edit, Archive, Export) and the full module for the Logistics Head and Logistics Assistant
  - adds the itineraries, itinerary people and itinerary stops tables, with RLS on `has_permission('itinerary', …)` and delete revoked
- [x] Guard triggers:
  - refuse a date before today in Manila
  - refuse more than 10 stops
  - refuse a contact number that isn't `09` plus 9 digits
  - refuse a vehicle that isn't in a vehicle category
  - refuse an employee who is separated
- [x] One save function writes the itinerary, its people and its stops together. It records the admin who prepared it.
- [x] Itinerary View reads the names of the employees and vehicles on an itinerary without Employees or Maintenance access.
- [x] Pure itinerary module in `lib`, with tests beside it:
  - mobile number cleanup, check and format ("0917 123 4567")
  - the stop limit message
  - the editable rule in Manila time
- [x] Sidebar link after Maintenance, shown with Itinerary View.
- [x] List page: newest date first, showing date, people, vehicle and stop count, with an `EmptyState`.
- [x] New-itinerary page, with errors in plain words: "Pick today or a later date.", "Enter a mobile number like 0917 123 4567.", "An itinerary holds at most 10 stops. Make a second itinerary."
- [x] pgTAP `itinerary.test.sql`: grants, RLS with and without each action, each guard, delete refused, the save function. Update `access.test.sql` counts if they change.
- [x] `npm run db:types`, typecheck, lint, `npm test`, `npm run test:db`, `npx next build` pass.
