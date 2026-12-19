"use client";

import { useActionState, useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Add, BarChart, CalendarMonth, ChevronLeft, ChevronRight, MoreHoriz, Percent, Settings } from "@material-symbols-svg/react/w300";
import { Dialog } from "@/components/dialog";
import { ChoiceSelect } from "@/components/choice-select";
import { Menu } from "@/components/menu";
import { type CutoffTone, type DayInfo, DatePicker } from "@/components/date-picker";
import { btnOutline, btnPrimary, btnSecondary, menuItem } from "@/components/ui";
import { type Holiday, type OtherCutoff, HALF_LABEL, MAX_CUTOFF_DAYS, MAX_PAY_INTERVAL_DAYS, addDays, cutoffGap, isWorkingDay, payDayLimits, suggestedHalf, toDate } from "@/lib/cutoffs";
import { formatDayMonth, formatMonthYear, formatPeriod, shiftMonth } from "@/lib/dates";
import type { FormResult } from "@/lib/forms";
import { createCutoff } from "./actions";
import { CutoffSelect, type CutoffOption } from "./cutoff-select";

const href = (root: string, o: CutoffOption) => (o.when === "current" ? root : `${root}/cutoffs/${o.id}`);

// Where the switcher goes; an open payslip peek follows to the other cutoff (DES-11).
// On one employee's payslip page every cutoff, the current one too, has its own address.
function switchTo(base: string, o: CutoffOption, employeeId?: string) {
  if (employeeId) return `/payroll/cutoffs/${o.id}/payslips/${employeeId}`;
  const payslip = base === "/payroll" ? new URLSearchParams(location.search).get("payslip") : null;
  return href(base, o) + (payslip ? `?payslip=${encodeURIComponent(payslip)}` : "");
}

// Moves between cutoffs: previous and next, or pick any from the list. The
// current cutoff is the screen's home (/payroll or /attendance), so choosing
// it goes back there. "[" and "]" do the same as Previous and Next. With an
// `employeeId` it stays on that employee's payslip.
export function CutoffSwitcher({
  current,
  options,
  base = "/payroll",
  employeeId,
}: {
  current: string;
  options: CutoffOption[];
  base?: "/payroll" | "/attendance";
  employeeId?: string;
}) {
  const router = useRouter();
  const at = options.findIndex((o) => o.id === current);
  const go = (o: CutoffOption | undefined) => o && router.push(switchTo(base, o, employeeId));
  // On one employee's payslip page the switcher is one joined control in the page's top row.
  const joined = employeeId !== undefined;
  const step = "grid h-full w-9 place-items-center text-slate transition-colors hover:bg-copy-2 hover:text-ink disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-slate";

  // Not while typing, in a select, in an open dialog, or with a modifier held.
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.key !== "[" && e.key !== "]") || e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target as HTMLElement;
      if (t.closest("input, select, textarea, [contenteditable], dialog[open]")) return;
      const o = options[at + (e.key === "[" ? -1 : 1)];
      if (at < 0 || !o) return;
      e.preventDefault();
      router.push(switchTo(base, o, employeeId));
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [at, options, base, employeeId, router]);

  if (joined) {
    return (
      <div className="inline-flex h-8 items-stretch rounded-md border border-copy-edge bg-surface max-md:h-11">
        <button type="button" disabled={at <= 0} onClick={() => go(options[at - 1])} className={`${step} rounded-l-md border-r border-copy-edge`} aria-label="Previous cutoff" aria-keyshortcuts="[" title="Previous cutoff ([)">
          <ChevronLeft width={16} height={16} aria-hidden="true" />
        </button>
        <CutoffSelect current={current} options={options} joined go={go} />
        <button type="button" disabled={at < 0 || at >= options.length - 1} onClick={() => go(options[at + 1])} className={`${step} rounded-r-md border-l border-copy-edge`} aria-label="Next cutoff" aria-keyshortcuts="]" title="Next cutoff (])">
          <ChevronRight width={16} height={16} aria-hidden="true" />
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" disabled={at <= 0} onClick={() => go(options[at - 1])} className={btnSecondary} aria-label="Previous cutoff" aria-keyshortcuts="[" title="Previous cutoff ([)">
        <ChevronLeft width={16} height={16} aria-hidden="true" />
        <span className="max-sm:hidden">Previous</span>
      </button>
      <CutoffSelect current={current} options={options} joined={false} go={go} />
      <button type="button" disabled={at < 0 || at >= options.length - 1} onClick={() => go(options[at + 1])} className={btnSecondary} aria-label="Next cutoff" aria-keyshortcuts="]" title="Next cutoff (])">
        <span className="max-sm:hidden">Next</span>
        <ChevronRight width={16} height={16} aria-hidden="true" />
      </button>
    </div>
  );
}

type DateFieldName = "periodStart" | "periodEnd" | "payDay";

// A cutoff's three dates side by side (PAY-3), then its month and whether it's
// the month's first or second cutoff, shared by Create new cutoff and
// Change dates. The month and mark follow the dates until changed by hand. A gap since the previous cutoff is a warning, shown as
// the dates are chosen; everything else is checked on save, with each error
// under its field. The pay day's calendar greys out rest days, holidays, days
// before the period end and days more than 16 days from a neighbour's pay day (PAY-18). `others` leaves out the cutoff being changed.
export function CutoffDateFields(props: {
  id: string;
  values: Record<DateFieldName, string> & { payMonth?: string; half?: string };
  errors?: Record<string, string>;
  others: OtherCutoff[];
  restDays: number[];
  holidays: Holiday[];
  today: string;
}) {
  const { id, values } = props;
  const [start, setStart] = useState(values.periodStart);
  const [end, setEnd] = useState(values.periodEnd);
  const gap = start ? cutoffGap(start, props.others) : null;
  // The saved month and mark stand until a date changes; from then they follow
  // the dates, predicted from the start alone, until chosen by hand.
  const [saved, setSaved] = useState({ month: values.payMonth?.slice(0, 7) ?? "", half: values.half ?? "" });
  const [month, setMonth] = useState("");
  const [half, setHalf] = useState("");
  const dateChange = (set: (iso: string) => void) => (iso: string) => {
    set(iso);
    setSaved({ month: "", half: "" });
  };
  const suggested = start ? suggestedHalf(start, end) : null;
  const shownMonth = month || saved.month || suggested?.payMonth.slice(0, 7) || "";
  const shownHalf = half || saved.half || suggested?.half || "";
  // Two months either side of the shown one, or of today's.
  const months = [-2, -1, 0, 1, 2].map((by) => shiftMonth(shownMonth || props.today.slice(0, 7), by));
  const noFirst =
    shownHalf === "month_end" && shownMonth && !props.others.some((o) => o.payMonth === `${shownMonth}-01` && o.half === "first")
      ? `${formatMonthYear(`${shownMonth}-01`)} has no first cutoff, so this cutoff takes all of its SSS, PhilHealth and Pag-IBIG.`
      : null;

  const note = (iso: string) => {
    const h = props.holidays.find((x) => x.date === iso);
    if (h) return h.kind === "special_working" ? `${h.name} (special working day)` : h.name;
    return props.restDays.includes(toDate(iso).getUTCDay()) ? "Rest day" : undefined;
  };
  // A day already in another cutoff can't start or end this one; it's
  // coloured by whether that cutoff is past, current or upcoming.
  const toneOf = (o: OtherCutoff): CutoffTone =>
    o.periodEnd < props.today ? "past" : o.periodStart > props.today ? "upcoming" : "current";
  const taken = (iso: string): DayInfo | null => {
    const o = props.others.find((x) => x.periodStart <= iso && iso <= x.periodEnd);
    return o ? { off: true, cutoff: toneOf(o), note: `In the ${toneOf(o)} cutoff, ${formatPeriod(o.periodStart, o.periodEnd)}` } : null;
  };
  // The first other cutoff after the start: the period can't run into it.
  const next = start ? props.others.filter((o) => o.periodStart > start).sort((a, b) => (a.periodStart < b.periodStart ? -1 : 1))[0] : undefined;
  const limits = start && end ? payDayLimits(start, end, props.others) : null;
  const legend = (["past", "current", "upcoming"] as const).filter((t) => props.others.some((o) => toneOf(o) === t));

  const fields: { name: DateFieldName; label: string; openTo: string; shade?: { start: string; end: string } | null; onChange?: (iso: string) => void; dayInfo: (iso: string) => DayInfo; legend?: CutoffTone[] }[] = [
    { name: "periodStart", label: "Period start", openTo: values.periodStart || props.today, onChange: dateChange(setStart), legend, dayInfo: (iso) => taken(iso) ?? { note: note(iso) } },
    {
      name: "periodEnd",
      label: "Period end",
      openTo: start || props.today,
      onChange: dateChange(setEnd),
      legend,
      dayInfo: (iso) => {
        const inOther = taken(iso);
        if (inOther) return inOther;
        if (start && iso < start) return { off: true, note: "Before the period start" };
        if (next && iso > next.periodEnd) return { off: true, note: `Runs over the ${toneOf(next)} cutoff, ${formatPeriod(next.periodStart, next.periodEnd)}` };
        if (start && iso > addDays(start, MAX_CUTOFF_DAYS - 1)) return { off: true, note: `Longer than ${MAX_CUTOFF_DAYS} days` };
        return { note: note(iso) };
      },
    },
    {
      name: "payDay",
      label: "Pay day",
      openTo: end || start || props.today,
      shade: start && end ? { start, end } : null,
      dayInfo: (iso) => {
        if (end && iso < end) return { off: true, note: "Before the period end" };
        if (!isWorkingDay(iso, props.restDays, props.holidays)) return { off: true, note: note(iso) };
        if (limits?.before && iso > limits.before.latest) return { off: true, note: `More than ${MAX_PAY_INTERVAL_DAYS} days after ${formatDayMonth(limits.before.payDay)}` };
        if (limits?.after && iso < limits.after.earliest) return { off: true, note: `More than ${MAX_PAY_INTERVAL_DAYS} days before ${formatDayMonth(limits.after.payDay)}` };
        return { note: note(iso) };
      },
    },
  ];

  return (
    <>
      <div className="grid items-start gap-4 sm:grid-cols-3">
        {fields.map((f) => {
          const error = props.errors?.[f.name];
          return (
            <div key={f.name}>
              <label htmlFor={`${id}-${f.name}`} className="mb-1.5 block text-sm font-medium text-ink">{f.label}</label>
              <DatePicker
                id={`${id}-${f.name}`}
                name={f.name}
                today={props.today}
                defaultValue={values[f.name]}
                openTo={f.openTo}
                shade={f.shade}
                dayInfo={f.dayInfo}
                onChange={f.onChange}
                legend={f.legend}
                invalid={Boolean(error)}
                describedBy={error ? `${id}-${f.name}-error` : undefined}
              />
              {error ? <p id={`${id}-${f.name}-error`} role="alert" className="mt-1.5 text-sm text-danger">{error}</p> : null}
            </div>
          );
        })}
      </div>
      <div className="mt-4 grid items-start gap-4 sm:grid-cols-3">
        <div>
          <label htmlFor={`${id}-payMonth`} className="mb-1.5 block text-sm font-medium text-ink">Month</label>
          <ChoiceSelect
            id={`${id}-payMonth`}
            label="Month"
            value={shownMonth}
            onChange={setMonth}
            choices={months.map((m) => ({ value: m, label: formatMonthYear(`${m}-01`), hint: m === suggested?.payMonth.slice(0, 7) ? "Follows the dates" : undefined }))}
            placeholder="Choose a month"
            flag={Boolean(props.errors?.payMonth)}
            describedBy={props.errors?.payMonth ? `${id}-payMonth-error` : undefined}
            className="h-12! text-sm!"
          />
          <input type="hidden" name="payMonth" value={shownMonth} />
          {props.errors?.payMonth ? <p id={`${id}-payMonth-error`} role="alert" className="mt-1.5 text-sm text-danger">{props.errors.payMonth}</p> : null}
        </div>
        <div className="sm:col-span-2">
          <label htmlFor={`${id}-half`} className="mb-1.5 block text-sm font-medium text-ink">Cutoff in the month</label>
          <ChoiceSelect
            id={`${id}-half`}
            label="Cutoff in the month"
            value={shownHalf}
            onChange={setHalf}
            choices={(["first", "month_end"] as const).map((h) => ({ value: h, label: HALF_LABEL[h], hint: h === suggested?.half ? "Follows the dates" : undefined }))}
            placeholder="Choose one"
            flag={Boolean(props.errors?.half)}
            describedBy={props.errors?.half ? `${id}-half-error` : `${id}-half-hint`}
            className="h-12! text-sm!"
          />
          <input type="hidden" name="half" value={shownHalf} />
          {props.errors?.half ? (
            <p id={`${id}-half-error`} role="alert" className="mt-1.5 text-sm text-danger">{props.errors.half}</p>
          ) : (
            <p id={`${id}-half-hint`} className="mt-1.5 text-xs text-slate">The first cutoff takes Pag-IBIG and half of SSS; the second cutoff takes PhilHealth and the rest.</p>
          )}
        </div>
      </div>
      {gap || noFirst ? (
        <p role="status" className="mt-5 rounded-md bg-mist px-3 py-2.5 text-sm text-ink">
          {[gap, noFirst].filter(Boolean).join(" ")}
        </p>
      ) : null}
    </>
  );
}

// Create new cutoff (PAY-3): a dialog with the three dates. Period start is
// filled in with the day after the latest cutoff.
export function CreateCutoffButton(props: {
  suggestedStart: string | null;
  others: OtherCutoff[];
  restDays: number[];
  holidays: Holiday[];
  today: string;
  /** A quiet button, where the page's primary action is something else. */
  quiet?: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [result, action, pending] = useActionState<FormResult, FormData>(createCutoff, {});
  const values = { periodStart: props.suggestedStart ?? "", periodEnd: "", payDay: "", ...(result.values ?? {}) };
  const id = useId();

  return (
    <>
      <button type="button" onClick={() => dialog.current?.showModal()} className={props.quiet ? btnOutline : btnPrimary}>
        <Add width={16} height={16} aria-hidden="true" />
        Create new cutoff
      </button>
      <Dialog ref={dialog} title="Create new cutoff" sub="Set the pay period and the pay day.">
        <form key={result.at ?? "initial"} action={action} className="mt-5">
          <CutoffDateFields
            id={id}
            values={values}
            errors={result.fields}
            others={props.others}
            restDays={props.restDays}
            holidays={props.holidays}
            today={props.today}
          />
          {result.error ? <p role="alert" className="mt-4 text-sm text-danger">{result.error}</p> : null}
          <div className="mt-6 flex justify-end gap-2">
            <button type="button" onClick={() => dialog.current?.close()} className={btnSecondary}>Cancel</button>
            <button type="submit" disabled={pending} className={btnPrimary}>{pending ? "Creating…" : "Create cutoff"}</button>
          </div>
        </form>
      </Dialog>
    </>
  );
}

// Payroll's Menu: Reports & Exports, then Holidays, Deductions and
// Settings, so the header holds only Export and Send for review. On a cutoff,
// Settings opens with that cutoff's own settings. The "⋯" icon keeps it apart
// from the sidebar's Menu button on phones.
export function PayrollMenu({ cutoffId }: { cutoffId?: string }) {
  return (
    <Menu label="Menu" icon={<MoreHoriz width={16} height={16} aria-hidden="true" />}>
      <Link href="/payroll/reports" className={menuItem}>
        <BarChart width={16} height={16} aria-hidden="true" className="text-slate" />
        Reports & Exports
      </Link>
      <hr className="my-1 border-rule" />
      <Link href="/payroll/holidays" className={menuItem}>
        <CalendarMonth width={16} height={16} aria-hidden="true" className="text-slate" />
        Holidays
      </Link>
      <Link href="/payroll/deductions" className={menuItem}>
        <Percent width={16} height={16} aria-hidden="true" className="text-slate" />
        Deductions
      </Link>
      <Link href={cutoffId ? `/payroll/settings?cutoff=${cutoffId}` : "/payroll/settings"} className={menuItem}>
        <Settings width={16} height={16} aria-hidden="true" className="text-slate" />
        Settings
      </Link>
    </Menu>
  );
}
