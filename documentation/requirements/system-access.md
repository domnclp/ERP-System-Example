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
| ACC-9 | Second-step reset | Reset built; second Super Admin chosen |
| ACC-10 | Archiving accounts | Built |
| ACC-11 | Idle sign-out | Built |
| ACC-12 | Sign-in length | Built |
| ACC-13 | Payroll sign-in step | Settled |
| ACC-14 | Site protection | Settled |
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

**Status:** Built: the frame, search, and five Payroll pages (introduction, Run a cutoff, Deductions, Holidays and rest days, Questions for the accountant; 2026-12-11), and four Inventory pages (introduction, Receive and release, Counts, Fixing mistakes; 2026-12-06), and three Itinerary pages (Make an itinerary, Put the stops in order, Print it; 2026-12-09); ten more Payroll pages to come

- **Help**: how-to pages inside the app, one chapter per module, each split into pages of short steps, worked examples, special cases and rules still being decided.
- A chapter shows only to admins who can view its module, and the sidebar's Help link only when they can see one chapter (Super Admin, 2026-11-22).
- The Payroll chapter comes first, then Inventory, then Itinerary; Payroll's deduction tables are read live, so Help never disagrees with payroll.

## ACC-1: Invite-only accounts

**Status:** Built

- Accounts are invite-only: only the **Super Admin** creates them; nobody registers ([adr/0004](../adr/0004-invite-only-accounts-created-by-super-admin.md)).

## ACC-2: Sign-in

**Status:** Built (Google sign-in not yet tried with a real Google account). Moving to security keys ([adr/0011](../adr/0011-google-or-password-then-security-key.md)): adding a key, signing in with it, first-sign-in key setup, removing the authenticator app and passwords built 2026-12-18 on `localhost`; the cloud is still to come.

- Admins sign in with their Google account or their **password**, then the **second step**; every admin, no exceptions. The second step is a **security key** or a 6-digit **authenticator code**.
- First sign-in, and the next sign-in after a second-step reset, sets up a security key: the admin names it, then plugs in or taps it and enters its PIN, and goes straight in.
  - While the authenticator code is switched on, "Use an authenticator app instead" sets up the app from a QR code, shown in the app as "Example ERP". Once it's switched off, that choice says the authenticator app is switched off and to set up a security key.
- **Security key** (2026-12-18): an admin adds keys on the **Your account** page, opened from the sidebar beside Sign out. Each key gets a name, and the list shows each one's name and the date it was added.
  - Only keys that plug in or tap are offered, so Windows Hello and phones aren't. The key asks for its PIN when it's added and at every sign-in.
  - Removing a key asks first. Removing the admin's last second step (key or code) is refused with a message that says why.
  - While the admin's authenticator code is on, Your account says so. Once the admin has a key, they can remove the authenticator app, which asks first.
- **Fresh tap** (2026-12-19, [adr/0012](../adr/0012-fresh-tap-for-sign-in-setup.md)): an admin who has a security key taps one of their keys again, with its PIN, before each change to their sign-in setup: adding a key, removing a key, removing the authenticator app, and setting or changing a password. The database refuses the change without it, so a stolen sign-in can't add its own key, remove the admin's keys or set a password.
  - Adding a key takes two taps: first a key the admin already has, then the new key. The form says which key it is waiting for.
  - A fresh tap is for one change and works once, within five minutes. A cancelled or failed tap shows a message, and the admin can try again.
  - The first key needs no fresh tap at a first sign-in and after a second-step reset.
  - **Fresh code**: an admin who still has only the authenticator code enters the current code on Your account before they add their first key or set a password. It works like a fresh tap: for one change, once, within five minutes. Once they have a key, only a fresh tap counts. They can't remove the authenticator app until they have a key.
  - An admin who has a second step can't add an authenticator code.
- The second-step page (still at `/two-factor`, titled "Second step") offers "Use your security key" first when the admin has one. With an authenticator code too, "Use your authenticator code instead" shows the code form. A cancelled or failed tap shows a message, and the admin can try again.
- **Password** (2026-12-18): optional, a second way in when Google can't be used. An admin sets or changes it on Your account; the card says "Set a password" or "Change password". A new account has no password until its admin sets one.
  - At least 15 characters, with no rules on letters, digits or symbols, and no expiry. A meter rates it weak, fair, good or strong as the admin types, and only a strong one saves. A password built from the admin's own name or email rates weak. The server checks the length and the rating again when it saves (2026-12-19), so skipping the page's check saves nothing.
  - The server hands the password to the database, which saves it only with the fresh tap or fresh code, and ends the admin's other sign-ins.
  - A password found in known data leaks is refused (2026-12-19). The server asks Have I Been Pwned, sending only the first 5 characters of the password's SHA-1. When that list can't be reached, the password isn't saved and the admin is asked to try again.
  - The sign-in page has an email and password form below "Sign in with Google". A wrong email, a wrong password and an account with no password all get one message: sign in with Google and set a password on Your account. A blocked account gets the no-access message.
  - Supabase Auth never holds the password the admin types: the server mixes it with a secret only the server has (`PASSWORD_SECRET`) first ([ADR 0013](../adr/0013-passwords-and-codes-are-checked-through-the-server.md)). A password sent straight to Supabase Auth can't match, so every try passes the server's count. Changing the secret ends every password; admins then sign in with Google and set a new one.
- **Wrong passwords and wrong codes** (2026-12-19): the server counts wrong tries for each account, one count for the password and one for the authenticator code. Guessing from many addresses doesn't get around it.
  - Four wrong tries in a row cost nothing. The fifth starts a 1-minute wait, and each wrong try after a wait doubles it: 2, 4, 8, then 15 minutes at most. A right try clears the count, and so do 24 hours with no try.
  - During a wait nothing is checked, right or wrong, and those tries don't count or lengthen the wait. The pages say "Too many wrong passwords. Wait 2 minutes, then try again, or sign in with Google." and "Too many wrong codes. Wait 2 minutes, then try again, or use your security key." (the key is named only when the admin has one).
  - Nobody is signed out by a wait. Google sign-in is never held up. Security keys are never counted or held: a cancelled or failed tap can't start a wait, and a key works during one.
  - Someone who knows an admin's email can hold up that admin's password for 15 minutes at a time and no longer; the admin signs in with Google. Only someone past the first step can add to the code's count. The password wait shows only for an account that has a password, so it tells a guesser that the email has one.
  - An authenticator code is checked only through the server. A code sent straight to Supabase Auth is refused before it is looked at. The first code that sets up a new authenticator app still goes straight to Auth.
  - It works on Supabase's Pro plan: it uses no Auth hook.
  - A forgotten password is replaced after signing in with Google. There's no email reset. A second-step reset clears the password (ACC-9).
- **An account's email never changes** (2026-12-19). The email the Super Admin added is the one that signs in, and the system has no way to change it. The database refuses a change, including one asked of Supabase Auth straight from a signed-in browser. For a new email, archive the account and add the new email as a new account.
- The authenticator code stays on until the Super Admin switches it off in the cloud. Locally it stays on for good, since the test scripts type it.

## ACC-3: Accounts and employee records

**Status:** Built. Own pay and own record built 2026-12-16 (security week ticket 10).

### Linking

- Each account is linked to its employee record, except the **Proprietress** and the **Recovery Super Admin**, who aren't on the employee list. The everyday Super Admin is on payroll (2026-12-16).
- The Super Admin can link or change any active account's employee record afterwards, and the database refuses it for anyone else; a record already linked to another account, even an archived one, can't be picked.
- Nobody links or changes their own account's record, the Super Admin included. The Recovery Super Admin links the everyday Super Admin's record once, at go-live, so nobody can set their own pay on a record and then link it. Their own account page shows "You can't change your own account's employee record. Ask another Super Admin."

### Own pay and own record

- Nobody changes their **own record** or its pay, the Super Admin included (2026-12-16). The database refuses it; there is no warning and no second approver.
- Pay covered: adjustments, bales, daily rates, fixed pay switches, leave entitlements, previous employer pay, government loans, maternity leave periods, Confidential leave extensions, deliveries (PAY-7). Overtime is on the attendance day, which the attendance rule below covers.
- The record covered: the employee record itself (including status, hire date, last day and archive), personal details and government ID numbers.
- Printing or downloading your own documents is allowed; it changes nothing.
- Payroll settings (minimum wage, contribution tables, holidays) aren't covered: they change everyone's pay at once and go in the audit log. A new minimum wage raises every regular below it except your own record, and says to ask another admin with Payroll access to raise yours.
- Approving a cutoff needs no extra check, since nobody can have entered a change on their own record.
- The refusal says "You can't change your own pay or employee record. Ask another admin with Payroll access." (Employees access for the record). Your employee page and your attendance sheet show it in place of their controls.
- The Super Admin's pay is entered by another admin with Payroll Edit. For work that needs Approve on the Super Admin's own record (maternity leave, Confidential leave extensions, deliveries, overtime and attendance decisions), the Super Admin gives another admin a grant with an expiry date.

### Own attendance and decisions

- Nobody enters or decides their own attendance: the database refuses any entry, change, archive or decision on a day of the employee linked to the admin's account, the Super Admin included (field staff spec D21).
- The sheet shows "You can't enter or decide your own attendance. Ask another admin with Attendance access." in place of its controls.
- Fill in present days skips their days and says how many; the import lists their rows as row problems and imports the rest.
- Only the Super Admin decides the days of an employee who is also an admin (not the Super Admin), so the Logistics Head and Logistics Assistant can type each other's days but not decide them.
- Bale is pay, so own pay above covers it.

## ACC-4: The Proprietress

**Status:** Settled

- The Proprietress has an ordinary admin account whose access the Super Admin chooses.
- Signing payslips for the Employer (PAY-25) gives no access.

## ACC-5: Roles and permissions

**Status:** Built

- Access is by **role**: each role has **permissions** per **module** (View, Create, Edit, Delete, Approve, Export).
- The permission grid lists modules in this order: Itinerary, Payroll, Attendance, Employees, Inventory, Maintenance, "Admins, Employer and Roles" (one module for those three pages), Audit logs.
- Documents is hidden from the grid and from extra permissions until its module is built.
- Admins, Employer and Roles offers View only (2026-12-16). View opens the Admins and Roles pages read-only, and the Employer page with or without Payroll View. Only the Super Admin changes accounts, roles, role permissions, extra permissions and the Employer, and the database refuses everyone else.
- **Attendance** is its own module beside Payroll, with View, Create, Edit, Archive and Approve and no Export.
- Attendance View opens the Attendance pages, every employee's sheet and Unused punches, and reads cutoffs, employees, departments, job designations, holidays and the work schedule.
- Create enters days, imports and fills in present days.
- Edit corrects days.
- Archive archives them.
- Approve decides day requests, late, undertime and overtime.
- Attendance never reads pay: rates, payslips, adjustments, cash advances and the Payroll pages stay Payroll.
- One exception: Attendance View learns which employees are on fixed pay on a cutoff, so it isn't asked for their attendance (PAY-28). The switches and their dates stay Payroll (Super Admin, 2026-12-16).
- Payroll View still reads attendance.
- **Itinerary** has View, Create, Edit, Archive and Export and no Approve (ITIN-1). Itinerary View reads the names of the employees and vehicles on an itinerary without Employees or Maintenance access.
- When Attendance was added, every role and admin got an Attendance grant for each Payroll grant they had, and the Logistics Head and Logistics Assistant roles got the full module.
- Roles can be created, changed, archived and restored, and deleted while no account holds them (REC-1); the Super Admin role always has everything and can't be archived or deleted. Renaming a role is not built.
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
- The starter Admin role can enter and edit payroll. Only the Super Admin can approve and export it, until they give Payroll Approve or Payroll Export to another role or admin.
- Payroll View and Attendance View also read employee and department records, which their screens and reports need.
- Fifteen more roles are named after the heads and office staff.
- They start with no permissions, except the Logistics Head and Logistics Assistant, who have the full Attendance and Itinerary modules (ACC-5):
- Logistics Head, Logistics Assistant, Finance Head, Finance Assistant, Sales Manager, Senior Document Processor, Document Processor, Bidding Officer, Fabrication Head, Operations Manager, Operations Assistant Manager, Inventory Manager, Production Head, Procurement Head and Project Coordinator.
- The Super Admin gives a role to an account; a designation never sets anyone's role.

## ACC-8: Database enforcement

**Status:** Built

- The database itself enforces access, and nothing is readable until the authenticator code is entered ([adr/0001](../adr/0001-database-enforces-access-with-rls.md)).

## ACC-9: Second-step reset

**Status:** Reset built; second Super Admin chosen 2026-12-14, not yet added (security week ticket 02). Reworded to the second step 2026-12-18.

- The Super Admin can do a **second-step reset** for an admin (lost key or phone). It clears their security keys, authenticator code and password, and signs them out everywhere (2026-12-19). They sign in with Google and set up a new second step.
  - Until the new second step is set up, one sign-in step is enough to add a key. A fake sign-in page can capture a password, and an open sign-in could add a key of its own, so the reset leaves Google as the only way back in.
  - A page already open can still read for up to 15 minutes, until its access token runs out (ACC-11), but can't add a key. For an account that may be taken over, archive it (ACC-10).
  - Confirm a reset request in person or by a call you place: the reset trusts whoever holds the admin's Google account.
- Reset reports success after the password, the open sign-ins and every second step are cleared. The audit log records it (REC-4).
- So the Super Admin knows who's ready before the authenticator code is switched off, the Admins list and each admin's page show them each admin's sign-in setup: whether a password is set, how many security keys they have, and whether their authenticator code is still on. For example, "Password set, 2 security keys, authenticator code still on". Nobody else sees another admin's setup.
- Keep at least two Super Admins so access can always be recovered.
- The second is the Recovery Super Admin: the business's infrastructure owner account, signed in only when the everyday Super Admin can't get in (2026-12-14).
- If no Super Admin can sign in, the developer does the second-step reset with `scripts/reset-authenticator.mjs` ([PRODUCTION.md](../PRODUCTION.md#when-a-super-admin-is-locked-out)).

## ACC-10: Archiving accounts

**Status:** Built

- Archiving keeps the account record and blocks sign-in.
- If Auth fails to block sign-in, the Super Admin can retry from the archived account's detail page.
- Restoring an account or re-adding its email clears the old second step, password and open sign-ins, as a second-step reset does (ACC-9), and unblocks sign-in before the account becomes active.
- Deleting an archived account:
- REC-1.

## ACC-11: Idle sign-out

**Status:** Built. Settled 2026-12-16 (security week ticket 04). The cloud has the 15-minute access token (2026-12-18) and the idle sign-out (2026-12-19).

- An admin is signed out after 1 hour with no page opened and nothing saved.
- Typing on a form without saving isn't activity. Changes still unsaved when the hour runs out are lost at the next Save, which goes to sign-in.
- A sign-in's access token lasts 15 minutes, and the limit is checked only when it renews. So the sign-out comes between 1 hour and 1 hour 15 minutes after the last action. With the old 1-hour token, someone clicking every few minutes would have been signed out too.

## ACC-12: Sign-in length

**Status:** Built. Settled 2026-12-16 (security week ticket 04). Set in the cloud 2026-12-19.

- A sign-in lasts at most 9 hours, then the admin signs in again with Google and the authenticator code.
- The limit is checked when the 15-minute access token renews (ACC-11), so a sign-in can run up to 9 hours 15 minutes. Someone who signs in at 7:30 and works past about 16:30 signs in once more.

## ACC-13: Payroll sign-in step

**Status:** Settled

- Payroll screens are not locked behind an extra sign-in step for now.

## ACC-14: Site protection

**Status:** Settled 2026-12-16 (security week ticket 04)

- Vercel Firewall sits in front of the site. Cloudflare Access was not chosen: it adds a second sign-in before Google's and needs a custom domain.
- A visitor from outside the Philippines must pass Vercel's Security Checkpoint first: a short browser check with no sign-in, good for 1 hour in that browser. Scripts can't pass it.
- `/login`, `/two-factor` and `/auth/*` allow 30 requests a minute from one IP address, then answer 429 until the minute ends. Everyone in the office shares one IP address.
- The terminal's `/iclock/*` passes from the office IP address with no check, because the terminal can't pass a browser check. From any other address the firewall blocks it once the project is on Vercel Pro; until then the endpoint's own check refuses it (ATT-11).
- Bot Protection stays off. It challenges anything that isn't a browser, the terminal included.

## ACC-15: Admin management

**Status:** Built

- Admin management: the Admins list shows each admin's role, live extra permissions, employee number, sign-in state, sign-in setup (ACC-9) and last sign-in, and opening one shows their access by module. Sign-in state, sign-in setup and last sign-in show to the Super Admin only. The sign-in states are Active, Needs second-step setup, Hasn't signed in yet and Sign-in blocked.
- Only the Super Admin can change a role or extra permissions (never on their own account) and the employee record (never on their own account; ACC-3).
- "Never on their own account" is checked by the app. The database only keeps at least one active Super Admin (2026-12-16).
- Adding an account has its own page.
- The Roles page lists the roles beside the picked role. The picked role shows its admins and its permissions as tick boxes at once; only the Super Admin can tick them. The Super Admin role shows a description instead of a locked grid, and an archived role shows Restore and, while no account holds it, Delete.
