// Shared class names for signed-in screens (Workspace style, documentation/design/).

// bg-card lets the page ground show through faintly (design/shell.md › Canvas).
export const card = "rounded-lg border border-hairline bg-card";

// A filter or switch button's count, as a small round chip. on: the picked navy button. A 0 fades, with no chip.
export const countChip = (n: number, on = false) =>
  `min-w-5 rounded-full px-1.5 text-center text-xs leading-5 font-medium tabular-nums ${on ? "bg-white/15 text-on-navy" : n ? "bg-copy-3 text-ink" : "text-placeholder"}`;

// Every button is 32px. One navy primary per page; everything else is a quiet
// text button that gets a pale fill on hover. Under 768px an invisible 7px
// strip above and below makes the tap area at least 44px tall (an outlined
// button's border takes 1px of each side) without changing the look.
const btn =
  "relative inline-flex h-8 items-center justify-center gap-1.5 rounded-md text-sm font-medium whitespace-nowrap transition-colors disabled:opacity-60 max-md:before:absolute max-md:before:inset-x-0 max-md:before:-inset-y-[7px]";

export const btnPrimary = `${btn} bg-navy-800 px-3 text-on-navy hover:bg-navy-600 active:bg-navy-900 disabled:cursor-wait`;

export const btnSecondary = `${btn} px-2.5 text-slate hover:bg-copy-2 hover:text-ink`;

// Outlined, like the cutoff list: Create new cutoff beside the switcher.
export const btnOutline = `${btn} border border-copy-edge bg-surface px-2.5 text-ink hover:bg-copy-2`;

// Row-level actions, in ink so they read as actions inside a card. The danger
// one is never filled red.
export const btnRow = `${btn} px-2.5 text-ink hover:bg-copy-2`;
export const btnRowDanger = `${btn} px-2.5 text-danger hover:bg-danger-bg`;

// A table row's icon-only action. Give it a title and an aria-label.
export const rowIcon = "grid size-8 place-items-center rounded-md text-slate hover:bg-copy-3 hover:text-ink focus-visible:outline-2 focus-visible:outline-link";

// Navy outline beside a navy primary in a row (Requests and approvals' Actions).
export const btnOutlineNavy = `${btn} border border-link px-2.5 text-link hover:bg-navy-800 hover:text-on-navy`;

// Approve in a request row: filled green, paired with btnDanger for Reject.
export const btnApprove = `${btn} bg-pay-net px-3 text-surface hover:opacity-85 active:opacity-75 disabled:cursor-wait`;

// Confirm decision when the picked card rejects (the review dialog): filled burgundy.
export const btnReject = `${btn} bg-brick px-3 text-surface hover:opacity-85 active:opacity-75 disabled:cursor-wait`;

// A risky action in a confirm dialog (archive, delete, remove): a red outline, never a red fill.
export const btnDanger = `${btn} border border-danger bg-surface px-3 text-danger hover:bg-danger-bg disabled:cursor-wait`;

// Plain tables (not worked in): no column rules, like DataTable.
export const th = "h-10 px-3 text-left text-xs font-medium whitespace-nowrap text-slate first:pl-5 last:pr-5";
export const td = "px-3 py-3 align-top first:pl-5 last:pr-5";

// The house table card's cells (design/components.md › Tables): mist header, a rule between columns, 38px rows.
export const cardTh = "h-9 bg-mist px-2 text-left text-xs font-medium whitespace-nowrap text-slate border-l border-rule first:border-l-0 first:pl-5 last:pr-5";
export const cardTd = "h-9.5 px-2 whitespace-nowrap border-l border-rule first:border-l-0 first:pl-5 last:pr-5";

// A row's name: a link in Working Navy, slate when the person isn't active.
export const nameLink = "font-medium text-link hover:text-link-hover hover:underline";

// Items in a Menu (components/menu.tsx), as links or buttons. The danger one is never filled red.
const item = "flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm whitespace-nowrap disabled:opacity-60";
export const menuItem = `${item} text-ink hover:bg-copy-2`;

export const input =
  "h-12 w-full rounded-md border border-line bg-surface px-3 text-sm text-ink placeholder:text-placeholder hover:border-line-strong focus-visible:border-link focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-link aria-[invalid=true]:border-danger";

// A band of three figures (Remittances' Totals by agency): three columns with hairlines between them once the band is
// 1024px wide (about a 1320px window), stacked rows with hairlines between them below
// that. Measured on the band, not the window, so anything that takes width
// from the page can't squeeze three columns together.
export const bandRow =
  "grid divide-y divide-hairline @min-[64rem]:grid-cols-3 @min-[64rem]:divide-x @min-[64rem]:divide-y-0 [&>*]:min-w-0 [&>*]:py-6 [&>*:first-child]:pt-0 [&>*:last-child]:pb-0 @min-[64rem]:[&>*]:px-8 @min-[64rem]:[&>*]:py-0 @min-[64rem]:[&>*:first-child]:pl-0 @min-[64rem]:[&>*:last-child]:pr-0";
