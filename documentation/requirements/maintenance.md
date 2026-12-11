# Maintenance

MAINT-* (vehicles, machines and computers).

Status: **Settled** (agreed), **Built** (settled and in the code), **Open** (needs an answer), **Deferred** (agreed to decide later). Terms in **bold** are defined in [CONTEXT.md](../CONTEXT.md). [Back to the index](../REQUIREMENTS.md).

Find a requirement by its ID: each has its own heading below.

| ID | Topic | Status |
|---|---|---|
| MAINT-1 | Maintenance page | Built 2026-11-14 |
| MAINT-2 | Equipment panel | Built 2026-11-14 |
| MAINT-3 | Equipment records | Built 2026-11-14 |
| MAINT-4 | Permissions | Built 2026-11-14 |
| MAINT-5 | Next maintenance date | Built 2026-11-14 |
| MAINT-6 | Problems and repairs | Built 2026-11-14 |
| MAINT-7 | Service history | Built 2026-11-14 |
| MAINT-8 | Out of service | Built 2026-11-14 |
| MAINT-9 | List order | Built 2026-11-14 |
| MAINT-10 | Archived equipment | Built 2026-11-14 |
| MAINT-11 | Reminders | Deferred 2026-11-14 |
| MAINT-12 | Equipment photos | Built 2026-11-14 |
| MAINT-13 | Categories | Built 2026-11-20 |
| MAINT-14 | Fuel type and mileage | Built 2026-11-20 |
| MAINT-15 | Next-due mileage | Built 2026-11-20 |
| MAINT-16 | Scheduled maintenance | Built 2026-11-20 |
| MAINT-17 | Reported problems | Built 2026-11-20 |
| MAINT-18 | Passenger car PMS schedule | Built 2026-11-20 |

## MAINT-1: Maintenance page

**Status:** Built 2026-11-14

- A **Maintenance** page sits directly below **Employees** in the main navigation.
- One list covers vehicles, office equipment and field equipment, in the categories of MAINT-13.

## MAINT-2: Equipment panel

**Status:** Built 2026-11-14

- Selecting equipment opens its details in a panel on the Maintenance page.
- The panel takes up the full screen on phones.
- It shows the last repair date, the next maintenance due date, open problems and service history.

## MAINT-3: Equipment records

**Status:** Built 2026-11-14

- Maintenance starts with an empty equipment list.
- Admins add one record per physical unit by hand.
- Name and category are required.
- Make and model, location and an identifier (such as a plate number, serial number or asset tag) are optional.
- Vehicles also need a fuel type (MAINT-14).

## MAINT-4: Permissions

**Status:** Built 2026-11-14

- Maintenance View opens the page.
- Create lets admins add equipment and report problems.
- Edit lets them update equipment, log or correct work, and close a report with a reason when no repair is needed.
- Archive lets them retire equipment and keep its history (REC-1).
- The Super Admin gives access through roles or grants.
- The starter Admin role has no Maintenance permissions.

## MAINT-5: Next maintenance date

**Status:** Built 2026-11-14

- The admin enters the next maintenance date when adding equipment and can update it when logging scheduled maintenance.
- A repair leaves the date alone.
- Equipment without a due date or next-due mileage shows **Not scheduled**.
- Vehicles can also fall due by mileage (MAINT-15).

## MAINT-6: Problems and repairs

**Status:** Built 2026-11-14

- A unit can have several open problems.
- An admin can log a repair on its own or select all the reported problems it fixed.
- Saving the repair adds it to the service history and closes the selected problems.
- Other open problems stay visible.
- A report closed without a repair does not count toward the last repair date.

## MAINT-7: Service history

**Status:** Built 2026-11-14

- The service history includes repairs and scheduled maintenance.
- Each entry records the type of work, completion date and what was done.
- The technician or shop and cost are optional.
- Each entry can have multiple PDF or photo receipts.
- Maintenance View can open them, and Maintenance Edit can attach them later or replace a mistaken upload.

## MAINT-8: Out of service

**Status:** Built 2026-11-14

- Admins can mark equipment **Out of service** and put it back in service when ready.
- A unit can stay in service with an open problem.

## MAINT-9: List order

**Status:** Built 2026-11-14

- The list puts equipment that **Needs repair** or is **Overdue** first, followed by **Due today** and **Due soon** (in the next 30 days).
- Repair and maintenance flags can appear together.
- For vehicles, the more urgent of the date and mileage flags shows (MAINT-15).
- The list has category and status filters.

## MAINT-10: Archived equipment

**Status:** Built 2026-11-14

- The **Archived** view keeps retired equipment, its service history and receipts.
- Admins with Maintenance Archive can restore equipment to the main list.

## MAINT-11: Reminders

**Status:** Deferred 2026-11-14

- Dashboard and email reminders are deferred.
- The first release shows due-date flags on the Maintenance page (MAINT-9).

## MAINT-12: Equipment photos

**Status:** Built 2026-11-14

- The equipment list uses a photo carousel.
- Create lets admins upload one optional equipment photo when adding a unit.
- Edit lets them upload, replace or remove that photo.
- Maintenance View can open it.
- Photos and receipt images accept JPG, PNG and WebP.
- Receipts also accept PDF.
- Each file can be up to 6 MB.

## MAINT-13: Categories

**Status:** Built 2026-11-20

- Categories sit in three groups, shown as headings in the category dropdown and filter.
- **Vehicles**:
- Passenger car, Motorcycle, Utility vehicle.
- **Office equipment**:
- Computer, Printer, Air conditioner.
- **Field equipment**:
- Generator set, Welding machine.
- Units saved as Vehicle become Passenger cars.

## MAINT-14: Fuel type and mileage

**Status:** Built 2026-11-20

- Each vehicle has a **Fuel type** (Gasoline or Diesel), required when adding one.
- Admins can enter a starting **Odometer reading** when adding a vehicle.
- A reading is required when logging scheduled maintenance on a vehicle, and optional on a repair.
- The highest reading is the latest.

## MAINT-15: Next-due mileage

**Status:** Built 2026-11-20

- A vehicle can have a **Next-due mileage**.
- It is **Overdue** once the latest reading reaches it and **Due soon** within 1,000 km of it.
- It is due by date or mileage, whichever comes first.
- Without a reading or a next-due mileage, only the date flags apply.

## MAINT-16: Scheduled maintenance

**Status:** Built 2026-11-20

- Logging scheduled maintenance on a passenger car means choosing the **PMS mileage**, a multiple of 5,000 km.
- The form suggests the step after the last PMS, or the step nearest above the latest reading when there is none.
- The admin can change it.
- The **Service checklist** shows only the tasks due at that step for the car's fuel type (MAINT-18), and asks for the fuel type first if the car has none.
- Every task needs a mark:
- Done, Not done, Found a problem or Not applicable.
- The form suggests the next due date as today + 6 months and the next-due mileage as the reading + 5,000 km.

## MAINT-17: Reported problems

**Status:** Built 2026-11-20

- Found a problem asks for a short description and opens a **Reported problem** on the car.
- A logged checklist keeps its tasks as they were that day.
- Admins with Maintenance Edit can correct the marks, never the tasks.
- Changing a mark away from Found a problem leaves its problem open.
- Repairs have no checklist.
- Motorcycles, utility vehicles and the other categories have no checklist yet.

## MAINT-18: Passenger car PMS schedule

**Status:** Built 2026-11-20

### How the schedule works

- The passenger car PMS schedule.
- A task is due when the PMS mileage is a multiple of its interval.
- Replace wins over Check when both are due, and the schedule repeats every 40,000 km.

### Gasoline

- Gasoline: engine oil and oil filter replaced every 5,000.
- Air filter and cabin filter checked every 5,000 and replaced every 20,000.
- Battery and terminals, lights and signals, wipers and washer fluid, and tire pressure and tread checked every 5,000.
- Coolant checked every 5,000 and replaced every 40,000.
- Tire rotation every 10,000.
- Brake pads and discs, and suspension and steering, checked every 10,000.
- Transmission and power steering fluid, and brake fluid, checked every 10,000 and replaced every 40,000.
- Belts and hoses checked every 20,000.
- Spark plugs checked every 20,000 and replaced every 40,000.
- Fuel filter replaced every 40,000.

### Diesel

- Diesel: the same, without spark plugs, with the fuel filter replaced every 20,000, and the water separator drained and checked every 5,000.
