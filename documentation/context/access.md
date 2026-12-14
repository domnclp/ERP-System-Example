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

**Proprietress**:
The person who owns the business. Not an employee and not on payroll, but has an admin account whose access the Super Admin chooses. She signs for the Employer.
_Avoid_: owner, boss, proprietor

**Employer**:
The business as BIR sees it: a sole proprietorship under the Proprietress's name and TIN, doing business as Example ERP. Its tax details and two payslip signatories ("Approved by": the Proprietress; "Prepared by") are on the Employer settings page, which only the Super Admin can change. The tax details are for the Certificate of Compensation (BIR 2316), built later. Being a signatory gives no access. ("Employer share" means something else: the company's part of SSS, PhilHealth and Pag-IBIG.)
_Avoid_: company account, employer role

**Account**:
A sign-in identity belonging to one person, created only by the Super Admin and used by signing in with that person's Google account. Nobody can register themselves.
_Avoid_: user, login, registration

**Authenticator code**:
The 6-digit code from an app on the admin's phone that must be entered after every Google sign-in.
_Avoid_: OTP, 2FA code, PIN

**Admin**:
A person with an account. Every admin except the Proprietress is linked to their employee record, and can only do what their role and grants allow.
_Avoid_: user, operator, staff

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
One area of the system with its own permissions: employees, payroll, attendance, inventory, maintenance, documents, audit, users and roles.
_Avoid_: section, app, feature

**Archive**:
To take a record out of everyday use while keeping it permanently. It can be restored. A record that has been used can only be archived. An archived account can no longer sign in.
_Avoid_: remove, purge, hide

**Delete**:
To remove a record for good. Only a record that was never used can be deleted (nothing else refers to it, archived or not), except an archived account, which can always be deleted unless it signs payslips. The Delete permission covers both archiving and deleting.
_Avoid_: purge, remove, erase

## Organization

**Department**:
An editable unit of the company. Every employee belongs to one.
_Avoid_: division, team, branch

**Job designation**:
What an employee does, picked from their department's list, such as Driver, Fabricator or Finance Head. Each designation belongs to one department. With the department, it is all the job information kept on an employee; there are no employee types.
_Avoid_: position, job title, employee type

**Field staff**:
Employees whose job designation is marked Field staff, such as drivers and liaison officers. They work away from the office, and an attendance clerk types their days. A day of theirs is a **field day**: one time in and one time out, with no late, measured against the schedule's 8 paid hours (4 on a half day) instead of its sessions. A day stays a field day once saved.
_Avoid_: off-site staff, field workers
