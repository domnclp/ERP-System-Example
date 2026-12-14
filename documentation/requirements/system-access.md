# System and access

SYS-* (the system) and ACC-* (accounts and access).

Status: **Settled** (agreed), **Built** (settled and in the code), **Open** (needs an answer), **Deferred** (agreed to decide later). Terms in **bold** are defined in [CONTEXT.md](../CONTEXT.md). [Back to the index](../REQUIREMENTS.md).

Find a requirement by its ID: each has its own heading below.

## The system

| ID | Topic | Status |
|---|---|---|
| SYS-1 | What the system is | Settled |
| SYS-2 | Modules | Settled |
| SYS-3 | Size | Settled |
| SYS-4 | Website and language | Settled |
| SYS-5 | Search engines | Built |
| SYS-6 | Starting data | Settled |
| SYS-7 | Hosting cost | Settled |
| SYS-8 | Developer and stack | Built |
| SYS-9 | Development data | Built |
| SYS-10 | Who does what | Open |
| SYS-11 | Help pages | Built |

## Accounts and access

| ID | Topic | Status |
|---|---|---|
| ACC-1 | Invite-only accounts | Built |
| ACC-2 | Sign-in | Built |
| ACC-3 | Accounts and employee records | Built |
| ACC-4 | The Proprietress | Settled |
| ACC-5 | Roles and permissions | Built |
| ACC-6 | Grants | Built |
| ACC-7 | Starter roles | Built |
| ACC-8 | Database enforcement | Built |
| ACC-9 | Authenticator reset | Reset built; second Super Admin chosen |
| ACC-10 | Archiving accounts | Built |
| ACC-11 | Idle sign-out | Deferred to Pro |
| ACC-12 | Session length | Open |
| ACC-13 | Payroll sign-in step | Settled |
| ACC-14 | Site protection | Open |
| ACC-15 | Admin management | Built |

## SYS-1: What the system is

**Status:** Settled

- A private internal web system for Example ERP (government procurement services, Philippines), replacing manual Excel work.

## SYS-2: Modules

**Status:** Settled

- Modules, in order: payroll first, then inventory; maintenance of vehicles, machines and computers; employee records; documents; audit.

## SYS-3: Size

**Status:** Settled

- About 120 **employees**; 10-20 **admins** use the system.

## SYS-4: Website and language

**Status:** Settled

- A website only, usable on phones; no native app.
- English only.

## SYS-5: Search engines

**Status:** Built

- Hidden from search engines (noindex on every page).

## SYS-6: Starting data

**Status:** Settled

- Start fresh: no import of past Excel payroll.
- Current employees and rates are entered new.

## SYS-7: Hosting cost

**Status:** Settled

- Hosting costs at most $100 a month:
- Vercel Pro + Supabase Pro in Singapore, about $45 ([adr/0002](../adr/0002-vercel-and-supabase-cloud-not-aws.md)).

## SYS-8: Developer and stack

**Status:** Built

- One developer (the Super Admin), TypeScript throughout:
- Next.js 16, React, Supabase.

## SYS-9: Development data

**Status:** Built

- Development uses local Supabase with fake data; real payroll data never sits on a laptop.

## SYS-10: Who does what

**Status:** Open

- Which admins do what day to day (entering attendance, checking payslips, approving payroll), so roles and permissions fit the real work.
- To be gathered from each admin before go-live.

## SYS-11: Help pages

**Status:** Built: the frame, search, and four Payroll pages (introduction, Run a cutoff, Deductions, Holidays and rest days), and four Inventory pages (introduction, Receive and release, Counts, Fixing mistakes; 2026-12-06), and three Itinerary pages (Make an itinerary, Put the stops in order, Print it; 2026-12-09); ten more Payroll pages to come

- **Help**: how-to pages inside the app, one chapter per module, each split into pages of short steps, worked examples, special cases and rules still being decided.
- A chapter shows only to admins who can view its module, and the sidebar's Help link only when they can see one chapter (Super Admin, 2026-11-22).
- The Payroll chapter comes first, then Inventory, then Itinerary; Payroll's deduction tables are read live, so Help never disagrees with payroll.

## ACC-1: Invite-only accounts

**Status:** Built

- Accounts are invite-only: only the **Super Admin** creates them; nobody registers ([adr/0004](../adr/0004-invite-only-accounts-created-by-super-admin.md)).

## ACC-2: Sign-in

**Status:** Built (Google sign-in not yet tried with a real Google account)

- Admins sign in with their Google account, then a 6-digit **authenticator code**; every admin, no exceptions ([adr/0005](../adr/0005-google-sign-in-plus-authenticator-code.md)).
- First sign-in sets up the authenticator from a QR code, shown in the app as "Example ERP".

## ACC-3: Accounts and employee records

**Status:** Built

### Linking

- Each account is linked to its employee record, except people not on the employee list (the **Proprietress**, and the Super Admin if not on payroll).
- The Super Admin can link or change any active account's employee record afterwards, their own included, and the database refuses it for anyone else, Users Edit included; a record already linked to another account, even an archived one, can't be picked.

### Own attendance and decisions

- Nobody enters or decides their own attendance: the database refuses any entry, change, archive or decision on a day of the employee linked to the admin's account, the Super Admin included (field staff spec D21).
- The sheet shows "You can't enter or decide your own attendance. Ask another admin with Attendance access." in place of its controls.
- Fill in present days skips their days and says how many; the import lists their rows as row problems and imports the rest.
- Only the Super Admin decides the days of an employee who is also an admin (not the Super Admin), so the Logistics Head and Logistics Assistant can type each other's days but not decide them.
- Bale decisions aren't covered.

## ACC-4: The Proprietress

**Status:** Settled

- The Proprietress has an ordinary admin account whose access the Super Admin chooses.
- Signing payslips for the Employer (PAY-25) gives no access.

## ACC-5: Roles and permissions

**Status:** Built

- Access is by **role**: each role has **permissions** per **module** (View, Create, Edit, Delete, Approve, Export).
- **Attendance** is its own module beside Payroll, with View, Create, Edit, Archive and Approve and no Export.
- Attendance View opens the Attendance pages, every employee's sheet and Unused punches, and reads cutoffs, employees, departments, job designations, holidays and the work schedule.
- Create enters days, imports and fills in present days.
- Edit corrects days.
- Archive archives them.
- Approve decides day requests, late, undertime and overtime.
- Attendance never reads pay: rates, payslips, adjustments, cash advances and the Payroll pages stay Payroll.
- Payroll View still reads attendance.
- **Itinerary** has View, Create, Edit, Archive and Export and no Approve (ITIN-1). Itinerary View reads the names of the employees and vehicles on an itinerary without Employees or Maintenance access.
- When Attendance was added, every role and admin got an Attendance grant for each Payroll grant they had, and the Logistics Head and Logistics Assistant roles got the full module.
- Roles can be created, renamed, changed, archived and restored, and deleted while no account holds them (REC-1); the Super Admin role always has everything and can't be archived or deleted.
- Archiving a role that admins hold warns first and names them: they keep their accounts but lose every permission until they get another role.

## ACC-6: Grants

**Status:** Built; delete not built

- A **grant** gives one admin a permission on top of their role, optionally until an expiry date.
- The screens call it an "extra permission".
- It can be deleted at any time (REC-1).

## ACC-7: Starter roles

**Status:** Built

- Starter roles:
- Super Admin, and Admin (employees view, create, edit, archive; payroll view, create, edit; attendance view, create, edit).
- Approving and exporting payroll stay with the Super Admin.
- Payroll View and Attendance View also read employee and department records, which their screens and reports need.
- Fifteen more roles are named after the heads and office staff.
- They start with no permissions, except the Logistics Head and Logistics Assistant, who have the full Attendance and Itinerary modules (ACC-5):
- Logistics Head, Logistics Assistant, Finance Head, Finance Assistant, Sales Manager, Senior Document Processor, Document Processor, Bidding Officer, Fabrication Head, Operations Manager, Operations Assistant Manager, Inventory Manager, Production Head, Procurement Head and Project Coordinator.
- The Super Admin gives a role to an account; a designation never sets anyone's role.

## ACC-8: Database enforcement

**Status:** Built

- The database itself enforces access, and nothing is readable until the authenticator code is entered ([adr/0001](../adr/0001-database-enforces-access-with-rls.md)).

## ACC-9: Authenticator reset

**Status:** Reset built; second Super Admin chosen 2026-12-14, not yet added (security week ticket 02)

- The Super Admin can reset an admin's authenticator (lost phone).
- Reset reports success after Auth clears every factor.
- Keep at least two Super Admins so access can always be recovered.
- The second is the Recovery Super Admin: the business's infrastructure owner account, signed in only when the everyday Super Admin can't get in (2026-12-14).
- If no Super Admin can sign in, the developer clears the authenticator with `scripts/reset-authenticator.mjs` (GO-LIVE.md).

## ACC-10: Archiving accounts

**Status:** Built

- Archiving keeps the account record and blocks sign-in.
- If Auth fails to block sign-in, the Super Admin can retry from the archived account's detail page.
- Restoring an account or re-adding its email clears the old authenticator and unblocks sign-in before the account becomes active.
- Deleting an archived account:
- REC-1.

## ACC-11: Idle sign-out

**Status:** Deferred to Pro

- Sign out after 1 hour without activity, once on the Supabase Pro plan.

## ACC-12: Session length

**Status:** Open

- A fixed maximum session length (for example 12 hours).

## ACC-13: Payroll sign-in step

**Status:** Settled

- Payroll screens are not locked behind an extra sign-in step for now.

## ACC-14: Site protection

**Status:** Open

- Cloudflare Access (or Vercel Firewall) in front of the site, so strangers can't reach the sign-in page.

## ACC-15: Admin management

**Status:** Built

- Admin management: the Admins list shows each admin's role, employee record and sign-in state, and opening one shows their access by module.
- Only the Super Admin can change a role or extra permissions (never on their own account) and the employee record, their own included (ACC-3).
- Adding an account has its own page.
- The Roles page describes the Super Admin role instead of showing a locked grid; other roles show a summary until Edit permissions.
