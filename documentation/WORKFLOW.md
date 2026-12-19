# Workflow

Every feature or fix goes through this nine-step loop, one step at a time. Say which step we're on, and move on only when the current one is done. Nothing is committed until the user says so.

**Always:** Context7 before any code that calls a library API, and `node_modules/next/dist/docs/` for Next.js. Code is the smallest change that fully solves the task (`CLAUDE.md` › Smallest complete change). Text (docs, specs, tickets, UI copy, errors, comments, commit messages) follows the plain-writing rule in `CLAUDE.md`. Every session uses Opus.

## The loop

| Step | When | What happens | Skills |
|---|---|---|---|
| 1. Learn *(optional)* | You're new to what's being built | Learn the concept or API before deciding anything. | `/teach`, `/research` |
| 2. Understand | Every feature | Check the plan against the docs and settle the answers. | `/grill-with-docs`; `/to-questionnaire` for answers you don't have |
| 3. Specify | Work that needs planning | Write a spec, then small tickets. | `/to-spec`, then `/to-tickets`; `/triage` for ticket status; `/prototype` to test a logic or state question first |
| | *New session* | Start with "Read `.scratch/<feature>/spec.md` and ticket NN." | |
| 4. Design | Tickets that change UI | Run the [UI loop](#ui-loop). | Claude Design runs it; no skills |
| 5. Build | Every ticket | Build test-first where it fits, with the docs in the same change. | `/implement`, `/tdd` |
| 6. Verify | Every ticket | Run the checks, then a review. | The built-in `/code-review`; for UI, also the UI loop's browser check (4c) |
| 7. Fix | Something failed | Find the cause, fix it, rerun the checks and the review. | `/diagnosing-bugs` |
| 8. Ship | Ready to release | Run the security review, push the migration, then push `main` and check CI passes. | `/security-review`, `/wizard` |
| 9. Maintain | Between features | Keep the docs and code healthy. | `/revise-claude-md`, `/improve-codebase-architecture`, `/writing-for-agents` |

### Keeping usage low

- **One session per ticket, and batch tiny fixes.** Start a new session for unrelated work. It costs nothing; a long session re-sends its whole history with every request. A fresh session reloads about 50k tokens of startup context, so don't open one for each one-line change. If a ticket's session passes about 150k tokens, save a checkpoint and continue in a fresh one. Prefer `/clear` over `/compact`: compacting reads the whole conversation first.
- **Sessions go by task, not by page.** When a feature is finished and committed, start a new session for the next task; the commit, the docs and the ticket are the record, so no checkpoint is needed. Go back to an old session only to continue the same unfinished task.
- **Save a checkpoint before you clear.** When a task is unfinished and you'll come back to it, ask Claude to write `.scratch/<feature>/checkpoint.md`: about 15 lines with what's done, what's next, the files in play, and any decision the code doesn't show. Then start a fresh session with "Read `.scratch/<feature>/checkpoint.md` and continue." The file stays in the repo and you can edit it.
- **Read sections, not files.** Search for the requirement ID or heading first. `DESIGN.md`, `REQUIREMENTS.md` and `ARCHITECTURE.md` are about 46k tokens together.
- **Trim what loads every request.** Keep unused connectors off, and keep unused skills off with `skillOverrides` in `~/.claude/settings.json` (none are set as of 2026-12-19). Check with `/context` and `/skill-doctor`.
- **Keep one copy of each plugin.** Plugins come from this laptop (`~/.claude/settings.json`) and from the claude.ai account. When both have the same plugin, the account's copy can load, even if it's older. If a skill's command is missing, compare the two versions, turn off the older copy and start a new session.

## Notes by step

The table above names the skills. These are the rules that aren't obvious from it.

1. **Learn.** Skip it when you already know what's being built. Training data is often out of date for this Next.js version, so read its docs too. Run `/research` before settling an open PAY rule; it saves findings in `.scratch/`.
2. **Understand.** `/grill-with-docs` checks the plan against `REQUIREMENTS.md`, `CONTEXT.md` and `adr/`. Put settled answers there: a requirement in `REQUIREMENTS.md`, a term in `CONTEXT.md`, a hard-to-reverse choice as a new `adr/` record. Use `/to-questionnaire` for questions you or someone else must answer later, such as the Proprietress (SYS-10, open PAY rules).
3. **Specify.** The spec goes in `.scratch/<feature>/spec.md` and cites requirement IDs. Tickets go in `.scratch/<feature>/issues/`, each with a `Docs to update:` line. Status labels are in `agents/triage-labels.md`. Small fixes can skip this step. After `/to-tickets`, start a new session; the spec and tickets carry everything over.
4. **Design.** Run the UI loop below. Claude Design runs it from brief to pick; build inside `DESIGN.md` and never restyle the system.
5. **Build.** Use `/tdd` for pure logic in `src/lib` and for database rules (pgTAP); check screens in a browser instead. Docs, tests and RLS are part of the change. Update the matching doc in the same change (the table in `CLAUDE.md` says which).
6. **Verify.** Run the checks in `CLAUDE.md` (typecheck, lint, `npm test`, `npm run test:db` when the database changed, `npx next build`), then the built-in `/code-review` (not Matt Pocock's code-review skill). For UI, also run the UI loop's browser check (4c). A code change that alters documented behavior without a matching doc change is a finding.
7. **Fix.** `/diagnosing-bugs` reproduces, isolates and fixes. Rerun the relevant tests and review again afterwards.
8. **Ship.** A push to `main` deploys to production on Vercel once CI passes (`.github/workflows/ci.yml`); until then production stays on the previous deployment. When a change has a migration, run `npx supabase db push --remote` before pushing the code. The migration must work with the app that is live now, since CI can still hold the new code. If CI fails after a `db push`, fix forward with a new push. `PRODUCTION.md` has the release and rollback steps. `FIRST-PAYROLL.md` tracks what's left before the first real payroll; `/wizard` turns its user-only steps (cloud keys, Google sign-in, the database password) into a guided script.
9. **Maintain.** Run `/revise-claude-md` at the end of a session to save what was learned. Between features, run `rg "shortcut:"` to list the known limits left in the code, and fix any that now matter.

## UI loop

Every ticket that changes UI runs this loop. Claude Design runs it from brief to pick, with layouts open and the brand fixed. Claude Code builds it and checks it against `DESIGN.md` (DES-4). No skills run in this loop. A ticket that only reuses components from `components/` goes straight to Build.

| # | Step | What happens | Where | Who decides |
|---|---|---|---|---|
| 4a | Explore | Start a session from the Claude Design template, with the Example ERP design system selected. First check it's current (see [Keeping Claude Design current](#keeping-claude-design-current)). Paste the ticket or spec, plus two or three cropped screenshots you like, each with a line on why. Claude Design lists the components to reuse, says what's new, and makes three distinct directions on one design canvas. "Smallest complete change", "Keep usage low" and "never restyle" don't apply here (`CLAUDE.md` › Design sessions). | Claude Design | User |
| 4b | Pick | Comment on the canvas, ask for another round, then pick one. Claude Design writes the decisions and the artboard link into `.scratch/<feature>/direction.md`. Its "For Build to settle" list names every shared part the artboard draws differently from the repo (a table, a button, a field). | Claude Design | User approves |
| | *New session* | A normal session: "Read `.scratch/<feature>/direction.md` and ticket NN." | | |
| 5 | Build | Before any code, open the artboard and compare it with the current screen. For each shared part it draws differently, ask the user, in the same round as the other open questions: restyle the shared part for the whole app, or keep it. Then build from `direction.md` and the artboard, with the tokens and components in the repo. A new token, component or rule goes into `DESIGN.md` in the same change. | Claude Code | |
| 4c | Browser check | The user signs in once in the built-in browser. Claude checks the empty, loading, error and 120-employee states by page text, and takes one screenshot each on desktop and phone (plus dark theme when colours changed). It compares the screen against `DESIGN.md` and `direction.md`, then puts the desktop screenshot beside the artboard at the same width. It fixes what differs, or names it in the report. | Built-in browser | Claude |
| | Fix | Fix what 4c found, then rerun 4c until it's clean. | | |

Small UI fixes skip Claude Design and run only 4c.

Rules that aren't obvious from the table:

- The design canvas is the record of what was explored; `direction.md` is the record of what was picked. Nothing goes into `src/` until Build.
- A direction may add a colour, component or pattern the repo doesn't have. Build adds it to `globals.css`, `components/` and `DESIGN.md`; it never goes into the design system artifact by hand.
- The new session after 4b leaves the screenshots and canvas behind, so they aren't re-sent with every request in Build. Build opens the artboard only to compare: once before building and once in 4c.
- The last step of a UI ticket, after Fix, is re-syncing Claude Design when the ticket changed `documentation/design/`, `globals.css` or `src/components/`.

### Keeping Claude Design current

The Example ERP design system in Claude Design is a copy of the repo's design rules, made by a sync. The repo is the source; changes flow one way, repo to Claude Design (DES-4).

- **When:** after a UI ticket that changed `documentation/design/`, `DESIGN.md`, `requirements/design.md`, `src/app/globals.css` or `src/components/` is committed, and before any explore session if it's behind.
- **Check if it's behind:** its `project/README.md` names the commit it was synced from. Run `git log --oneline <that commit>..HEAD -- documentation/design src/app/globals.css src/components`. Any output means re-sync.
- **How:** in a session in this repo, ask Claude: "Re-sync the Example ERP design system from the repo." It updates the README, `tokens.json` and the component files, and the synced-from commit.
- **Never edit it by hand**, and never save an exploration into it. Each exploration is its own design artifact and needs no upkeep.
- `dataviz` and Frontend Design still load in sessions (Frontend Design from the claude.ai account), but the UI loop doesn't use them. UI UX Pro Max, unslop and webapp testing were removed on 2026-11-22. Web design guidelines and `emil-design-eng` were removed on 2026-12-11, when Claude Design took over the UI loop; Modern Web Guidance and the two Vercel skills left the workflow the same day. Playwright stays for the scripts (`test:e2e`, `check:payroll-menu`, `time:clicks`).

