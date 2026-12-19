# Project documentation

## What this is

A private web system for **Example ERP**, a government procurement services company in the Philippines (sourcing projects through PhilGEPS and other bidding platforms, pricing raw and finished products, deliveries). It replaces the company's manual Excel work, one module at a time: payroll first, then inventory; maintenance of vehicles, machines and computers; employee records; documents; and audit (SYS-2).

**Who uses it**
- About 120 **employees** are on the payroll. They don't sign in; their records and pay are kept here.
- 10–20 **admins** sign in to do the work. Which admin does what day to day (entering attendance, checking payslips, approving payroll) is still being gathered (SYS-10).
- The **Super Admin** creates every account and decides each admin's access. Today that's the system's developer.
- The **Proprietress** (the owner) has an admin account with whatever access the Super Admin chooses.

**Principles**
- Confidential by default: nothing about the company is visible before sign-in, and the site is hidden from search engines.
- Calm and trustworthy over flashy: it's a daily work tool for a small team.
- Fewer, clearer steps than the Excel it replaces, with the same numbers to the centavo.
- English only; a website for office computers first that still works on phones, no app.

**Status:** live at `app.example.com`, with no real payroll data yet. Payroll still runs in Excel until the steps in [FIRST-PAYROLL.md](FIRST-PAYROLL.md) are done.

## Where each fact lives

| Question | Where |
|---|---|
| What must the system do? What's still undecided? | [REQUIREMENTS.md](REQUIREMENTS.md) |
| What does a word mean here (account, archive, cutoff, bale)? | [CONTEXT.md](CONTEXT.md) |
| Why was a big choice made, and what was rejected? | [adr/](adr/) |
| How is the code put together, and why? | [ARCHITECTURE.md](ARCHITECTURE.md) |
| What do the colors, type, and screens look like? | [DESIGN.md](DESIGN.md) |
| How do I get it running on a laptop? | [SETUP.md](SETUP.md) |
| How is the live system set up, released and rolled back? | [PRODUCTION.md](PRODUCTION.md) |
| What's left before the first real payroll? | [FIRST-PAYROLL.md](FIRST-PAYROLL.md) |
| Who owns each account, and where do the secrets live? | [SECURITY.md](SECURITY.md) (git-ignored, on the developer's laptop only) |
| How do we work, step by step? | [WORKFLOW.md](WORKFLOW.md) |
| Where do the workflow skills put specs and tickets? | [agents/](agents/) |

When something is decided, record it where it belongs: a requirement in REQUIREMENTS.md, a new word in CONTEXT.md, a hard-to-reverse choice as a new record in `adr/`. When code changes behavior, architecture, setup or a business rule, the matching doc changes in the same commit.

## Decision records

- [0001](adr/0001-database-enforces-access-with-rls.md) The database enforces who sees what (RLS)
- [0002](adr/0002-vercel-and-supabase-cloud-not-aws.md) Vercel and Supabase in Singapore, not AWS
- [0003](adr/0003-delete-only-unused.md) Delete only what was never used, archive the rest
- [0004](adr/0004-invite-only-accounts-created-by-super-admin.md) Accounts are invite-only
- [0005](adr/0005-google-sign-in-plus-authenticator-code.md) Google sign-in, then an authenticator code (replaced by 0011)
- [0006](adr/0006-locked-cutoff-never-changes.md) A locked cutoff never changes; corrections go into a later cutoff
- [0007](adr/0007-holidays-follow-dole.md) Holidays follow DOLE: a regular holiday counts by itself, a special non-working day is no work, no pay
- [0008](adr/0008-closed-inventory-year-never-changes.md) A closed inventory year never changes: a saved year-end list locks its year
- [0009](adr/0009-itineraries-expire.md) Itineraries expire: archived 7 days after their date, deleted 30 days after archiving
- [0010](adr/0010-overtime-starts-30-minutes-past-the-schedule.md) Overtime starts 30 minutes past the schedule, so short stays are not overtime
- [0011](adr/0011-google-or-password-then-security-key.md) Google or a password, then a security key with its PIN
- [0012](adr/0012-fresh-tap-for-sign-in-setup.md) A change to your sign-in setup needs a fresh tap of a security key
- [0013](adr/0013-passwords-and-codes-are-checked-through-the-server.md) Passwords and authenticator codes are checked through the server
