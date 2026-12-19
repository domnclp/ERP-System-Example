# Records

REC-* (employees, departments and other records).

Status: **Settled** (agreed), **Built** (settled and in the code), **Open** (needs an answer), **Deferred** (agreed to decide later). Terms in **bold** are defined in [CONTEXT.md](../CONTEXT.md). [Back to the index](../REQUIREMENTS.md).

Find a requirement by its ID: each has its own heading below.

## Records

| ID | Topic | Status |
|---|---|---|
| REC-1 | Delete and archive | Settled 2026-11-13, changed 2026-11-27 |
| REC-2 | Departments | Built |
| REC-3 | Sensitive fields | Built, changed 2026-12-16 |
| REC-4 | Audit log | Built, changed 2026-12-19 |
| REC-5 | Employee information | Built, changed 2026-12-15 |
| REC-6 | Managing employees | Built, changed 2026-12-15 |
| REC-7 | Personal details | Built |
| REC-8 | Certificate of employment | Built |
| REC-9 | Employee privacy | Settled 2026-12-14 |

## REC-1: Delete and archive

**Status:** Settled 2026-11-13, changed 2026-11-27; built: departments, roles, archived accounts, archived employees (2026-12-09) and inventory items; the rest is archive only

- **Delete** only what was never used, and **archive** the rest ([adr/0003](../adr/0003-delete-only-unused.md); changed 2026-11-13, Super Admin).
- A record is used once anything refers to it, archived rows included, and from then on it can only be archived. Archived accounts are the one exception (below).
- The Delete permission covers both.
- **Delete** shows next to **Archive** while a record is unused, and on its archived list too. A department or role shows Delete only on its archived list, so it is archived first (2026-12-09).
- Deletes are in the audit log (REC-4).
- After the **retention period**, a separated employee's personal details are cleared and the record stays (REC-9, 2026-12-14).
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

**Status:** Settled 2026-12-14, built; changed 2026-12-16 (eye button on Remittances)

- **Government ID numbers**, home address and birthday can be read only with Employees View or Payroll View. Attendance View alone can't read them. The database enforces this.
- No new permission. Daily rates already need Payroll View. No bank details are kept.
- On screen, a government ID number shows only its last four digits, on the Year-end and Remittances pages too. The employee's page and each Remittances list have an eye button that shows them in full. Downloads and PDFs carry the full number.
- Cutoff exports and payslip PDF downloads are recorded, as report downloads already are.
- A screen's search finds a government ID number by its last four digits. A TIN's branch code (its last three digits) stays shown, and the four digits before it are the ones shown and searched.

## REC-4: Audit log

**Status:** Settled 2026-12-14, built; period changed to 5 years 2026-12-14 (REC-9), removal not built; sign-in setup changes added 2026-12-19

- The **audit log** records who changed what and when, with the old and new values, for example "Maria changed Juan's daily rate from ₱600.00 to ₱700.00".
- Logged: employees, personal details, daily rates, roles, permissions, accounts, the Employer, cutoff status, every delete, and what changes pay (minimum wages, contribution and tax tables, adjustments, cash advances, government loans, previous-employer pay, leave entitlements, holidays, payroll settings).
- Changes are logged, viewing is not.
- Also logged: deliveries, maternity leave, confidential leave days, 13th month payments and second-step resets. Attendance days have their own trail, not this log. An itinerary's people and stops are rewritten on each edit, so their deletes are not logged.
- Also logged, since 2026-12-19: a change to an admin's own sign-in setup (ACC-2). A **security key** or **authenticator code** added or removed, and a **password** set or changed, each make one entry that names the account and its admin, for example "Maria added a security key to the account Maria: Name Blue key". Supabase Auth makes these changes, and the database logs them itself, so a stolen sign-in can't add a key or set a password without an entry. A **second-step reset** keeps its one entry: the keys and password it clears aren't logged one by one.
- Nobody can edit or delete an entry, except the yearly clearing (REC-9). Audit View reads the log, from the **Audit log** button on the Admins screen (between Archived and Add account), not the sidebar, so a role also needs Users View to reach it. The Super Admin has it, and gives it to no other role unless they choose to.
- Entries are kept 5 years from the day they're written, then removed by the yearly clearing (REC-9). Nothing is removed automatically.
- The **data protection officer** is Juan Dela Cruz, the Super Admin, until the company names someone else.

## REC-5: Employee information

**Status:** Built, with the ZIP code and RDO code (2026-12-15) and the name extension (2026-12-16).

### Details and lists

- An employee may have a **name extension** (Jr., Sr., III), up to 10 characters (2026-12-16). Every full name the app, its PDFs and the audit log show puts it after the last name: "San Juan Jr., Lucio Reyes". The Certificate of Compensation (BIR 2316) and the Alphalist DAT have no box for it, so it follows the last name there too. The CSVs don't change.
- The **contact number** is a mobile number. It can be typed any way: 0917 123 4567, 9171234567, 639171234567 or +63 917-123-4567, with or without spaces, dashes, dots or brackets. It's saved and shown as +63 917 123 4567. Anything that isn't a mobile number is refused (2026-12-16). A number saved before 2026-12-09 must be fixed the next time the employee's contact details are edited.
- Employee information is **department**, **job designation** (renamed from position), **birthday**, **home address**, **hire date** (payroll counts days from it) and **employment type**, all required.
- The home address has a **ZIP code**, 4 digits, required (2026-12-15). An employee saved before then must get one the next time they're edited.
- The employee's **RDO code**, up to 3 digits, is optional and sits beside the TIN (2026-12-15).
- The job designation is picked from the department's list, so it always belongs to the employee's department; an archived designation can't be newly picked, and an employee already holding one keeps it (2026-11-25).
- A job that isn't listed is added from the form with **Add new**, by anyone with Employees Create: it joins the picked department's list and is selected.
- Its name is 1 to 80 characters and unique among the department's active designations.
- Employment type is Regular, Contractual or Project-based (renamed from Part-time: it means a short-term engagement, 2026-11-21), required with no default.
- It's shown as a coloured tag, like a department's, in a column with a filter on Employees and on the payroll register (2026-12-16).
- Only a regular pays SSS, PhilHealth, Pag-IBIG and withholding tax, and only a regular's daily rate must be at least the minimum wage (PAY-4, PAY-14, PAY-24). Leave is the same for every type (owner, 2026-12-16; from 2026-11-21 the type was a label only, and before that non-regulars had none of these, leave included).
- Someone becomes Regular only when their daily rate is at or above the minimum wage. A regular stops being one only once the month is settled: while the month's first cutoff took their contributions and its second isn't approved, the change is refused ("Approve this month's second cutoff first: the first cutoff took their contributions as a regular.").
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

**Status:** Built, with government ID numbers optional (2026-12-15).

- Employees can be added, edited, archived and restored, and deleted while never used (REC-1). Delete is on the Archived employees list, for anyone with Employees Delete; a used employee is refused with the reason (2026-12-09).
- Someone with attendance, a cash advance or an adjustment in a cutoff that isn't approved yet can't be archived; they're marked Separated until it is.
- Each has an SSS, PhilHealth, Pag-IBIG MID and TIN **government ID number**, accepted with or without dashes and stored in their printed form. Each is optional (2026-12-15, was required from 2026-11-12): a new hire often has no TIN yet, and refusing them blocks their pay.
- An employee with a missing government ID number is paid and has contributions taken as usual. A regular's employee page warns about each missing number until it is filled. A contractual or project-based employee's doesn't: they pay no contributions or tax (2026-12-16). The payroll register flags a regular's missing numbers after their name, and remittances and the year-end reports flag them before filing (2026-12-16).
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

## REC-8: Certificate of employment

**Status:** Built 2026-12-14

- A **certificate of employment** is printed from the employee's page, for active, separated and archived employees, by anyone with Employees View. It's a one-page A4 PDF. Its layout is the Super Admin's pick of 2026-12-16, in the brand's colours ([design](../design/pdfs.md)).
- It states the employee's full name, job designation and hire date as a full date. Someone who still works here "has been employed … since <hire date>"; a separated employee "was employed … from <hire date> to <last day of work>". It never states the reason for leaving, even on request.
- "Ms" for female, "Mr" for male, and no honorific when sex isn't set (REC-7).
- **Include monthly pay**, for admins with Payroll View only, adds "Monthly pay: ₱X": the usual monthly salary, the daily rate on the print date × 26. Without a daily rate that day it isn't printed.
- The letterhead has the logo and the Employer page's business name, address, phone numbers and email (PAY-25). The Approved by signatory's printed name and "Proprietress / General Manager" sit under a blank space to sign by hand. "Issued on <d Month yyyy> at Sample City" uses the print's date in Manila.
- Each print gets a **certificate number**, the print year and a count within it (2026-0013), in the footer, and is saved with who printed it, when, and whether it showed pay. A reprint is a new print with a new number.
- **Mark as released** saves who handed it over and when, once, after a confirm. Prints are never changed otherwise, deleted or archived. The employee page lists the prints, newest first. Opening a print again, or reloading it, shows the same print and saves no new one.
- A certificate needs a hire date. The request date and the 3-day deadline (LA 06-2020) aren't tracked.

## REC-9: Employee privacy

**Status:** Settled 2026-12-14 (Super Admin, without a lawyer). Not built.

From the Data Privacy Act (RA 10173). NPC registration is deferred ([open questions](open-questions.md#deferred-decisions)).

- **Privacy notice** (Sec. 16(b)): a page in the Employees Menu, for Employees View, in Tagalog first, then English, with a print button. It says what is kept and why, who sees it, where it is kept (the cloud database in Singapore, Google Drive and paper), the **retention period**, the face template, the employee's rights and the **data protection officer**. It ends with a signature block and the **face consent** line.
- Each employee signs a printed copy before their record is entered. The paper goes in their 201 file and a scan goes in the "Privacy notices" Shared Drive in the business Google Workspace, which only the data protection officer and HR can open. Name the scan by employee number and date (`2019001 2027-01-05.pdf`). The system doesn't record it.
- **Face consent** is required to work here. The face template is saved once, when the face is registered on the terminal; each punch records only the time. The attendance clerk removes the face template from the terminal on the last day of work.
- **Retention period** (Sec. 11(e)): 5 years after the year-end BIR filing for the employee's last year of work, matching BIR's 5 years from the filing deadline (RA 11976, amending NIRC Sec. 235). A last day of 31 March 2028 is kept until 31 January 2034.
- **Yearly clearing**, each February, by the Super Admin after a confirm. It lists separated employees past their retention period and clears their personal details. The name becomes the employee number. Government ID numbers, home address, birthday, contact number, sex, civil status and personal details are blanked. Pay, attendance and 13th month amounts stay, so closed years still add up. Active employees are never cleared. Audit log entries older than 5 years are removed (REC-4). Build it before February 2033, when the first period can end.
- **Files and paper:** payroll downloads go only in a business Shared Drive, one folder per payroll year, never on a personal computer. Paper (201 files, signed notices, Written consent) is boxed by year. At the yearly clearing, the folder and box whose 5 years ended are deleted and shredded: 2028's in February 2034. Supabase's daily backups drop the cleared data on their own.
- **A copy of an employee's record** (Sec. 16(c), Sec. 18): a one-employee PDF from the employee page, in English. It has their details and personal details with full government ID numbers, daily rate history, leave allowances and maternity leave, cash advances, adjustments, government loans and previous-employer pay, certificate prints, one line per payslip (cutoff, gross, net) with that cutoff's attendance totals, and a total for each year. Full payslip PDFs are downloaded separately. It needs Employees View and Payroll View, and each print is recorded as a download (REC-3).
