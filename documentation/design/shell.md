# Design: Sign-in and the app shell

Part of the [design system](../DESIGN.md).

## Sign-in screens

The sign-in and second-step pages (`/login`, `/two-factor`) keep their own design: a split card over a streak backdrop, a Google button, then the second step (DES-2). Never reuse the streak backdrop or the split card inside the app.

- **Password sign-in** (ACC-2): folded so Google stays first. Below the Google button, a text link, "Use your email and password instead", opens a hairline rule with "or with your password" in `slate`, then Email and Password fields (Email takes focus) and an outlined, round "Sign in with password" button in the Google button's style. The intro names only Google. A refusal shows in red under the fields.

- **Second step** (ACC-2): one choice at a time. With a security key, the heading is "Use your security key" and the navy button of the same name starts the key's prompt. With an authenticator code too, a text link below swaps to the code form ("Use your authenticator code instead") and back. A failed or cancelled tap shows a red notice above the button, which tries again.
- **First-time setup** (ACC-2): the heading is "Set up your security key", with a Key name field, a `slate` line on the key's PIN and Windows' choice, and a navy "Set up security key" button. A text link below, "Use an authenticator app instead", swaps to the QR setup ("Set up your authenticator app"), whose link goes back. A refusal, such as the app being switched off, shows as the red notice above the button.

## App screens: the Workspace style

Every signed-in screen (DES-5): a calm workspace that admins live in all day. Pages sit on the textured ground (`.app-ground`), figures have no cards, tables sit in a hairline card, actions are quiet, and rows are one line. Colour carries meaning only (foundations.md › Color).

## Shell

- A labelled sidebar, textured (`.rail-texture`) and glass over the ground (`.rail-glass`). Dividers split its links into groups: Dashboard and Itinerary; Payroll, Attendance and Employees; Inventory and Maintenance; the admin-only items (Admins, Employer, Roles); Help. A divider shows only when its group has a link the admin can see.
- The current page is a burgundy pill. It slides to a link as soon as it is clicked (a `SlidingHighlight` with no `name`). A link under the pointer shows a lighter burgundy (`--rail-pill-hover`), so a click fades red into red.
- A count sits on a nav item only when it's a queue that needs action (cutoffs waiting for review).
- **Sidebar control** (from 1024px, kept in a cookie): Expand on hover (default), Expanded or Collapsed. It controls the layout, so it stays apart from the theme choice. With reduced motion the rail opens without the slide or fade.
- **Theme:** Light and Dark, a two-way switch that is one Tab stop.
- **Your account** sits in the admin card above Sign out, in the same quiet row, never in the nav list. On its page the row gets the hover fill.
- **Sign out takes two clicks.** The first changes the row to "Click again to sign out"; it lapses after 3 seconds or when focus leaves. It stays slate, never red.
- Under 1024px the sidebar folds into a top bar with a Menu button that opens the nav as a full-screen `<dialog>`: focus stays inside, Escape closes it, focus returns to the button, and it closes after a nav link opens another screen.

## Canvas

The page frame (title, actions, back link, cards and figures) is in components.md › Page frame.

## Navigation

- The Dashboard is the first nav item and the screen everyone opens on after sign-in (DES-9). It is empty for now (DES-10).
- Payroll and Attendance each open on the current cutoff; the others are reached with Previous, Next, or the cutoff list (DES-7). `[` and `]` move between cutoffs, except while typing or with a dialog open.
- Archived records have their own page per area, linked from the list.
