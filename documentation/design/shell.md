# Design: Sign-in and the app shell

Part of the [design system](../DESIGN.md).

## Sign-in screens

The sign-in and authenticator pages (`/login`, `/two-factor`), and only those.

- **Composition:** a surface card up to 800px wide (at least 600px tall from `md`), centered over a motion-blurred navy-and-mist streak backdrop with a few brick streaks, and split into a Mist half with the logo and a white half with the form. On phones the logo half folds into a slim band above the form. The card carries the one shadow.
- **Card:** 16px corners, 24px padding on phones and 40px from `sm`.
- **Rhythm:** 28px from the headline to the first field, 20px between fields, the status notice 20px above the action, and the primary button 24px below the last element. Link rows sit 12px under the field they serve, right-aligned.
- **Primary action:** one full-width navy pill, 48px tall, per form, at its foot.
- **Links:** Link Navy, underlined when they stand alone. A Back action carries a 16px leading arrow.
- **Authenticator code:** the same field, with the digits large, tabular, widely spaced and centered.
- The sign-in flow: a Google button, then the authenticator step (DES-2).

Never reuse the streak backdrop or the split card inside the app.

## App screens: the Workspace style

Every signed-in screen (DES-5). Chosen by the Super Admin.

- **The move:** a calm workspace that admins live in, like Notion.
- Pages sit directly on the cool-white Mist ground: figures have no cards; tables sit in a plain hairline card (design/components.md › Tables), like the three cutoff totals cards on Payroll (design/payroll.md), actions are quiet text buttons, and rows are one line.
- Colour carries meaning only: navy for actions, selection, links, attendance and gross pay; green for net pay and brick for deductions on the cutoff totals; the chart colours for which team, category or chart part; a brick tint for a holiday; amber for something to check; red for something wrong.

## Shell

- A 192px labelled sidebar (`rail`): pale navy `#e7edf7` with navy labels and icons in light mode, deep navy `#182238` with white ones in dark (Super Admin, 2026-11-27). It's textured, not a flat fill (`.rail-texture` in `globals.css`, its layers are `--rail-*` tokens per theme): a cool light in the top-right corner, a burgundy glow in the bottom-left, soft burgundy streaks at 128°, a fade down the rail and a fine grain over all of it. The phone menu sheet has the same texture. No top bar from 1024px up.
- **One ground** (Super Admin, 2026-11-28): on signed-in pages the texture covers the whole window, so the sidebar and the page read as one design (`.app-ground`, its layers are `--ground-*` tokens per theme). The ground holds a cool light in the top-right corner, a burgundy smear behind the title, soft burgundy streaks at 128°, the burgundy glow in the bottom-left, a fade down the window and the grain. It stays fixed while the page scrolls. In dark mode the ground takes a little of the rail's navy. The sidebar is glass over it: the rail colour at 55% with an 18px blur (`.rail-glass`). The phone menu sheet keeps its own solid texture.
- From 1024px the sidebar follows the admin's **Sidebar control** choice, kept in a browser cookie:
  - **Expand on hover** (the default): a 64px **icon rail** where only the nav icons show. Pointing at it, or tabbing into it, opens it to 192px over the page (it doesn't push the page) with the floating shadow, and the text fades in over 200ms. It closes when the pointer leaves and focus moves on.
  - **Expanded**: always 192px open, and the page moves over to make room.
  - **Collapsed**: always the 64px rail; it doesn't open on hover or focus.
  - With reduced motion it opens without the slide or fade. Below 1024px the menu sheet is unchanged and has no Sidebar control.
- Top of the sidebar: the company name on two lines, "Acme" over "Enterprises", with no logo. It fades out with the other text on the closed rail. Then the nav on a 42px pitch: 40px rows, 16px outline icons at 1.5px stroke, 13px labels in white. The company name is 17px, extra bold (Super Admin, 2026-11-27). Admin-only items (Admins, Roles) sit under a hairline divider, 12px above and below; there's no group label. In the closed rail the line is as wide as the icons.
- Active page: a burgundy pill (10px radius, a 1px burgundy outline): 15% with a navy label and burgundy icon in light mode, 45% with a white label and icon in dark. The label is 600. No bar at its edge.
- A count sits on a nav item only when it's a queue that needs action (cutoffs waiting for review).
- **Sidebar control:** an icon button (Iconoir `SidebarCollapse`) at the right of the company name. On a closed rail it sits over the faded name, in line with the nav icons, so Collapsed can always be undone. It opens a small "Sidebar control" menu below it with Expanded, Collapsed and Expand on hover. Each has a radio circle, and the current one has a dot. The menu is the rail's colour at 70% with a 12px blur, so the page shows faintly behind it. It controls the layout, so it stays apart from the theme choice.
- Bottom of the sidebar: a bar with a hairline outline on a faint card fill (`--rail-card`, 12px corners) holding only the theme choice.
  - **Theme:** Light and Dark, a two-way switch that is one Tab stop, with the arrow keys moving between them. The chosen one is filled in action navy (`navy-800`) with white text. The labels are 11px. An account still saved as System follows the device, with neither option marked.
  - On a closed rail the bar narrows to the icons' 40px and holds one 32px button showing the current theme's icon. Its label is "Switch to dark mode" or "Switch to light mode", and a click switches.
- Under the bar, a card on the same fill with a hairline outline (12px corners): a 32px initials circle (first and last name, burgundy text on a burgundy tint in light mode, white on a stronger tint in dark, no ring or online dot), the admin's name (12px) over their role (11px slate, plain text, never a badge), a hairline, then a "Sign out" row (12px, with the Iconoir `LogOut` icon).
  - **Sign out takes two clicks.** The first changes the row to "Click again to sign out"; it lapses after 3 seconds or when focus leaves. It stays slate, never red (Red means wrong, foundations.md).
  - On a closed rail the card narrows to 40px: the initials circle, the hairline and the sign-out icon, all centred on the nav icons. The text fades in as the rail opens. The phone menu always shows all of it.
- Under 1024px the sidebar folds into a 52px surface top bar: the company name and a 44px Menu button. The button opens the nav as a full-screen sheet, a native `<dialog>` opened with `showModal()`, so focus stays inside it, Escape closes it, and focus goes back to the Menu button. The sheet closes by itself after a nav link opens another screen.

## Canvas

- The page title is an h1 in Playfair Display at 40px (`text-title`), weight 800, in `heading` navy, and 30px on phones: a noun ("Employees"). On the cutoff pages the title names the period, month first: "Payroll for October 16–31, 2026" (`formatLongPeriod`). Under the title, an optional line in slate about the data. There is no rule under it. No page has a page icon (the "TEAM" card on Employees went on 2026-11-12).
- **The back link** above the title (`BackLink`) returns to the page you came from in this tab, named by that page's title: open Carlo Mendoza from Government remittances for October 2026, and it reads "← Government remittances" and opens that month again. The browser's Back and Forward keep it in step. When there's no earlier page (a new tab, a typed address), it goes to the page's parent with the parent's name ("← Employees"). Form pages you leave by saving (a new record, an upload, an import) are skipped. The trail lives in the tab's session storage, so it's gone when the tab closes.
- Actions sit at the right of the title row: at most one secondary and one primary, plus a **Menu** with a "⋯" icon for the area's other pages. The icon keeps it apart from the sidebar's Menu button on phones. Inventory's Release Items and Receive Items sit on the stockroom switch row, with the items they change. Other screens keep their actions in the title row.
- Payroll's Menu has two groups after a rule, with no headings and no nested menus: Reports & Exports; then Holidays, Deductions and **Settings** (Iconoir `Settings`). On a cutoff page Settings opens with that cutoff (`/payroll/settings?cutoff=<id>`). Create new cutoff and Change dates have a second row under the three dates: **Month** (a choice list of five months around the chosen one) and **Cutoff in the month** (First cutoff or Second cutoff), both choice lists that mark the dates' choice "Follows the dates". Both follow the dates until changed, with one slate line on what each takes.
- The **Export** button and **Reports & Exports** differ: Export downloads this cutoff's files; Reports & Exports is the page with every cutoff's downloads, the reports and their files.
- **Export works in steps** (`ExportSteps`, from the one list in `lib/exports.ts`): Payslips (PDF) and Register (PDF) end in a › and open their choices in the same box, under a back row naming the step (‹ Payslips (PDF)), which takes focus. Payslips → 1 per page (A6, A4, Letter (8.5 × 11), Long (8.5 × 13)) or 4 per page (A4, Letter, Long); Register (PDF) → A4, Letter, Long. The CSVs download in one click. The menu starts from the top every time it opens. The file is named after the choice, for example `payslips-4-per-page-letter-2026-11-01.pdf`.
- Cards are `card`: surface at 78% (80% in dark mode), so the ground shows through faintly, with a 1px hairline border and 8px corners, no shadow, and 20px padding. They hold forms and settings; tables and headline figures sit on the page without one. Blocks are 16–24px apart.
- **Headline figures** sit in a band between two hairlines, with no card: a 14px slate label over the value, 600, in `entered` (navy, Link Navy in dark mode). The lead figure is 30px, others 24px. No icons and no tinted tiles. Where one figure leads a page, the bordered **figure box** from the cutoff page takes its place (the cutoff page's totals and the reports, below).
- Choosing among a few options on the page (the months on Remittances) uses quiet 32px buttons, with the chosen one in navy-800.

## The Dashboard

`dashboard`: the "Dashboard" title, then the cutoff that covers today: its period as a 16px bold heading ("October 16–31, 2026") with quiet **Attendance** and **Payroll** links on the right (Payroll View only), and the **day strip** under it (`components/day-strip.tsx`, DES-10). With no cutoff covering today, one slate line: "No cutoff covers today."

- **Day strip:** tiles 4px apart with 8px corners.
- Working days are surface with a hairline ring; a day with everyone entered is `done-day`; today has a 2px `entered` ring on its usual fill, with "Today" in semibold in place of the weekday letter (an outline, so the page's one solid navy stays its primary button); rest days have a dashed `line-strong` outline; holidays are `holiday-bg` with `holiday-ink` text and a 10px flag.
- The bar is 3px, `entered` on `entered-track`.
- A working day after today that already has attendance (an import or a terminal punch can enter days ahead; Fill in present days fills only past days) is **filled ahead**: its bar is `entered` at 35%, it never counts as done, its label says "filled ahead", and the legend shows "Filled ahead" while any day is.
- Tiles don't move on hover, since they aren't controls.
- The legend is 12px slate, and the cutoff's holidays are named at its end.
- The strip counts its own tiles into one summary at the legend's right: "14 working days · 2 rest days · no holidays", plus "4 filled ahead" when there are any.

**Schedule only:** an account without Payroll View gets the same tiles with no bars, no `done-day` fill, no "filled ahead", and hover text that names only the day ("October 27", "October 25 · Rest day", or the holiday). The legend drops "Attendance entered".

## Navigation

- The Dashboard is the first nav item and the screen everyone opens on after sign-in (DES-9).
- Payroll and Attendance each open on the current cutoff; the others are reached with Previous, Next, or the cutoff list (DES-7). The two pages don't link to each other; the sidebar moves between them.
- Archived records have their own page per area, linked from the list.
