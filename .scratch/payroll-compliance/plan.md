# Compliance build plan

Decided with the Super Admin on 2026-11-14, from the findings in [research.md](research.md). Every item is done or closed, and its spec, tickets and item files are removed. What is still open is in five area files, listed in [research.md](research.md) section 2; the settled ones are in section 3, and the check of 2026-11-26 is in `payroll-check.md` (removed; in git at `1605e27`).

| # | Issue | Decision | Status |
|---|---|---|---|
| 1 | Contractual and part-time employees get no contributions, tax or minimum wage floor | The Super Admin talks to management first: define who the company's employees are, and make every employee contribute and be withheld on | Done 2026-11-21 |
| 2 | Minimum wage dates | No change. Production follows ₱645 from 2026-10-26, entered under Payroll › Deductions. Only the local seed is wrong, and the seed never reaches production | Closed |
| 3 | Minimum wage earners' taxable extras aren't taxed | Build | Done, with the 2316 boxes (3a, 3b) |
| 4 | No final pay | Build | Done 2026-11-24 |
| 5 | Statutory leave kinds missing | Build | Done 2026-11-25 |
| 6 | Employer shares missing from the remittance lists | Build | Done 2026-11-24 |
| 7 | Overtime and night differential undercounted | Build | Done 2026-11-25 |
| 8 | Pay periods can pass 16 days | Build | Done 2026-11-25 |
| 9 | Drivers and liaisons measured against the office schedule; no shift past midnight | Build (split from 7, 2026-11-25): an Attendance permission and field staff | Done 2026-11-26 |
| 10 | Departments, job designations and roles are free text or drafts | Build (2026-11-25). Item 9 depends on it | Done 2026-11-25 |
