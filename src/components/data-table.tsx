"use client";

import { Fragment, memo, useCallback, useDeferredValue, useEffect, useId, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowDownward, ArrowUpward, ChevronLeft, ChevronRight, Close, KeyboardArrowDown, Schedule, Search, SwapVert } from "@material-symbols-svg/react/w300";
import Decimal from "decimal.js";
import { formatMinutes } from "@/lib/attendance";
import { formatLongDate, formatStamp, formatStampTime } from "@/lib/dates";
import { formatPeso } from "@/lib/money";
import { pageNumbers } from "@/lib/pages";
import { DepartmentTag } from "./department-tag";
import { FILLED, Status, type StatusTone } from "./status";
import { card } from "./ui";

// A table people work in: search, a dropdown filter per category column, and
// click-to-sort headers. Rows arrive as plain data from the server; the table
// formats them, so sorting and totals use the real values. One line per row
// (DES-7); the header and totals stick to the page from md up. It sits in a
// card whose border is the table's outer line (table cards, 2026-11-22).

export type Cell = string | number | boolean | null;
export type Row = Record<string, Cell>;

type Tone = "plain" | StatusTone;

export type Column = {
  key: string;
  label: string;
  /**
   * money: a decimal string like "11900.00"; minutes: a number of minutes.
   * employee: a "Last, First" name with an initials disc and flags.
   * department: a name drawn as a tag, in the department's colour (or stone with no colour key).
   * date: an ISO date like "2026-10-27", shown as "October 27, 2026".
   * stamp: a timestamp, shown as "Oct 24, 2026, 3:39 PM"; time: the same, shown as "3:39 PM".
   */
  kind?: "text" | "number" | "money" | "minutes" | "pill" | "employee" | "department" | "date" | "stamp" | "time";
  /** In a row's details: wrap long text and keep its line breaks (the audit log's full change). */
  wrap?: boolean;
  /** Take the rest of the row's width and end long text in "…" (the audit log's Change). */
  fill?: boolean;
  /** Draw the cell from the table's `rich` prop; the row's value stays the plain text for search and sort. */
  rich?: boolean;
  align?: "left" | "center" | "right";
  /** Key of a short note after the value, on the same line unless `subBelow`. */
  sub?: string;
  /** Put the note on its own line under the value, so the values line up. */
  subBelow?: boolean;
  /** Key of a flag that turns the note amber (something to look at). */
  subWarn?: string;
  /** employee and department: key of the department's colour (REC-2). */
  colour?: string;
  /** employee: key of the employee status, for the On leave and Separated flags. */
  status?: string;
  /** employee: key of an amber flag's text, like "Needs a look", shown after the name as a small amber badge (design/components.md › Status). */
  flag?: string;
  /** employee: key of a navy flag's text, shown after the name, like Previous employer on the BIR 2316 tab. */
  waitingFlag?: string;
  /** employee: key of the waiting-requests text, shown after the name as a small amber badge so it stands out (design/components.md › Status). */
  requestFlag?: string;
  /** Key holding a link: the value becomes a link that covers the whole row. */
  link?: string;
  /** Open the link in a new tab, like a PDF (no prefetch: it would build the file). */
  linkNewTab?: boolean;
  /** Key of a flag that greys the value (someone no longer active). */
  muted?: string;
  /** For kind "pill": value → label and colour. Values missing here show as plain text. */
  pills?: Record<string, { label: string; tone: Tone }>;
  /** For kind "pill": a quiet tinted pill instead of a dot and label (the item list's Status, INV-14). */
  filled?: boolean;
  /** Offer a dropdown filter of this column's values. */
  filter?: boolean;
  /** The filter's "everything" option, like "All departments". */
  filterAll?: string;
  /** Don't give it a column (saves width): for a filter, or a line in a row's details. */
  filterOnly?: boolean;
  /** Add this money or number column up in the footer. */
  total?: boolean;
  /** Show this money column's average in the footer instead, blanks left out. */
  average?: boolean;
  strong?: boolean;
  /** Show zero as a dash. */
  dashZero?: boolean;
  hide?: "sm" | "md" | "lg" | "xl" | "2xl" | "wide";
};

// A column shows once the table itself has the room (a container query on the
// table's box), not the window: the sidebar takes up to 192px from 1024px up, so
// window widths overstate the room. sm 640, md 768, lg 1024, xl 1280, 2xl
// 1696 and wide 2128 px of table (measured: the register needs 1670 for its 12 columns, all 18 fit at wide).
const HIDE = {
  sm: "hidden @min-[40rem]/table:table-cell",
  md: "hidden @min-[48rem]/table:table-cell",
  lg: "hidden @min-[64rem]/table:table-cell",
  xl: "hidden @min-[80rem]/table:table-cell",
  "2xl": "hidden @min-[106rem]/table:table-cell",
  // The register's widest columns only fit from here.
  wide: "hidden @min-[133rem]/table:table-cell",
};
// Past the widest breakpoint a detail column hides at, every line is in the
// row already, so the details toggle goes.
const SHOWN_FROM = {
  sm: "@min-[40rem]/table:hidden",
  md: "@min-[48rem]/table:hidden",
  lg: "@min-[64rem]/table:hidden",
  xl: "@min-[80rem]/table:hidden",
  "2xl": "@min-[106rem]/table:hidden",
  wide: "@min-[133rem]/table:hidden",
};
// The floating totals bar's right end: on the last column once the details
// column hides, at the same breakpoint.
const ENDS_FROM = {
  sm: "@min-[40rem]/table:rounded-r-lg @min-[40rem]/table:border-r",
  md: "@min-[48rem]/table:rounded-r-lg @min-[48rem]/table:border-r",
  lg: "@min-[64rem]/table:rounded-r-lg @min-[64rem]/table:border-r",
  xl: "@min-[80rem]/table:rounded-r-lg @min-[80rem]/table:border-r",
  "2xl": "@min-[106rem]/table:rounded-r-lg @min-[106rem]/table:border-r",
  wide: "@min-[133rem]/table:rounded-r-lg @min-[133rem]/table:border-r",
};
const BREAKPOINTS = Object.keys(SHOWN_FROM) as (keyof typeof SHOWN_FROM)[];
// Statuses are a micro-dot and a label (design/components.md › Status).
const STATUS_FLAG: Record<string, [string, StatusTone]> = {
  on_leave: ["On leave", "amber"],
  separated: ["Separated", "grey"],
};
// Quiet controls: no border until hovered or focused, like the rest of the toolbar.
const control =
  "h-8 rounded-md bg-transparent px-2 text-sm text-slate hover:bg-copy-2 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-link";
// Cells: 38px rows with a rule between columns; the card draws the edges. The header
// and footer stick from md up; under md the table scrolls sideways in its own
// box, where sticky can't work. md:top-13 clears the phone top bar, which shows
// until lg.
const cell = "h-9.5 px-2 whitespace-nowrap";
// The first and last columns get 20px on their outer side, so the text lines
// up with the card's heading. By index: a details column can hide after them.
const edge = (i: number, n: number) => `${i === 0 ? "pl-5" : ""} ${i === n - 1 ? "pr-5" : ""}`;
// A left rule, so a column hidden at this width takes its line with it. The
// header draws it as a shadow: a collapsed border stays behind when the cell sticks.
const divider = "border-l border-rule first:border-l-0";
const headCell = "sticky top-0 z-10 h-9 bg-mist p-0 text-left text-xs font-medium text-slate max-md:static md:max-lg:top-13";
// The totals float as a rounded bar 12px above the window's bottom edge; at
// rest after the last row it sits 8px above the card's bottom.
// Cells can't round in a collapsed table, so each holds a div that draws its
// part of the bar.
const footCell = "sticky bottom-1 z-10 p-0 pt-2 pb-2 max-md:static";
const footPart = "flex h-10 items-center border-y border-navy-900 bg-mist px-2 whitespace-nowrap text-ink shadow-[0_10px_20px_-12px_var(--float-shadow-color)]";

function display(col: Column, value: Cell): string {
  if (value === null || value === "") return "—";
  if (col.kind === "money") return col.dashZero && new Decimal(value as string).isZero() ? "—" : formatPeso(value as string);
  if (col.kind === "minutes") return value ? formatMinutes(Number(value)) : "—";
  if (col.kind === "pill") return col.pills?.[String(value)]?.label ?? String(value);
  if (col.kind === "date") return formatLongDate(String(value));
  if (col.kind === "stamp") return formatStamp(String(value));
  if (col.kind === "time") return formatStampTime(String(value));
  if (col.kind === "number") return col.dashZero && Number(value) === 0 ? "—" : Number(value).toLocaleString("en-US");
  return String(value);
}

function compare(col: Column, a: Cell, b: Cell) {
  if (a === null || a === "") return b === null || b === "" ? 0 : 1;
  if (b === null || b === "") return -1;
  if (col.kind === "money") return new Decimal(a as string).comparedTo(new Decimal(b as string));
  if (col.kind === "number" || col.kind === "minutes") return Number(a) - Number(b);
  if (col.kind === "date" || col.kind === "stamp" || col.kind === "time") return String(a).localeCompare(String(b));
  return display(col, a).localeCompare(display(col, b), "en", { numeric: true });
}

// "Santos, Maria" → "MS".
function initials(name: string) {
  const [last, first = ""] = name.split(", ");
  return (first.charAt(0) + last.charAt(0)).toUpperCase();
}

type LinkClick = (id: string, e: React.MouseEvent) => void;

function renderValue(c: Column, r: Row, onLinkClick?: (e: React.MouseEvent) => void) {
  const text = display(c, r[c.key]);
  const muted = c.muted && r[c.muted];
  if (c.kind === "department" && r[c.key]) {
    return <DepartmentTag name={text} colour={c.colour && r[c.colour] ? String(r[c.colour]) : null} />;
  }
  const pill = c.kind === "pill" ? c.pills?.[String(r[c.key])] : undefined;
  if (pill && c.filled && pill.tone !== "plain") {
    return <span className={`inline-flex rounded-md px-2 py-0.5 text-xs font-medium ${FILLED[pill.tone]}`}>{pill.label}</span>;
  }
  if (pill) return pill.tone === "plain" ? <span className="text-slate">{pill.label}</span> : <Status tone={pill.tone}>{pill.label}</Status>;

  const linked = c.link && r[c.link];
  const money = c.kind === "money" && r[c.key] !== null && r[c.key] !== "" ? new Decimal(r[c.key] as string) : null;
  const value = linked ? (
    <Link
      href={String(r[c.link!])}
      {...(c.linkNewTab ? { target: "_blank", rel: "noopener", prefetch: false } : {})}
      onClick={onLinkClick}
      className={`font-medium after:absolute after:inset-0 hover:underline hover:decoration-line-strong hover:underline-offset-3 ${muted ? "text-slate" : "text-ink"}`}
    >
      {text}
    </Link>
  ) : (
    <span
      className={`${money?.isNegative() ? "text-danger" : muted || text === "—" || (c.strong && money?.isZero()) ? "text-slate" : "text-ink"} ${c.strong && !money?.isZero() ? "font-semibold" : ""}`}
    >
      {text}
    </span>
  );
  if (c.kind !== "employee") return value;

  const colour = c.colour ? r[c.colour] : null;
  const status = c.status ? STATUS_FLAG[String(r[c.status])] : undefined;
  const flag = c.flag ? r[c.flag] : null;
  const waitingFlag = c.waitingFlag ? r[c.waitingFlag] : null;
  const requestFlag = c.requestFlag ? r[c.requestFlag] : null;
  return (
    <span className="inline-flex items-center">
      <span
        aria-hidden="true"
        style={colour ? ({ "--dept": `var(--chart-${colour})` } as CSSProperties) : undefined}
        className={`mr-2.5 grid size-5.5 shrink-0 place-items-center rounded-full text-xs font-semibold tracking-tight ${colour ? "dept-tag" : "bg-copy-3 text-slate"}`}
      >
        {initials(text)}
      </span>
      {value}
      {status ? <Status tone={status[1]} className="ml-2.5">{status[0]}</Status> : null}
      {flag ? (
        <span className={`ml-2.5 inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium whitespace-nowrap ${FILLED.amber}`}>{String(flag)}</span>
      ) : null}
      {waitingFlag ? <Status tone="navy" className="ml-2.5">{String(waitingFlag)}</Status> : null}
      {requestFlag ? (
        <span className={`ml-2.5 inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium whitespace-nowrap ${FILLED.amber}`}>
          <Schedule width={14} height={14} aria-hidden="true" className="shrink-0" />
          {String(requestFlag)}
        </span>
      ) : null}
    </span>
  );
}

function note(c: Column, r: Row) {
  if (!c.sub || r[c.sub] === null || r[c.sub] === "") return null;
  return (
    <span className={`text-xs ${c.subBelow ? "mt-0.5 block leading-4" : "ml-1.5"} ${c.subWarn && r[c.subWarn] ? "text-notice-ink" : "text-slate"}`}>
      {String(r[c.sub])}
    </span>
  );
}

type RowProps = {
  row: Row;
  id: string;
  shown: Column[];
  detailCols: Column[] | null;
  untilWide: string;
  span: number;
  layout: string;
  isOpen: boolean;
  onToggle: (id: string) => void;
  isSelected: boolean;
  onLinkClick?: LinkClick;
  node?: ReactNode;
};

const sameRow = (a: Row, b: Row) => {
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((k) => a[k] === b[k]);
};

const TableRow = memo(
  function TableRow({ row: r, id, shown, detailCols, untilWide, span, isOpen, onToggle, isSelected, onLinkClick, node }: RowProps) {
    const linkClick = onLinkClick ? (e: React.MouseEvent) => onLinkClick(id, e) : undefined;
    // The toggle names the row by its fill column (the audit log's sentence), else its first.
    const named = shown.find((c) => c.fill) ?? shown[0];
    // No toggle on a row whose details are all blank.
    const hasDetails = detailCols?.some((c) => r[c.key] !== null && r[c.key] !== "");
    return (
      <>
        <tr
          data-row={id}
          aria-current={isSelected || undefined}
          className={`relative transition-colors border-b border-rule ${isSelected ? "bg-active" : isOpen ? "bg-copy-2 hover:bg-copy-2" : "hover:bg-copy-2"}`}
        >
          {shown.map((c, i) => {
            const Tag = i === 0 ? "th" : "td";
            const value = c.rich ? node : renderValue(c, r, linkClick);
            return (
              <Tag
                key={c.key}
                scope={i === 0 ? "row" : undefined}
                className={`${cell} ${edge(i, shown.length)} ${divider} ${c.subBelow ? "py-2.5" : ""} ${c.fill ? "w-full max-w-0" : ""} font-normal ${c.align === "right" ? "text-right tabular-nums" : c.align === "center" ? "text-center" : "text-left"} ${c.hide ? HIDE[c.hide] : ""} ${
                  // The open row's mark: a navy bar on its left edge, so it stands out from a hovered row.
                  i === 0 && isSelected ? "shadow-[inset_3px_0_0_var(--navy-800)]" : ""
                }`}
              >
                {c.fill ? (
                  <div title={String(r[c.key] ?? "")} className="min-w-60 truncate">
                    {value}
                  </div>
                ) : (
                  value
                )}
                {note(c, r)}
              </Tag>
            );
          })}
          {detailCols ? (
            <td className={`${cell} pr-3 text-right ${untilWide}`}>
              {/* Above the row's link, which covers the whole row. */}
              {hasDetails ? (
                <button
                  type="button"
                  onClick={() => onToggle(id)}
                  aria-expanded={isOpen}
                  aria-label={`${isOpen ? "Hide" : "Show"} details for ${display(named, r[named.key])}`}
                  className="relative z-[1] inline-grid size-8 place-items-center rounded-md text-slate hover:bg-copy-3 hover:text-ink focus-visible:outline-2 focus-visible:outline-link"
                >
                  <KeyboardArrowDown width={16} height={16} aria-hidden="true" className={`transition-transform ${isOpen ? "rotate-180" : ""}`} />
                </button>
              ) : null}
            </td>
          ) : null}
        </tr>
        {isOpen && hasDetails ? (
          <tr className={`border-b border-rule bg-copy-2 ${untilWide}`}>
            <td colSpan={span} className="p-0">
              {/* Pinned left: under md the table scrolls sideways in its own box. */}
              <dl className={`sticky left-0 grid w-[calc(100vw-2rem)] grid-cols-[1fr_auto] gap-x-6 gap-y-1 pr-2 pb-3 pl-11 tabular-nums ${detailCols!.some((c) => c.wrap) ? "max-w-3xl" : "max-w-md"}`}>
                {detailCols!.map((c) =>
                  c.wrap ? (
                    // The whole value, one line per line break, under the row's own line.
                    <Fragment key={c.key}>
                      <dt className="sr-only">{c.label}</dt>
                      <dd className="col-span-2 leading-5 whitespace-pre-line">{renderValue(c, r)}</dd>
                    </Fragment>
                  ) : (
                    <Fragment key={c.key}>
                      <dt className={c.strong ? "font-semibold text-ink" : "text-slate"}>{c.label}</dt>
                      <dd className="text-right">{renderValue(c, r)}</dd>
                    </Fragment>
                  ),
                )}
              </dl>
            </td>
          </tr>
        ) : null}
      </>
    );
  },
  (a, b) =>
    a.isOpen === b.isOpen &&
    a.isSelected === b.isSelected &&
    a.onLinkClick === b.onLinkClick &&
    a.layout === b.layout &&
    a.untilWide === b.untilWide &&
    a.onToggle === b.onToggle &&
    a.node === b.node &&
    sameRow(a.row, b.row),
);

export function DataTable({
  columns,
  rows,
  rowKey,
  searchKeys,
  searchLabel = "Search",
  noun = ["row", "rows"],
  caption,
  view,
  initialFilters = {},
  details,
  selected = null,
  onLinkClick,
  onShown,
  pageSize,
  group,
  rich,
  legend,
}: {
  columns: Column[];
  rows: Row[];
  rowKey: string;
  searchKeys: string[];
  searchLabel?: string;
  /** How to count rows in the footer and the "showing" line: ["employee", "employees"]. */
  noun?: [string, string];
  caption?: string;
  /** The toolbar's label, like "Register" or "All employees". */
  view?: string;
  /** Row key → value to start filtered by; any key on the row, not only a column. */
  initialFilters?: Record<string, string>;
  /** Column keys a row can open to show under it, labelled, whatever the screen width. */
  details?: string[];
  /** Row key to highlight as the one open beside the table. */
  selected?: string | null;
  /** Called on a click of a row's link, before it navigates; call preventDefault to keep the page. Keep it stable. */
  onLinkClick?: LinkClick;
  /** The shown rows' keys in order, after search, filters and sort; called when they change. */
  onShown?: (keys: string[]) => void;
  /** Show this many rows a page, with a footer under the table: the range, the pages and the totals. Replaces the floating totals bar. */
  pageSize?: number;
  /** Key of each row's group, like the audit log's day. Unsorted, the toolbar gets its own card and each group its own table card, under a heading with its count that folds it; the rows keep their own order. Sorted, it's one table. */
  group?: string;
  /** Row key → cell for the `rich` column, drawn on the server (the audit log's Change sentence). */
  rich?: Record<string, ReactNode>;
  /** A key to the table's marks, at the toolbar's right end (the Admins sign-in setup icons). */
  legend?: ReactNode;
}) {
  // The search, filters and sort start from the address and are written back
  // to it (?q=, ?<column>=, ?sort=gross or -gross), so a reload or a shared
  // link shows the same rows. Filter keys are this table's filter columns plus
  // any initialFilters key.
  const params = useSearchParams();
  const [filterKeys] = useState(() => [...columns.filter((c) => c.filter).map((c) => c.key), ...Object.keys(initialFilters)]);
  const [query, setQuery] = useState(() => params.get("q") ?? "");
  const [opened, setOpened] = useState<string | null>(null);
  const deferredQuery = useDeferredValue(query);
  const [page, setPage] = useState(() => Math.max(1, Number(params.get("page")) || 1));
  const [filters, setFilters] = useState<Record<string, string>>(() => ({
    ...initialFilters,
    ...Object.fromEntries(filterKeys.flatMap((k) => (params.get(k) ? [[k, params.get(k)!]] : []))),
  }));
  const [sort, setSort] = useState<{ key: string; dir: 1 | -1 } | null>(() => {
    const s = params.get("sort") ?? "";
    const key = s.replace(/^-/, "");
    return columns.some((c) => c.key === key) ? { key, dir: s.startsWith("-") ? -1 : 1 } : null;
  });

  // Replaced, not pushed, and after a pause, so typing doesn't fill the history.
  useEffect(() => {
    const t = setTimeout(() => {
      const p = new URLSearchParams(location.search);
      const put = (k: string, v: string | undefined) => (v ? p.set(k, v) : p.delete(k));
      put("q", query.trim());
      for (const k of filterKeys) put(k, filters[k]);
      put("sort", sort ? `${sort.dir === -1 ? "-" : ""}${sort.key}` : undefined);
      put("page", pageSize && page > 1 ? String(page) : undefined);
      const next = p.toString();
      if (next !== location.search.slice(1)) history.replaceState(null, "",next ? `?${next}` : location.pathname);
    }, 300);
    return () => clearTimeout(t);
  }, [query, filters, sort, page, pageSize, filterKeys, params]);

  const options = useMemo(
    () =>
      columns
        .filter((c) => c.filter)
        .map((c) => ({
          col: c,
          values: [...new Set(rows.map((r) => r[c.key]).filter((v) => v !== null && v !== ""))]
            .map((v) => ({ value: String(v), label: display(c, v) }))
            .sort((a, b) => a.label.localeCompare(b.label)),
        })),
    [columns, rows],
  );

  const visible = useMemo(() => {
    // Dashes are ignored, so "6789" finds a masked "•••-••6-789-000" (REC-3).
    const plain = (v: unknown) => String(v ?? "").toLowerCase().replace(/-/g, "");
    const q = plain(deferredQuery.trim());
    let out = rows.filter(
      (r) =>
        (!q || searchKeys.some((k) => plain(r[k]).includes(q))) &&
        Object.entries(filters).every(([k, v]) => !v || String(r[k] ?? "") === v),
    );
    if (sort) {
      const col = columns.find((c) => c.key === sort.key)!;
      out = [...out].sort((a, b) => compare(col, a[sort.key], b[sort.key]) * sort.dir);
    }
    return out;
  }, [rows, deferredQuery, filters, sort, columns, searchKeys]);

  useEffect(() => onShown?.(visible.map((r) => String(r[rowKey]))), [visible, onShown, rowKey]);

  const filtered = visible.length !== rows.length;
  const shown = columns.filter((c) => !c.filterOnly);
  const nounFor = (n: number) => (n === 1 ? noun[0] : noun[1]);
  const detailCols = (details ?? []).map((k) => columns.find((c) => c.key === k)!);
  const span = shown.length + (details ? 1 : 0);
  const widest = BREAKPOINTS.findLast((b) => detailCols.some((c) => c.hide === b));
  const untilWide = widest ? SHOWN_FROM[widest] : "";
  // Rows from the server are new objects after every refresh; TableRow skips
  // those whose values and columns didn't change.
  const layout = JSON.stringify([columns, details]);
  const headingId = useId();
  const toggle = useCallback((key: string) => setOpened((o) => (o === key ? null : key)), []);

  // A page past the end (rows filtered away) shows the last page.
  const pages = pageSize ? Math.max(1, Math.ceil(visible.length / pageSize)) : 1;
  const current = Math.min(page, pages);
  const pageRows = pageSize ? visible.slice((current - 1) * pageSize, current * pageSize) : visible;
  const groupCounts = useMemo(() => {
    const counts = new Map<Cell, number>();
    if (group) for (const r of visible) counts.set(r[group], (counts.get(r[group]) ?? 0) + 1);
    return counts;
  }, [group, visible]);
  const totalOf = (c: Column) =>
    c.kind === "money"
      ? visible.reduce((t, r) => t.plus(new Decimal((r[c.key] as string) ?? 0)), new Decimal(0)).toFixed(2)
      : visible.reduce((t, r) => t + Number(r[c.key] ?? 0), 0);

  function clearAll() {
    setQuery("");
    setFilters({});
    setPage(1);
  }

  function toggleSort(key: string) {
    setPage(1);
    setSort((s) => (!s || s.key !== key ? { key, dir: 1 } : s.dir === 1 ? { key, dir: -1 } : null));
  }

  const toolbar = (
    <div className="flex flex-wrap items-center gap-1 border-b border-hairline py-3 pr-3 pl-5">
      {view ? (
        <h2 id={headingId} className="mr-2 text-base font-semibold text-ink">
          {view}
        </h2>
      ) : null}
      {/* The count and Clear sit on the left, so the search and filters on the right never move when they change. */}
      <p className="mr-auto px-2 text-sm text-slate tabular-nums" aria-live="polite">
        {filtered ? `${visible.length} of ${rows.length}` : `${rows.length} ${nounFor(rows.length)}`}
        {filtered || sort ? (
          <button
            type="button"
            onClick={() => {
              clearAll();
              setSort(null);
            }}
            className="ml-3 font-medium text-link hover:text-link-hover hover:underline"
          >
            Clear
          </button>
        ) : null}
      </p>
      {/* On phones the search takes its own line, under the filters. */}
      <label className="relative max-sm:order-last max-sm:basis-full">
        <span className="sr-only">{searchLabel}</span>
        <Search width={15} height={15} aria-hidden="true" className="pointer-events-none absolute top-1/2 left-2 -translate-y-1/2 text-slate" />
        <input
          type="search"
          name="q"
          autoComplete="off"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setPage(1);
          }}
          placeholder={`${searchLabel}…`}
          className={`${control} w-60 pr-8 pl-7 max-sm:w-full text-ink placeholder:text-placeholder focus-visible:bg-copy-2 [&::-webkit-search-cancel-button]:hidden`}
        />
        {query ? (
          <button
            type="button"
            aria-label="Clear the search"
            onClick={(e) => {
              setQuery("");
              setPage(1);
              (e.currentTarget.previousElementSibling as HTMLInputElement).focus();
            }}
            className="absolute top-1/2 right-1 grid size-6 -translate-y-1/2 place-items-center rounded text-slate hover:bg-copy-3 hover:text-ink focus-visible:outline-2 focus-visible:outline-link"
          >
            <Close width={14} height={14} aria-hidden="true" />
          </button>
        ) : null}
      </label>
      {options.map(({ col, values }) => (
        <label key={col.key}>
          <span className="sr-only">Filter by {col.label}</span>
          <select
            value={filters[col.key] ?? ""}
            onChange={(e) => {
              setFilters((f) => ({ ...f, [col.key]: e.target.value }));
              setPage(1);
            }}
            className={control}
          >
            <option value="">{col.filterAll ?? `All ${col.label.toLowerCase()}`}</option>
            {values.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
        </label>
      ))}
      {legend}
    </div>
  );

  const tableFor = (list: Row[]) => (
    // No overflow on the card, so the header and totals can stick; under md
    // this box scrolls sideways, so it rounds to the card's bottom corners.
    <div className="@container/table relative max-md:overflow-x-auto max-md:rounded-b-[7px]">
      <table className="w-full text-sm [&>tbody>tr:last-child]:border-b-0">
        {caption ? <caption className="sr-only">{caption}</caption> : null}
        <thead>
          <tr>
            {shown.map((c, i) => {
              const active = sort?.key === c.key;
              const Icon = !active ? SwapVert : sort.dir === 1 ? ArrowUpward : ArrowDownward;
              return (
                <th
                  key={c.key}
                  scope="col"
                  aria-sort={active ? (sort.dir === 1 ? "ascending" : "descending") : undefined}
                  className={`${headCell} ${c === shown[0] ? "shadow-[inset_0_-1px_0_var(--hairline)]" : "shadow-[inset_1px_0_0_var(--rule),inset_0_-1px_0_var(--hairline)]"} ${c.hide ? HIDE[c.hide] : ""}`}
                >
                  <button
                    type="button"
                    onClick={() => toggleSort(c.key)}
                    className={`group flex size-full items-center gap-1 px-2 whitespace-nowrap ${edge(i, shown.length)} hover:text-ink ${active ? "text-ink" : ""} ${c.align === "right" ? "flex-row-reverse" : c.align === "center" ? "justify-center before:w-3" : ""}`}
                  >
                    {c.label}
                    <Icon width={12} height={12} aria-hidden="true" className={active ? "" : "opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100"} />
                  </button>
                </th>
              );
            })}
            {details ? (
              <th scope="col" className={`${headCell} w-10 shadow-[inset_0_-1px_0_var(--hairline)] ${untilWide}`}>
                <span className="sr-only">Details</span>
              </th>
            ) : null}
          </tr>
        </thead>
        <tbody>
          {list.map((r) => (
            <TableRow
              key={String(r[rowKey])}
              row={r}
              id={String(r[rowKey])}
              shown={shown}
              detailCols={details ? detailCols : null}
              untilWide={untilWide}
              span={span}
              layout={layout}
              isOpen={opened === String(r[rowKey])}
              onToggle={toggle}
              isSelected={selected === String(r[rowKey])}
              onLinkClick={onLinkClick}
              node={rich?.[String(r[rowKey])]}
            />
          ))}
          {visible.length ? null : (
            <tr>
              <td colSpan={span} className="py-6 pl-5 text-slate">
                Nothing matches. <button type="button" onClick={clearAll} className="font-medium text-link hover:underline">Clear the search and filters</button>
              </td>
            </tr>
          )}
        </tbody>
        {!pageSize && columns.some((c) => c.total || c.average) && visible.length ? (
          <tfoot className="font-semibold">
            <tr>
              {shown.map((c, i) => {
                const Tag = i === 0 ? "th" : "td";
                const last = i === shown.length - 1;
                const values = c.average ? visible.flatMap((r) => (r[c.key] === null || r[c.key] === "" ? [] : [new Decimal(r[c.key] as string)])) : [];
                return (
                  <Tag key={c.key} scope={i === 0 ? "row" : undefined} className={`${footCell} ${c.hide ? HIDE[c.hide] : ""}`}>
                    <div
                      className={`${footPart} ${edge(i, shown.length)} ${i === 0 ? "rounded-l-lg border-l font-normal text-slate" : "border-l border-l-rule"} ${c.align === "right" ? "justify-end tabular-nums" : ""} ${
                        last ? (details ? (widest ? ENDS_FROM[widest] : "") : "rounded-r-lg border-r") : ""
                      }`}
                    >
                      {i === 0
                        ? `${filtered ? "Shown: " : ""}${visible.length} ${nounFor(visible.length)}`
                        : c.average
                          ? values.length
                            ? <><span className="mr-1.5 text-xs font-normal text-slate">Avg</span>{formatPeso(values.reduce((t, v) => t.plus(v), new Decimal(0)).div(values.length))}</>
                            : "—"
                          : c.total
                            ? // Through display(), so a zero total reads like the zero cells above it.
                              display(c, totalOf(c))
                            : null}
                    </div>
                  </Tag>
                );
              })}
              {details ? (
                <td className={`${footCell} ${untilWide}`}>
                  <div className={`${footPart} rounded-r-lg border-r border-l border-l-rule`} />
                </td>
              ) : null}
            </tr>
          </tfoot>
        ) : null}
      </table>
    </div>
  );

  const footer = pageSize ? (
    // Docked under the table: the range, the pages and the totals of every shown row, not only this page's.
    <div className="rounded-b-[7px] border-t border-hairline">
      <div className="grid items-center gap-x-4 px-5 text-sm max-md:gap-y-1 max-md:py-2 md:grid-cols-[1fr_auto_1fr]">
        <p className="text-slate tabular-nums">
          {visible.length ? (
            <><span className="text-ink">{(current - 1) * pageSize + 1}–{(current - 1) * pageSize + pageRows.length}</span> of {visible.length} {nounFor(visible.length)}</>
          ) : `No ${noun[1]}`}
        </p>
        <Pager current={current} pages={pages} onPage={setPage} />
        <p className="flex flex-wrap gap-x-4 text-slate md:justify-self-end">
          {columns.filter((c) => c.total).map((c) => (
            <span key={c.key}>
              {filtered ? "Filtered" : "Total"} {c.label.toLowerCase()}
              <span className="ml-2 text-base font-bold tracking-tight text-ink tabular-nums">{display(c, totalOf(c))}</span>
            </span>
          ))}
        </p>
      </div>
    </div>
  ) : null;

  // Unsorted with a group: the page's rows cut into one list per group, in their own order.
  const groups: Row[][] = [];
  if (group && !sort)
    for (const r of pageRows) {
      const g = groups.at(-1);
      if (g && g[0][group] === r[group]) g.push(r);
      else groups.push([r]);
    }

  if (!groups.length)
    return (
      <section aria-labelledby={view ? headingId : undefined} className={card}>
        {toolbar}
        {tableFor(pageRows)}
        {footer}
      </section>
    );

  // The toolbar in its own card, then each group's heading above its own table card.
  return (
    <div className="space-y-6">
      <section aria-labelledby={view ? headingId : undefined} className={`${card} [&>div]:border-b-0`}>
        {toolbar}
      </section>
      {groups.map((g) => {
        const label = String(g[0][group!] ?? "");
        const n = groupCounts.get(g[0][group!]) ?? 0;
        return (
          // The heading hides and shows its table; every group starts open.
          <details key={label} open className="group/fold">
            <summary className="mb-2 flex w-fit cursor-pointer list-none items-center gap-1 rounded pr-1 [&::-webkit-details-marker]:hidden focus-visible:outline-2 focus-visible:outline-link">
              <KeyboardArrowDown width={18} height={18} aria-hidden="true" className="-rotate-90 text-slate transition-transform group-open/fold:rotate-0" />
              <h2 className="text-base font-semibold text-ink">
                {label}{" "}
                <span className="ml-1.5 text-sm font-normal text-slate tabular-nums">{n} {nounFor(n)}</span>
              </h2>
            </summary>
            <div className={`${card} [&_thead_th:first-child]:rounded-tl-[7px] [&_thead_th:last-child]:rounded-tr-[7px]`}>{tableFor(g)}</div>
          </details>
        );
      })}
      {footer ? <div className={`${card} [&>div]:border-t-0`}>{footer}</div> : null}
    </div>
  );
}

const pageFocus = "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-link";
const pageArrow = `inline-flex w-9 items-center justify-center text-slate transition-colors hover:text-ink disabled:opacity-40 disabled:hover:text-slate ${pageFocus}`;

// Arrows, then the page numbers marked like the category tabs: the current page's
// short line sits on the footer's top hairline. "…" stands for longer gaps.
export function Pager({ current, pages, onPage }: { current: number; pages: number; onPage: (page: number) => void }) {
  const nums = pageNumbers(current, pages);
  return (
    <nav aria-label="Pages" className="flex h-11 items-stretch gap-1 justify-self-center md:-mt-px">
      <button type="button" aria-label="Previous page" className={pageArrow} disabled={current === 1} onClick={() => onPage(current - 1)}>
        <ChevronLeft width={16} height={16} aria-hidden="true" />
      </button>
      {nums.map((n, i) => (
        <Fragment key={n}>
          {i > 0 && n - nums[i - 1] > 1 ? <span aria-hidden="true" className="self-center px-1 text-slate">…</span> : null}
          <button
            type="button"
            aria-label={`Page ${n}`}
            aria-current={n === current ? "page" : undefined}
            onClick={() => onPage(n)}
            className={`inline-flex min-w-9 items-center justify-center border-t-2 px-2 tabular-nums transition-colors ${pageFocus} ${
              n === current ? "border-navy-800 font-semibold text-ink" : "border-transparent font-medium text-slate hover:border-hairline hover:text-ink"
            }`}
          >
            {n}
          </button>
        </Fragment>
      ))}
      <button type="button" aria-label="Next page" className={pageArrow} disabled={current === pages} onClick={() => onPage(current + 1)}>
        <ChevronRight width={16} height={16} aria-hidden="true" />
      </button>
    </nav>
  );
}
