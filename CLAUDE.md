@AGENTS.md

# Example ERP internal system

A private web system for Example ERP (government procurement services, Philippines) that replaces manual Excel work, payroll first. One developer, who is also the Super Admin. Live at `app.example.com` with no real payroll data yet; payroll still runs in Excel. Development uses local Supabase with fake data only.

Stack: Next.js 16 (App Router, `cacheComponents`, Turbopack; middleware is `src/proxy.ts`), React 19, TypeScript, Tailwind v4, Supabase (Postgres, Auth, RLS) via `@supabase/ssr`, zod, decimal.js, `@react-pdf/renderer`, pdf-lib (writing onto BIR's 2316 form), papaparse, unpdf (reading uploaded PDFs). Vitest and pgTAP.

## Docs

All docs live in `documentation/`. Each fact has one home; read the relevant one before working in its area.

| File | Holds |
|---|---|
| `README.md` | What the system is, who uses it, the docs index |
| `REQUIREMENTS.md` | Short index. Topic files live in `documentation/requirements/`: system and access, records, payroll (two files), attendance, inventory, maintenance, design, open questions. Find a file from the ID prefix. Read the index first, then only the file you need. Source of truth. |
| `CONTEXT.md` | The glossary index. Terms live in `context/` (people and access, payroll pay, payroll contributions and tax, attendance and maintenance). Use its terms in code, UI and chat. Read the index first, then only the file you need. |
| `adr/` | 0001 RLS enforces access · 0002 Vercel + Supabase in Singapore · 0003 delete only what was never used · 0004 invite-only accounts · 0005 Google sign-in + authenticator code (replaced by 0011) · 0006 a locked cutoff never changes · 0007 holidays follow DOLE · 0008 a closed inventory year never changes · 0009 itineraries expire · 0010 overtime starts 30 minutes past the schedule · 0011 Google or a password, then a security key · 0012 a change to your sign-in setup needs a fresh tap · 0013 passwords and codes are checked through the server |
| `ARCHITECTURE.md` | Short index. Topic files live in `documentation/architecture/`: layers and folders (with testing), database access and triggers, database tables, reads and loading, coding conventions (the reasons and examples behind the rules below). Read the index first, then only the file you need. |
| `DESIGN.md` | Short index of the design system. Topic files live in `documentation/design/`: foundations, PDFs, shell, components, payroll, attendance, reports, settings. Read the index first, then only the topic file you need. |
| `SETUP.md` | A new laptop to a running local system |
| `PRODUCTION.md` | The live system: release, rollback, Vercel, Supabase, firewall, terminal and Google Maps settings |
| `FIRST-PAYROLL.md` | What's left before the first real payroll, in order |
| `SECURITY.md` | Threat model, who owns each account, where each secret lives and how to rotate it. Git-ignored: on this laptop only. |
| `WORKFLOW.md` | The nine-step loop and the skill for each step |
| `agents/` | Where the workflow skills put specs and tickets, and which docs they read |

## Docs follow code

When a change alters behavior, APIs, architecture, setup or a business rule, update the matching doc in the same change, and review doc changes together with the code. A code change with no doc change must be a deliberate "nothing documented changed".

| When this changes | Update |
|---|---|
| Business rules, behavior | `REQUIREMENTS.md` (and `CONTEXT.md` if a term changes) |
| A rule a Help page explains | That Help page (search `src/app/(app)/help/` for the requirement ID) |
| Architecture, APIs: routes, Server Actions, tables, RLS, triggers | `ARCHITECTURE.md`, plus a new ADR if it's hard to reverse, surprising, and a real trade-off |
| Local setup, scripts, env vars | `SETUP.md` and `.env.example` |
| Cloud, deploy, production settings | `PRODUCTION.md` |
| Work left before the first real payroll | `FIRST-PAYROLL.md` |
| Accounts, owners, secrets | `SECURITY.md` |
| UI look or components | `DESIGN.md` |
| How we work, skills | `WORKFLOW.md` |

## Workflow

Follow [the workflow](documentation/WORKFLOW.md) and name the current step. The workflow lists the skills and checks for each step.

**The user types the workflow skills.** `/grill-with-docs`, `/to-spec`, `/to-tickets` and the other Matt Pocock skills have model invocation turned off, so Claude can't start them. When the next step needs one, give the exact command for the user to type, never a button or a Skill call.

**Design sessions explore; build sessions follow the rules.** A session started from the Claude Design template (UI loop steps 4a and 4b in `WORKFLOW.md`) explores how a screen could look. In it, "Smallest complete change", "Keep usage low" and DES-4's "never restyle" don't apply. Make three distinct directions with different layouts and look at each one. Keep the brand from the Example ERP design system: colours, type, logo, Material Symbols Light icons and plain-English copy. Don't read the architecture docs; read the spec or ticket and the design system README. Every other session, including the one that builds the picked direction, follows all the rules in this file.

**Write plainly.** Docs, specs, tickets, UI copy, error messages, code comments and commit messages use short sentences and the glossary terms. Say the point directly: no "not X but Y" contrasts, no closing line that repeats the paragraph, no filler. The plain-English rules here and in `DESIGN.md` apply.

**Ask questions in one round.** When several questions are open, ask them together as a numbered list, each with a short reason and a recommended answer. Don't change files for a question that's still open.

**Keep usage low.** Screenshots cost far more than text: check a screen by its page text or structure first, open an image only when the question is how it looks, open one at a time, and don't open the same file twice in a session. Read a doc by searching for the requirement ID or heading and reading that section, not the whole file (read `DESIGN.md` first, then one file from `documentation/design/`). One session per ticket, and batch tiny fixes; past about 150k tokens, save a checkpoint and continue in a fresh session. Verify with the required checks plus the built-in `/code-review` (for UI, also the UI loop's browser check in `WORKFLOW.md`), and no other review skills. Every session uses Opus.

**Smallest complete change** for coding (not in design sessions): the smallest change that fully solves the task, with no speculative code. Docs follow code, tests, RLS and the checks below are part of that change, never shortcuts. A known limit you leave in gets a `// shortcut: <the limit>, <when to fix it>` comment; `rg "shortcut:"` lists them.

**Always use Context7** to fetch current docs before writing or changing code that uses a library API. Don't rely on memory for these APIs; for Next.js also read `node_modules/next/dist/docs/`.

## Agent skills

Specs and tickets are local Markdown under `.scratch/<feature>/` (`spec.md`, then `issues/NN-<slug>.md`), with a `Status:` line in each ticket (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). The glossary and decisions live in `documentation/` (`CONTEXT.md`, `adr/`); never create a root `CONTEXT.md` or `docs/adr/`. Details are in `documentation/agents/`.

## Coding rules

Reasons and examples for each are in `documentation/architecture/conventions.md` (and the other topic files named in `documentation/ARCHITECTURE.md`).

- **Layers:** pages compose; `data.ts` loads (starts with `import "server-only"`); `actions.ts` / `*-actions.ts` are Server Actions; `controls.tsx` and `*-form.tsx` are client parts; pure logic lives in `src/lib/*.ts` with a `*.test.ts` beside it and no database access.
- **Reuse the shared helpers, never copy them:** `lib/forms.ts` (`FormResult`, `typedValues`, `isId`, `explainDbError`), `lib/dates.ts`, `lib/labels.ts`, `lib/access-labels.ts`, `lib/auth.ts`, `lib/select-all.ts` (any read that can pass 1,000 rows); UI from `components/` (`ui.ts` class names, `DataTable`, `PageHeader`, `EmptyState`, `BackLink`).
- **Payroll reads:** a cutoff's payslips and their summary come only from `loadCutoffPayroll` (`payroll/payslips.ts`, pure part `lib/cutoff-payroll.ts`); reports read saved payslips only through `loadSavedPayslips`, which uses `fromSaved`. Never read `payslips.lines` or filter employees yourself.
- **Pages:** the default export renders `<Suspense>` with a skeleton around an async component that loads. `metadata.title` is `"<Page> · Example ERP"`.
- **Access:** RLS with `has_permission(module, action)` decides; `getCurrentAdmin().can()` only decides what to show. Use the secret-key client (`lib/supabase/admin.ts`) only for Super Admin work, after `requireSuperAdmin()`. Exceptions: `/iclock`, `approveCutoff` and `payThirteenthMonth` after the admin's session passes Payroll Approve, and the count of sign-in tries in `(auth)/sign-in-actions.ts` (ADR 0013).
- **Server Actions:** `typedValues(formData, FIELDS)` → zod → return a `FormResult`; translate database errors with `explainDbError` and a `KNOWN_ERRORS` map; `revalidatePath` after writes.
- **Money:** always `Decimal` via `lib/money.ts` (`peso`, `sum`, `formatPeso`), rounded half-up to the centavo. Never JavaScript numbers for amounts.
- **Dates:** Manila time. `todayInManila()` and the `lib/dates.ts` formatters; never `new Date()` for "today".
- **Archive; delete only what was never used:** set `archived_at`; lists filter `archived_at is null`; restore clears it. Delete is revoked in the database. REC-1 lists the unused records that may be deleted (built for archived roles and accounts only).
- **Payroll history is fixed:** a locked cutoff never changes (corrections are adjustments on a later cutoff); approved payslips are saved and never edited; reports read saved payslips.
- **Database changes:** a new migration (`npx supabase migration new <name>`), never editing an applied one. New tables get RLS with `has_permission`, revoked delete, guard triggers for unbreakable rules, and a pgTAP test. Then `npm run db:types`.
- **Open payroll rules** (PAY-23 the year-end tax adjustment, PAY-7 drivers' extras) stay settings or switched-off lines until `documentation/requirements/` settles them (PAY-7 in `payroll-1.md`, PAY-23 in `payroll-2.md`).
- **Requirement IDs:** cite them (for example PAY-12) in code comments where a rule comes from one.
- **Icons:** Material Symbols Light only: Outlined at weight 300, imported directly from `@material-symbols-svg/react/w300`. No custom SVG when Material Symbols has an equivalent; if it has none, ask before adding another icon library. Size with `width`/`height`, colour with text classes (design/foundations.md › Icons).
- **UI:** follow `documentation/DESIGN.md`. Copy is plain English, short sentences, glossary terms; errors say what to do next.
- **State in the address:** `history.replaceState(null, "", url)`, never `history.state`: Next skips its router sync for its own state, so `useSearchParams` doesn't update.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Start the local app on port 3000 |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint |
| `npm test` | Vitest unit tests (`src/**/*.test.ts`) |
| `npm run test:db` | pgTAP database tests. Safe: doesn't touch data. |
| `npx next build` | Production build. Use this to check work. |
| `npx next start -p 3000` | Serve the build on 3000 for a browser check |
| `npm run db:types` | Regenerate `src/lib/supabase/database.types.ts` |
| `npx supabase migration up --local` | Applies new migrations to the local database without a reset. Then `npm run db:types`. |
| `npm run db:reset` | **Ask first.** Wipes the local database, recreates the test accounts, then runs `db:year`. |
| `npm run db:scale` | Adds 120 fake employees and a full cutoff of attendance, for speed checks. No reset. |
| `npm run db:year` | 100 fake employees and 2026 payroll, Jan 1–Dec 15 locked and January to November remitted, for the reports. `db:reset` already runs it; alone it needs a database with no cutoffs. |
| `npm run db:november` | After a reset with the seed's employees removed: 120 fake employees, Nov 1–15 locked, Nov 16–30 Open. |
| `npm run time:clicks -- http://localhost:3000` | Times the seven speed-check clicks; the user signs in once in its Edge window |
| `npm run check:data-api` | Calls every table and RPC on local Supabase with no session, at `aal1`, and as the no-access test account; fails on any leaked row, or if Auth accepts a change of an account's email. Needs `db:reset`'s accounts, not the dev server. |
| `npm run check:payroll-menu -- http://localhost:3000 <name>` | Checks Payroll's Menu, redirect, the totals donut, payslip peek, and screenshots the totals cards, the peek and the Menu's eight pages into `.scratch/payroll-menu/screenshots/<name>/`. Read-only. |
| `npm run test:e2e -- http://localhost:3000` | **Ask first.** Resets local data, then checks sign-in and access in a browser. |

pgTAP: `act_as` claims last the whole transaction; before setup rows that should run as trusted code, clear them with `select set_config('request.jwt.claims', '', true);`.

Before calling work done: typecheck, lint, `npm test`, `npm run test:db` when the database changed, `npx next build`, and the docs check above.

## Hard rules

- **Secrets:** keys live in `.env.local` and `.env` (git-ignored); `.env.example` lists the names. Check they exist without printing values; keep them out of commits and chat. `SUPABASE_SECRET_KEY` and `PASSWORD_SECRET` are server-only, never `NEXT_PUBLIC_`.
- **Real payroll data never sits on this laptop** (SYS-9). `supabase/seed.sql` is fake, local-only data.
- **Dev server:** use http://localhost:3000 for local browser checks. Reuse the running dev server. For a check that requires a production build, follow [Local setup](documentation/SETUP.md#5-run-the-app). Let the user stop their own server when a switch is needed.
- **Known test noise:** `access.test.sql` expects exactly the 17 starter roles, so a role added locally fails it. Only `npm run db:reset` clears that; ask first. The database tests pass on the seed and after `db:year`.
- **Migrations:** write the SQL into the file from `migration new` before running `migration up`, and check it isn't empty; an empty file gets recorded as applied.
- **Moved or deleted a route?** `tsc` fails on stale `.next/types`; delete `.next/types` or run `npx next build` to regenerate them.
- **Browser checks:** Ask the user to sign in before checking signed-in pages. [Local setup](documentation/SETUP.md#5-run-the-app) explains Google sign-in, the local test-account shortcut and authenticator setup.
- **Docker** is a per-user install. If `docker` isn't found, prepend `/c/Users/<you>/AppData/Local/Programs/DockerDesktop/resources/bin` to PATH.
- **Cloud config:** `supabase/config.toml` holds local-only auth values. Never run a plain `supabase config push`; run `npx supabase config diff` first and push only the settings you mean to change.
- **Git:** commit or push only when the user says so. Work happens on `main`, and a push to `main` deploys to production once CI (`.github/workflows/ci.yml`) passes. For changes with migrations, run `npx supabase db push --remote --dry-run` first. If Supabase asks for consent, get the user's confirmation before retrying with `--yes`. Apply the migration with `npx supabase db push --remote`, then push `main`. The migration must work with the app that is live now; if CI fails after a `db push`, fix forward. Supabase CLI 3 targets the local database when `--remote` is omitted.
- **Docs location:** Markdown docs go in `documentation/`; specs and tickets in `.scratch/`. Only `README.md`, `AGENTS.md`, `CLAUDE.md` and `PRODUCT.md` live at the root. `PRODUCT.md` is the product record.
