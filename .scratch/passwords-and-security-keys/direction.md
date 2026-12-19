# Direction: sign-in setup on the Admins pages

**Picked:** C · Icon marks (2026-12-18).
**Artboard:** https://claude.ai/code/artifact/5acf27f2-63b1-4d44-b990-8659e2d6c346#artboard-Marks
**Explored and not picked:** A · Plain columns (`#artboard-Main`), B · First and second step (`#artboard-Steps`), on the same canvas.
**Follows:** ticket 01 (ACC-9). It replaces the one-line sign-in setup ("Password set · No security keys · No authenticator code").

## Decisions

### Admins list

- The `slate` setup line under each admin's name goes away.
- A new **Sign-in setup** column sits between Sign-in and Last signed in. Like the other sign-in columns, only the Super Admin sees it.
- The cell holds three fixed slots, always in this order:
  1. Password: the `password` icon.
  2. Security keys: the `vpn_key` icon, then the count ("2").
  3. Authenticator code: the `mobile_lock_portrait` icon.
- Material Symbols Light, Outlined, weight 300, at 18px, in `ink`.
- A slot that isn't set up shows a `slate` dash, so the slots line up down the column.
- Each slot has a tooltip, such as "Password set", "2 security keys", "No authenticator code" or "Authenticator code still on".
- The cell has one `aria-label` with the whole setup in words, such as "Password set, 2 security keys, authenticator code still on". An admin with nothing set up reads "Nothing set up".
- A key in the toolbar names the three icons at 16px in `slate`: Password, Security keys, Authenticator code.
- The Sign-in column is unchanged: a micro-dot and label, navy for Active and amber for "Needs second-step setup" and "Hasn't signed in yet".

### An admin's page (Account card)

- The Sign-in setup row goes away.
- Under the card's rows, after a `rule` line, a **Sign-in setup** heading (Plex 600) heads a list of three lines. Each line has an icon at 20px, the method's name and its state on the right:
  - Password: "Set" or "Not set".
  - Security keys: the count ("2") or "None".
  - Authenticator code: "Still on" or "Off".
- A method that isn't set up shows its whole line, icon included, in `slate`.
- When the admin has no second step, a `slate` line under the list says "They set up a second step at their next sign-in."
- "Reset second step" (`btnRow`, as now) sits right under the list, so the reset is beside what it clears.
- The card's other rows stay as they are now. In the artboard, Employee record and Added were left out to save space; keep them.

### Wording

- "Still on" is kept for the authenticator code, because the code is being switched off (ACC-9).
- `signInSetupLine` in `src/lib/sign-in-setup.ts` no longer draws the UI. It can supply the `aria-label` text, in sentence case. Its tests follow whatever it returns.

## For Build to settle

Ask these in one round before any code (WORKFLOW step 5).

1. **Toolbar controls.** The artboard draws the search field and the filters with a 1px border. The repo's DataTable toolbar uses quiet controls with no border until hover. Keep the repo's look, or restyle the toolbar for the whole app? Recommended: keep the repo's look.
2. **Toolbar key.** DataTable has no place for a key in its toolbar. Add an optional slot to DataTable for it, or put the key in the page header's sub-line? Recommended: an optional toolbar slot, documented in `design/components.md`.
3. **Marks cell.** No DataTable `kind` draws icons. Use the existing `rich` prop (cells drawn on the server), or add a new `kind`? Recommended: `rich`, since only this page needs it. Check how `rich` cells sort and filter. The column probably needs neither.
4. **Status in the Account card.** The artboard shows the Sign-in row as a micro-dot and label. The page now prints plain text. Use the shared `Status` component there too? Recommended: yes, to match the list.

## Docs to update in Build

- `documentation/design/settings.md` › Admins: replace the setup-line rule with the marks column and the Account card list.
- `documentation/requirements/system-access.md` › ACC-9: the example line becomes the three methods. This is wording only; the rule doesn't change.
- `documentation/design/components.md`, if the DataTable toolbar slot is added.
