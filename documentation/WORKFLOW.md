# Workflow

Every feature or fix goes through this nine-step loop, one step at a time. Say which step we're on, and move on only when the current one is done. Nothing is committed until the user says so.

**Always:** Context7 before any code that calls a library API, and `node_modules/next/dist/docs/` for Next.js. Code follows `/ponytail`: the smallest change that fully solves the task. Text (docs, specs, tickets, UI copy, errors, comments, commit messages) follows the plain-writing rule in `CLAUDE.md`. Sonnet always runs at high effort.

## The loop

| Step | When | What happens | Skills | Model |
|---|---|---|---|---|
| 1. Learn *(optional)* | You're new to what's being built | Learn the concept or API before deciding anything. | `/teach`, `/research` | Sonnet. Opus for an open PAY rule. |
| 2. Understand | Every feature | Check the plan against the docs and settle the answers. | `/grill-with-docs`; `/to-questionnaire` for answers you don't have | Opus |
| 3. Specify | Work that needs planning | Write a spec, then small tickets. | `/to-spec`, then `/to-tickets`; `/triage` for ticket status; `/prototype` to test a logic or state question first | Opus |
| | *New session* | Start with "Read `.scratch/<feature>/spec.md` and ticket NN." | | |
| 4. Design | Tickets that change UI | Run the [UI loop](#ui-loop). | Frontend Design (a new look only), Vercel Composition Patterns, `/codebase-design`, Modern Web Guidance (a new UI pattern) | Sonnet. Opus for a new, open-ended screen. |
| 5. Build | Every ticket | Build test-first where it fits, with the docs in the same change. | `/implement`, `/tdd`, `/ponytail`, Vercel React Best Practices, Modern Web Guidance (new HTML, CSS or browser code) | Sonnet. Opus for migrations, RLS or money logic. |
| 6. Verify | Every ticket | Run the checks, then one review. | `/ponytail-review` for code; UI loop steps 4e to 4g for UI | Sonnet. Opus to review money, RLS or migrations. |
| 7. Fix | Something failed | Find the cause, fix it, rerun the checks and the review. | `/diagnosing-bugs` | Sonnet. Opus after two failed tries on the same problem. |
| 8. Ship | Ready to release | Run the security review, push the migration, then push `main`. | `/security-review`, `/wizard` | Sonnet. Opus for the migration push or the first real payroll. |
| 9. Maintain | Between features | Keep the docs and code healthy. | `/revise-claude-md`, `/ponytail-audit`, `/ponytail-debt`, `/improve-codebase-architecture`, `/writing-for-agents`, `/handoff`, Modern Web Guidance's legacy scan | Sonnet |

Each new session lines up with a model switch: planning runs on Opus, design and build on Sonnet.

### Keeping usage low

- **Model by difficulty.** Sonnet at high effort for a ticket with a clear spec and checks. Opus for every spec and its tickets, unclear requirements, conflicting payroll rules, RLS or migrations, money logic, or when Sonnet has failed twice on the same problem. Switching models costs one cache rebuild, so switch between tickets, not in the middle of one. Start a fresh session at the switch and carry the spec in a file.
- **One session per ticket, and batch tiny fixes.** Start a new session for unrelated work. It costs nothing; a long session re-sends its whole history with every request. A fresh session reloads about 50k tokens of startup context, so don't open one for each one-line change. If a ticket's session passes about 150k tokens, save a checkpoint and continue in a fresh one. Prefer `/clear` over `/compact`: compacting reads the whole conversation first.
- **Sessions go by task, not by page.** When a feature is finished and committed, start a new session for the next task; the commit, the docs and the ticket are the record, so no checkpoint is needed. Go back to an old session only to continue the same unfinished task.
- **Save a checkpoint before you clear.** When a task is unfinished and you'll come back to it, ask Claude to write `.scratch/<feature>/checkpoint.md`: about 15 lines with what's done, what's next, the files in play, and any decision the code doesn't show. Then start a fresh session with "Read `.scratch/<feature>/checkpoint.md` and continue." The file stays in the repo and you can edit it. Use `/handoff` only when handing the work to Codex (see Handing off to Codex); it saves to the temp folder.
- **Read sections, not files.** Search for the requirement ID or heading first. `DESIGN.md`, `REQUIREMENTS.md` and `ARCHITECTURE.md` are about 46k tokens together.
- **Trim what loads every request.** Keep unused connectors off, and keep unused skills off with `skillOverrides` in `~/.claude/settings.json`. Check with `/context` and `/skill-doctor`.
- **Skip Modern Web Guidance when nothing new is built.** A ticket that only reuses components from `components/` doesn't need a search. Each guide it loads adds to the session.

## Notes by step

The table above names the skills. These are the rules that aren't obvious from it.

1. **Learn.** Skip it when you already know what's being built. Training data is often out of date for this Next.js version, so read its docs too. Run `/research` before settling an open PAY rule; it saves findings in `.scratch/`.
2. **Understand.** `/grill-with-docs` checks the plan against `REQUIREMENTS.md`, `CONTEXT.md` and `adr/`. Put settled answers there: a requirement in `REQUIREMENTS.md`, a term in `CONTEXT.md`, a hard-to-reverse choice as a new `adr/` record. Use `/to-questionnaire` for questions you or someone else must answer later, such as the Proprietress (SYS-10, open PAY rules).
3. **Specify.** The spec goes in `.scratch/<feature>/spec.md` and cites requirement IDs. Tickets go in `.scratch/<feature>/issues/`, each with a `Docs to update:` line. Status labels are in `agents/triage-labels.md`. Small fixes can skip this step. After `/to-tickets`, start a new session; the spec and tickets carry everything over.
4. **Design.** Run the UI loop below. Work inside the Workspace style in `DESIGN.md`; never restyle the system.
5. **Build.** Use `/tdd` for pure logic in `src/lib` and for database rules (pgTAP); check screens in a browser instead. Docs, tests and RLS are part of the change. Update the matching doc in the same change (the table in `CLAUDE.md` says which). Before writing new HTML, CSS or browser code (a dialog, a form field, a table, an animation), search Modern Web Guidance and follow the guide, within the rules in [Modern Web Guidance](#modern-web-guidance).
6. **Verify.** Run the checks in `CLAUDE.md` (typecheck, lint, `npm test`, `npm run test:db` when the database changed, `npx next build`), then one review. For UI, that review is UI loop steps 4e to 4g. A code change that alters documented behavior without a matching doc change is a finding.
7. **Fix.** `/diagnosing-bugs` reproduces, isolates and fixes. Rerun the relevant tests and review again afterwards.
8. **Ship.** A push to `main` deploys to production on Vercel. When a change has a migration, run `npx supabase db push --remote` before pushing the code. `GO-LIVE.md` tracks what's left before the first real payroll; `/wizard` turns its user-only steps (cloud keys, Google sign-in, the database password) into a guided script.
9. **Maintain.** Run `/revise-claude-md` at the end of a session to save what was learned. Run `/ponytail-audit` and `/ponytail-debt` between features. Now and then, ask Claude for a Modern Web Guidance legacy scan of `src/` to find old patterns the browser now handles natively; each finding is a small ticket. `context-engineering-collection` is switched off to save usage; remove it from `skillOverrides` in `~/.claude/settings.json` to use it.

## UI loop

Every ticket that changes UI runs this loop. `DESIGN.md` decides the look; the skills work inside it (DES-4).

| # | Step | What happens | Tool | Who decides |
|---|---|---|---|---|
| 4a | Inspiration | The user sends two or three cropped screenshots, each with a line on what they like about it. | None | User |
| 4b | Brief | Claude reads the `DESIGN.md` index and one topic file, lists the components to reuse, and says what's new. For each new pattern, Claude searches Modern Web Guidance and names the guide. If nothing is new, go straight to Build. | Modern Web Guidance | Claude |
| 4c | Direction | Three directions inside the Workspace style. | Frontend Design, only when the brief says the screen needs a new look | User |
| 4d | Mockup | `.scratch/<feature>/mockup.html` with all three directions, switchable, opened in the browser pane. The user picks one and comments, and Claude adjusts it. The decisions go into `.scratch/<feature>/direction.md`. | None | User approves |
| | *New session* | Start with "Read `.scratch/<feature>/direction.md` and ticket NN." | | |
| 5 | Build | Build from `direction.md`. A new pattern goes into `DESIGN.md` in the same change. | Step 5 skills | |
| 4e | Audit | Check the changed files, then compare them against `DESIGN.md`, `direction.md` and the guides named in 4b. | `web-design-guidelines` | Claude |
| 4f | Browser | The user signs in once in the built-in browser. Claude checks the empty, loading, error and 120-employee states by page text, and takes one screenshot each on desktop and phone (plus dark theme when colours changed). | Built-in browser | Claude |
| 4g | Polish | Press and hover states, dialogs, the peek, transitions. Only when the screen has them. | `emil-design-eng` | User |
| | Fix | Fix what 4e to 4g found, then rerun 4e and 4f until they're clean. | | |

Small UI fixes run only 4e and 4f.

Rules that aren't obvious from the table:

- The mockup is plain HTML using the colours and fonts from `src/app/globals.css`. It stays in `.scratch/` as the record; nothing goes into `src/` until Build.
- Frontend Design pushes new fonts and palettes. Use its advice for layout and hierarchy; the colours and type in `DESIGN.md` stay fixed.
- Web design guidelines findings that conflict with `DESIGN.md` are not findings; raise one only if you think the rule itself should change.
- The new session after 4d leaves the screenshots behind, so they aren't re-sent with every request in Build.
- Vercel React Best Practices and Vercel Composition Patterns cover fast server and client components and shared components without prop sprawl (Design, Build).
- `dataviz` is switched off in `skillOverrides` in `~/.claude/settings.json`. UI UX Pro Max, unslop and webapp testing were removed on 2026-11-22; Playwright stays for the scripts (`test:e2e`, `check:payroll-menu`, `time:clicks`).

## Modern Web Guidance

The `modern-web-guidance` plugin (GoogleChrome, installed for the user on 2026-11-27) gives current browser guides: dialogs, popovers, forms, tables, accessibility, performance. Claude runs it through `npx`: `search "<2 to 5 words>"`, then `retrieve "<id>"`. It ends a reply with a short "Modern Web Guidance" section naming the guides it used.

- **Use it** in Design (4b) and Build for new HTML, CSS or browser code. Skip it for server code, SQL, RLS, payroll logic, tests and copy changes.
- **The project wins.** `DESIGN.md`, the components in `components/` and the coding rules in `CLAUDE.md` come first. A guide that conflicts with them is not followed; raise it only if you think our rule should change.
- **Dates stay in `lib/dates.ts`.** Its date and time-zone guides don't replace Manila time and our formatters.
- **Browser support:** it only gives features that are Baseline, with fallbacks. It holds back origin trials and very new features; leave those off.
- **Telemetry is off:** `DISABLE_TELEMETRY=1` is set as a user environment variable (2026-11-27). Queries stay generic anyway (no names, amounts or payroll data). On a new laptop, set it again.
- Its second skill, `chrome-extensions`, is switched off in `skillOverrides`.

## Handing off to Codex

When Claude Code's usage runs low, Codex carries on in the same folder with the same rules and skills.

**What both share.** Codex reads `AGENTS.md`, which points to `CLAUDE.md`, so the rules, docs and nine steps are the same. Codex's skills in `~/.agents/skills` are copies of Claude's: the Matt Pocock skills, ponytail, the two Vercel skills, Frontend Design, web design guidelines, Emil Kowalski's `emil-design-eng` and Modern Web Guidance. Verify uses the same review in both: `/ponytail-review` for code, the UI loop's 4e to 4g for UI. In 4f, Codex uses its own browser. Codex calls a skill with `$name` (for example `$to-spec`) or by naming it.

**Keep the copies in step.** After Claude's plugins update, run `npm run skills:sync`. It copies Claude's versions into `~/.agents/skills` and removes skills the workflow doesn't use. Don't run `npx skills update`: it installs other versions and links extra skills into `~/.claude/skills`.

**What stays different.** Claude turns ponytail on with a hook, so tell Codex to follow it. Claude's memory, built-in browser, `/code-review` and `/revise-claude-md` are Claude-only. Codex has its own browser and `/review`; use `/ponytail-review` instead so the review matches.

1. Hand off at about 80 to 90% usage, at a clean point (a finished ticket or a step you can name in one line). `/handoff` needs a turn of its own, so it can't run once the limit hits.
2. Type `/handoff <what comes next>`. It writes the file to the OS temp folder and attaches it in the chat. Don't commit just to hand off; Codex works in the same folder.
3. Start Codex in the project folder: "Read AGENTS.md and CLAUDE.md, follow ponytail, then the handoff at `<path>`. We're on step N of documentation/WORKFLOW.md." If it can't read the temp folder, paste the file into the prompt.
4. Repeat the rules that cost the most if broken: never stop the dev server on port 3000, ask before `db:reset` or `test:e2e`, no commits, no secrets in chat.

To come back, have Codex write a handoff (`$handoff`), start a fresh Claude Code session from it, and run Verify on Codex's diff before committing. The models judge differently, so Claude's review is the final check.
