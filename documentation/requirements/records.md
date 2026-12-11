# Records

REC-* (employees, departments and other records).

Status: **Settled** (agreed), **Built** (settled and in the code), **Open** (needs an answer), **Deferred** (agreed to decide later). Terms in **bold** are defined in [CONTEXT.md](../CONTEXT.md). [Back to the index](../REQUIREMENTS.md).

Find a requirement by its ID: each has its own heading below.

## Records

| ID | Topic | Status |
|---|---|---|
| REC-1 | Delete and archive | Settled 2026-11-13, changed 2026-11-27 |
| REC-2 | Departments | Built |
| REC-3 | Sensitive fields | Deferred |
| REC-4 | Audit log | Deferred |
| REC-5 | Employee information | Built |
| REC-6 | Managing employees | Built |
| REC-7 | Personal details | Built |

## REC-1: Delete and archive

**Status:** Settled 2026-11-13, changed 2026-11-27; built: departments, roles, archived accounts, archived employees (2026-12-09) and inventory items; the rest is archive only

- **Delete** only what was never used, and **archive** the rest ([adr/0003](../adr/0003-delete-only-unused.md); changed 2026-11-13, Super Admin).
- A record is used once anything refers to it, archived rows included, and from then on it can only be archived. Archived accounts are the one exception (below).
- The Delete permission covers both.
- **Delete** shows next to **Archive** while a record is unused, and on its archived list too. A department or role shows Delete only on its archived list, so it is archived first (2026-12-09).
- Deleting isn't logged until the audit log is built (REC-4).
- What may be deleted, and what never is, is listed below.

### Deletable while unused

- an archived department no employee belongs to, active or archived, with its job designations
- an archived role that no account, active or archived, holds (never the Super Admin role)
- any archived account (Super Admin, 2026-11-27), unless it signs payslips for the Employer; this removes its sign-in and frees the email for a new invite. One that never did anything goes completely, with its extra permissions and theme. One that entered, checked or decided anything leaves every list, and those records keep its name
- an extra permission, at any time
- an employee never in a cutoff (no attendance, overtime, cash advance, adjustment or payslip) and never linked to an account, with their daily rates, leave entitlements, previous-employer pay, personal details and deliveries; needs only Employees Delete
- a daily rate nobody was paid with (PAY-2)
- a holiday whose date isn't in an Approved or Locked cutoff
- a cutoff that never left Open and has nothing in it
- an adjustment or cash advance an admin entered, while its cutoff is Open
- a contribution table, withholding table or minimum wage version no approved cutoff has used (PAY-4, PAY-24)
- an inventory item on no movement line (cancelled ones included) and no count; a change-log mention doesn't count (INV-4, 2026-12-06)

### Never deleted

- payslips, cutoff history, Approved and Locked cutoffs
- attendance, overtime, anything that came from a request
- the Employer and the payroll settings

## REC-2: Departments

**Status:** Built

### The list and colours

- **Departments** are an editable list.
- The system comes with the company's 9:
- Logistics, Finance and Accounting, Sales, Fabrication, Operations, Inventory, Printing, Production and Construction, each with its own list of **job designations** (2026-11-25).
- Each department has a colour, one of the 8 chart colours that every chart and inventory category also uses (2026-12-09).
- A new department gets the first swatch no active department uses, or else the one used least; an admin with Employees Edit can change it on the Departments page.
- Two departments may share a swatch (2026-10-27).

### Job designations and field staff

- The Departments page lists each department's job designations:
- Employees Create adds one, Employees Edit renames one (for every employee who has it), and Employees Archive archives or restores one.
- Archiving a designation that active or on-leave employees hold is refused with their count, and a rename or restore to a name the department's active designations already use is refused (2026-11-25).
- An archived department takes no new or restored designations and no newly placed employees.
- Employees Archive archives a department and restores an archived one (2026-12-09).
- Employees Edit marks a job designation **Field staff** or removes the mark; the page shows a "Field staff" label beside marked ones.
- Logistics › Driver and Logistics › Liaison Officer start marked.
- Changing the mark leaves saved days as they were (2026-11-26).

## REC-3: Sensitive fields

**Status:** Deferred

- Extra protection for sensitive employee fields (government ID numbers, bank details, rates).

## REC-4: Audit log

**Status:** Deferred

- Audit log scope: what is logged, who can see it, how long it is kept.

## REC-5: Employee information

**Status:** Built

### Details and lists

- The **contact number** is a mobile number written exactly as +63 9XX XXX XXXX, for example +63 917 123 4567; anything else is refused (2026-12-09). A number saved before then must be fixed the next time the employee's contact details are edited.
- Employee information is **department**, **job designation** (renamed from position), **birthday**, **home address**, **hire date** (payroll counts days from it) and **employment type**, all required.
- The job designation is picked from the department's list, so it always belongs to the employee's department; an archived designation can't be newly picked, and an employee already holding one keeps it (2026-11-25).
- A job that isn't listed is added from the form with **Add new**, by anyone with Employees Create: it joins the picked department's list and is selected.
- Its name is 1 to 80 characters and unique among the department's active designations.
- Employment type is Regular, Contractual or Project-based (renamed from Part-time: it means a short-term engagement, 2026-11-21), a label only that no pay rule depends on, required with no default, shown as a column with a filter on Employees and on the payroll register.
- Tables list active people first and on-leave or separated people at the bottom.

### Status and separation

- **Status** is Active, On leave or **Separated** (renamed from Resigned, 2026-11-21):
- Separated means the job ended for any reason, whether resignation, dismissal, AWOL, end of contract or retirement.
- Separated needs a **Reason** (Resigned, End of contract, Dismissed, AWOL, Laid off, Retired or Deceased) and a **Last day of work**, on or after the hire date; both are shown on the employee page, and no pay rule depends on the reason.
- Active and On leave have neither, so going back to Active clears both.
- A new employee is always added as Active; the add form has no Status field, and status changes on the employee page (2026-12-09).
- No attendance can be entered after the last day of work, and the last day of work can't be set before attendance already entered.
- A separated employee is expected to attend up to and including their last day of work: their empty days show, and Fill in present days covers them (2026-11-24).

## REC-6: Managing employees

**Status:** Built

- Employees can be added, edited, archived and restored, and deleted while never used (REC-1). Delete is on the Archived employees list, for anyone with Employees Delete; a used employee is refused with the reason (2026-12-09).
- Someone with attendance, a cash advance or an adjustment in a cutoff that isn't approved yet can't be archived; they're marked Separated until it is.
- Each has SSS, PhilHealth, Pag-IBIG MID and TIN numbers, all required (2026-11-12), accepted with or without dashes and stored in their printed form.
- The **employee number** is AEP-<year of hiring>-<n>, for example AEP-2019-001, where n counts up within that year (archived employees included), and never changes (Super Admin, 2026-10-31; format 2026-11-21).
- When adding an employee, the admin may type an existing number in that form, for someone who already has one; it must not belong to another employee. Left blank, the next number for the hire year is given. The next given number follows the highest one in that year, typed ones included (2026-12-09).
- Deleting the newest employee of a year gives their number to the next one added.

## REC-7: Personal details

**Status:** Built

- **Personal details** decide statutory leave (PAY-27): **sex** (Female, Male), **civil status** (Single, Married, Widowed, Legally separated, Annulled, Solo parent), and for a solo parent the **solo parent ID number** and its expiry date.
- Solo parent is one choice in the civil status list, so a solo parent has no other civil status.
- Sex and civil status are fields in the employee form's Personal information, after Birthday.
- Each employee also has a list of **deliveries**: a date and a short note of what was received ("Birth certificate received"), never medical details.
- A delivery entered by mistake is archived, which stops it counting, and can be restored.
- A solo parent with no ID, or one past its expiry on today's date (Manila), shows a warning; nothing is refused for it.
- Anyone with Employees View sees sex and civil status and anyone with Employees Edit changes them (2026-11-25); deliveries and maternity leave stay with Payroll Approve, and the database refuses everyone else.
- None of it is copied into exports or logs (2026-11-24).
