# Domain Docs

How the engineering skills should read this repo's domain documentation before exploring the code. This repo is **single-context**, but its docs live in `documentation/`, not at the root or in `docs/adr/`.

## Before exploring, read these

- **`documentation/CONTEXT.md`**: the glossary (account, admin, archive, cutoff, bale, half day, service incentive leave, net pay, …).
- **`documentation/adr/`**: decision records. Read the ones that touch the area you're about to work in.
- **`documentation/REQUIREMENTS.md`**: the index of requirement files in `documentation/requirements/`. Every requirement by ID with its status (Settled, Built, Open, Deferred) and the open questions. Cite IDs such as PAY-12 in specs and tickets.

`README.md` (what the system is and who uses it), `ARCHITECTURE.md` (how the code fits together), `DESIGN.md` (UI), `PRODUCTION.md` (the live system) and `FIRST-PAYROLL.md` (what's left before the first real payroll) sit in the same folder; read them when the work touches those areas.

## File structure

```
/
├── CLAUDE.md
├── documentation/
│   ├── CONTEXT.md
│   ├── REQUIREMENTS.md
│   ├── adr/
│   │   ├── 0001-database-enforces-access-with-rls.md
│   │   └── …
│   └── agents/          ← this file, issue-tracker.md, triage-labels.md
├── .scratch/            ← specs and tickets (see issue-tracker.md)
└── src/
```

New glossary terms go in the matching file under `documentation/context/` (and the `CONTEXT.md` index), new decision records in `documentation/adr/` (next number, same naming), and settled requirements in `REQUIREMENTS.md`. Never create a root `CONTEXT.md` or `docs/adr/`.

## Use the glossary's vocabulary

When your output names a domain concept (in a ticket title, a refactor proposal, a hypothesis, a test name), use the term as defined in `CONTEXT.md`. Don't drift to synonyms the glossary avoids.

If the concept you need isn't in the glossary yet, that's a signal: either you're inventing language the project doesn't use (reconsider) or there's a real gap (note it for `/domain-modeling`).

## Flag ADR conflicts

If your output contradicts an existing ADR, say so explicitly rather than silently overriding:

> _Contradicts ADR-0003 (delete only what was never used), but worth reopening because…_
