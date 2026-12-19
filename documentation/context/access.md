# Glossary: people, access and organization

Part of the [glossary](../CONTEXT.md).

## People and access

**Employee**:
A person on the company's payroll (about 120 people). Admins are employees too.
_Avoid_: staff member, worker, personnel

**Separated**:
An employee whose job has ended, for any reason. Every separation reason gets the same final pay. Setting them back to Active (a rehire, or a mistake undone) clears their separation date and reason.
_Avoid_: terminated, inactive

**Separation reason**:
Why a separated employee's job ended: **Resigned** (they chose to leave), **End of contract** (a contractual or project-based engagement ended), **Dismissed** (let go for their own fault), **AWOL** (stopped coming without notice), **Laid off** (let go for the company's reasons, such as redundancy, cost cutting or closure), **Retired** or **Deceased** (final pay goes to the family). Required. No pay rule depends on it, but Laid off and Retired may also be owed separation or retirement pay.
_Avoid_: cause, exit type

**Separation date**:
A separated employee's last day of work. Labelled "Last day of work" on screen. The final pay deadline counts from it.
_Avoid_: resignation date, end date

**Certificate of employment**:
A one-page letter, signed by hand by the Proprietress, that states an employee works or worked here, from their hire date to the present or to their last day of work, as which job designation. Given to a current or separated employee who asks. It never states the reason for leaving, and shows monthly pay only when asked. Each print gets a certificate number and is recorded with who printed it and when; handing it to the employee is recorded as its release, with who released it and when.
_Avoid_: COE, certification, clearance

**Proprietress**:
The person who owns the business. Not an employee and not on payroll, but has an admin account whose access the Super Admin chooses. She signs for the Employer.
_Avoid_: owner, boss, proprietor

**Employer**:
The business as BIR sees it: a sole proprietorship under the Proprietress's name and TIN, doing business as Example ERP. Its tax details and two payslip signatories ("Approved by": the Proprietress; "Prepared by") are on the Employer settings page, which only the Super Admin can change. The tax details are for the Certificate of Compensation (BIR 2316), built later. Being a signatory gives no access. ("Employer share" means something else: the company's part of SSS, PhilHealth and Pag-IBIG.)
_Avoid_: company account, employer role

**Account**:
A sign-in identity belonging to one person, created only by the Super Admin and used by signing in with that person's Google account or their password. Every account has a Google account behind it. Nobody can register themselves.
_Avoid_: user, login, registration

**Authenticator code**:
The 6-digit code from an app on the admin's phone that must be entered after every Google sign-in.
_Avoid_: OTP, 2FA code, PIN

**Password**:
An admin's own password for this system, which they may add so they can sign in when Google can't. Optional, and always followed by the second step. A forgotten password is replaced after signing in with Google.
_Avoid_: passcode, PIN

**Second step**:
What an admin uses after Google or their password to prove it's really them: a security key, or an authenticator code until the code is switched off. Every sign-in needs one.
_Avoid_: 2FA, MFA, factor

**Security key**:
A small physical key, such as a YubiKey, that the admin plugs in or taps as their second step. It only answers our own site, so a fake sign-in page can't use it.
_Avoid_: passkey, YubiKey, token, hardware key

**Fresh tap**:
A tap of a security key the admin already has, with its PIN, made for one change to their sign-in setup: adding or removing a key, removing the authenticator app, or setting a password. It works once. The tap at sign-in isn't one. An admin who still has only the authenticator code enters a **fresh code** instead: the current code, for one change.
_Avoid_: re-authentication, step-up, sudo mode

**Second-step reset**:
The Super Admin clears every second step an admin has (security keys and authenticator code), and also their password and open sign-ins, so they sign in with Google and set one up again.
_Avoid_: authenticator reset, 2FA reset, MFA reset

**Sign-in**:
The time an admin stays signed in, from Google or their password and the second step until sign-out. It also ends at its maximum length or after an idle hour (ACC-11, ACC-12).
_Avoid_: session (a session is half of a work day)

**Admin**:
A person with an account. Every admin except the Proprietress and the Recovery Super Admin is linked to their employee record, and can only do what their role and grants allow.
_Avoid_: user, operator, staff

**Own record**:
The employee record linked to an admin's account. Nobody changes their own record, its pay or its attendance, the Super Admin included; another admin does it.
_Avoid_: self-record, my record

**Super Admin**:
An admin who creates accounts and roles and decides each admin's access. The everyday one is the system's developer.
_Avoid_: root, owner, superuser

**Recovery Super Admin**:
A second Super Admin, signed in only when the everyday one can't get in. It is the business's infrastructure owner account, so it's kept out of daily use.
_Avoid_: backup admin, break-glass account

**Role**:
A named, editable bundle of permissions assigned to an admin. Roles can be created, renamed, and changed.
_Avoid_: group, level, position

**Permission**:
One action an admin may take in one module: View, Create, Edit, Delete, Approve, or Export.
_Avoid_: right, privilege, access level

**Grant**:
A permission given to one admin on top of their role, optionally until an expiry date. Shown in the app as an "extra permission".
_Avoid_: override, exception

**Module**:
One area of the system with its own permissions: itinerary, payroll, attendance, employees, inventory, maintenance, admins, employer and roles (one module), and audit logs. Documents has a module in the database but no screens yet, so the app doesn't show it.
_Avoid_: section, app, feature

**Archive**:
To take a record out of everyday use while keeping it permanently. It can be restored. A record that has been used can only be archived. An archived account can no longer sign in.
_Avoid_: remove, purge, hide

**Delete**:
To remove a record for good. Only a record that was never used can be deleted (nothing else refers to it, archived or not), except an archived account, which can always be deleted unless it signs payslips. The Delete permission covers both archiving and deleting.
_Avoid_: purge, remove, erase

**Audit log**:
The record of who changed what and when, with the old and new values. It records changes, never viewing. Nobody can edit or delete an entry, and it needs Audit View, which the Super Admin has. An inventory item's change log is separate.
_Avoid_: change log, history, trail

**Government ID number**:
An employee's SSS number, PhilHealth number, Pag-IBIG MID number or TIN.
_Avoid_: ID number, government number

**Name extension**:
The part after an employee's name that tells relatives apart, such as Jr., Sr. or III. The agencies' forms ask for it in its own box.
_Avoid_: suffix

**Data protection officer**:
The one person who answers for the business's personal data, as the Data Privacy Act requires.
_Avoid_: DPO, privacy officer

**Privacy notice**:
The letter that tells an employee, before their record is entered, what the business keeps about them, why, who sees it, where it is kept, how long, and what they can ask for. Written in Tagalog first, then English. The employee signs a printed copy, which is kept on paper and as a scan, outside the system.
_Avoid_: privacy policy, data privacy form

**Face consent**:
The signed line on the privacy notice where the employee agrees to have a face template saved on the face terminal. The template is saved once, when the face is registered; each punch records only the time. Required to work here. The face template is removed on the last day of work.
_Avoid_: written consent, biometric consent

**Retention period**:
How long the business keeps a separated employee's records: 5 years after the year-end BIR filing for their last year of work. An employee whose last day is 31 March 2028 is kept until 31 January 2034. Then their personal details are cleared once a year, and the amounts stay.
_Avoid_: storage period, retention policy

## Organization

**Department**:
An editable unit of the company. Every employee belongs to one.
_Avoid_: division, team, branch

**Job designation**:
What an employee does, picked from their department's list, such as Driver, Fabricator or Finance Head. Each designation belongs to one department. With the department, it is all the job information kept on an employee; there are no employee types.
_Avoid_: position, job title, employee type

**Field staff**:
Employees whose job designation is marked Field staff, such as drivers and liaison officers. They work away from the office on a **flexible schedule**, and an attendance clerk types their days.
_Avoid_: off-site staff, field workers

**Flexible schedule**:
Field staff's schedule. A day has one time in and one time out, with no late, measured against the work schedule's 8 paid hours (4 on a half day) instead of its sessions. A day saved on a flexible schedule stays on it, even after a designation change.
_Avoid_: field day, flexible day

**Attendance clerk**:
The admin who keeps attendance day to day: types days by hand, including field staff's, checks Unused punches each morning while a cutoff is Open, and removes a face template from the terminal on an employee's last day of work.
_Avoid_: timekeeper, encoder
