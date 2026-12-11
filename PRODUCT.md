# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Admins** (10–20) sign in to do the payroll work: entering attendance and cash advances, checking the register and payslips, approving and locking cutoffs, and running exports and government reports. Which admin does which job is still being gathered (SYS-10).
- **The Super Admin** creates every account and sets each admin's access. Today that is the system's developer.
- **The Owner** has an admin account with whatever access the Super Admin gives.
- **About 120 employees** are on the payroll. They never sign in; their records and pay are kept here.

Admins work mainly on office computers. Phones are a secondary device and must still work.

## Product Purpose

An internal system for Acme Enterprises, a government procurement services company in the Philippines. It replaces the company's manual Excel work one module at a time: payroll first, then inventory, maintenance of vehicles, machines and computers, employee records, documents and audit (SYS-2).

Success means a cutoff's payroll takes fewer, clearer steps than the Excel sheet it replaces and gives the same numbers to the centavo.

## Positioning

A private tool built for one company's Philippine payroll: semi-monthly cutoffs created by hand, bale (cash advances) entered in days, SSS, PhilHealth and Pag-IBIG as percents of gross, 13th-month pay and the Certificate of Compensation (BIR 2316). A locked cutoff never changes, and corrections go on a later cutoff as adjustments.

## Operating Context

- The pay cycle: create a cutoff (pay period and pay day), enter or import attendance, check the register, send it for review, approve (which saves every payslip), release pay, then lock.
- Attendance is entered by hand or imported as CSV from punch-card or face-terminal exports. The face terminal is connected last (ATT-2).
- Outputs: payslip and register PDFs, register and payout CSVs, monthly agency remittance lists and Certificate of Compensation (BIR 2316) figures.
- Daily work happens at office desks, in English.

## Capabilities and Constraints

- Invite-only accounts with Google sign-in plus an authenticator code. Roles and per-person permissions decide what each admin sees and does, enforced in the database.
- A record can be deleted only while it was never used. After that it is archived, never deleted.
- Still open: the real contribution percents, the late and undertime method (PAY-13), paid-holiday rules (PAY-17), BIR withholding (PAY-14) and the bank upload format. These stay settings or switched-off lines until settled.
- Real payroll data never sits on the developer's laptop; local work uses fake data only (SYS-9).
- Terms follow the glossary in `documentation/CONTEXT.md` (cutoff, bale, register, adjustment, archive).

## Brand Commitments

- The name is Acme Enterprises, with its existing logo mark (`src/components/brand-mark.tsx`).
- The voice is plain English in short sentences, using glossary terms. Errors say what to do next.

## Evidence on Hand

- Only fake seed data (`supabase/seed.sql`, 10 test employees). There are no real figures, screenshots of real payroll, or testimonials, and none should be made up.
- A past Excel payroll sample, with names removed, is expected from the user to check calculations against. It isn't in the repository yet.

## Product Principles

1. Confidential by default: nothing about the company shows before sign-in, and the site is hidden from search engines.
2. Calm and trustworthy over flashy: it's a daily work tool for a small team.
3. Fewer, clearer steps than the Excel it replaces, with the same numbers to the centavo.
4. Desktop first, phone second: a website that works well on office computers and still works on phones, no app. English only.
