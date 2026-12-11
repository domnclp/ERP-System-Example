# 01: Escape formulas in every CSV export

**What to build:** Every CSV download opens safely in Excel. A supplier, item or employee name starting with `=`, `+`, `-`, `@`, tab or return opens as text and never runs as a formula. An amount such as `-150.00` stays a number, so totals still add up. One shared helper does the escaping, so a new export can't miss it. Spec: `../spec.md` › CSV escaping. Brief decision 12.

**Blocked by:** None (can start immediately)

**Status:** done

**Model:** Sonnet, high effort

**Docs to update:** `documentation/architecture/conventions.md` (CSV exports use the shared helper)

- [x] One pure helper wraps the CSV writer with formula escaping. A value starting with `=`, `+`, `-`, `@`, tab or return is escaped unless the whole value is a plain number.
- [x] All six existing exports use it: the receipt export, the payroll register and payout list, the two payroll report exports and the 13th month export.
- [x] Vitest: `=SUM(1)`, `+1`, `@name` and a leading tab are escaped; `-150.00`, `150` and `0.5` stay as they are; ordinary text is unchanged.
- [x] Each export's file still opens with the same columns and the byte-order mark.
- [x] typecheck, lint, `npm test`, `npx next build` pass.
