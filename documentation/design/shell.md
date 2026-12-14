# Design: Sign-in and the app shell

Part of the [design system](../DESIGN.md).

## Sign-in screens

The sign-in and authenticator pages (`/login`, `/two-factor`) keep their own design: a split card over a streak backdrop, a Google button, then the authenticator step (DES-2). Never reuse the streak backdrop or the split card inside the app.

## App screens: the Workspace style

Every signed-in screen (DES-5): a calm workspace that admins live in all day. Pages sit on the textured ground (`.app-ground`), figures have no cards, tables sit in a hairline card, actions are quiet, and rows are one line. Colour carries meaning only (foundations.md › Color).

## Shell

- A labelled sidebar, textured (`.rail-texture`) and glass over the ground (`.rail-glass`). Dividers split its links into groups: Dashboard and Itinerary; Payroll, Attendance and Employees; Inventory and Maintenance; the admin-only items (Admins, Employer, Roles); Help. A divider shows only when its group has a link the admin can see.
- The current page is a burgundy pill.
- A count sits on a nav item only when it's a queue that needs action (cutoffs waiting for review).
- **Sidebar control** (from 1024px, kept in a cookie): Expand on hover (default), Expanded or Collapsed. It controls the layout, so it stays apart from the theme choice. With reduced motion the rail opens without the slide or fade.
- **Theme:** Light and Dark, a two-way switch that is one Tab stop.
- **Sign out takes two clicks.** The first changes the row to "Click again to sign out"; it lapses after 3 seconds or when focus leaves. It stays slate, never red.
- Under 1024px the sidebar folds into a top bar with a Menu button that opens the nav as a full-screen `<dialog>`: focus stays inside, Escape closes it, focus returns to the button, and it closes after a nav link opens another screen.

## Canvas

The page frame (title, actions, back link, cards and figures) is in components.md › Page frame.

## Navigation

- The Dashboard is the first nav item and the screen everyone opens on after sign-in (DES-9). It is empty for now (DES-10).
- Payroll and Attendance each open on the current cutoff; the others are reached with Previous, Next, or the cutoff list (DES-7). `[` and `]` move between cutoffs, except while typing or with a dialog open.
- Archived records have their own page per area, linked from the list.
