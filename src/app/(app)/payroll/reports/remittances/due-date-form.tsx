"use client";

import { useActionState, useEffect, useId, useRef, useState } from "react";
import { CalendarMonth } from "@material-symbols-svg/react/w300";
import { Dialog } from "@/components/dialog";
import { btnPrimary, btnSecondary } from "@/components/ui";
import { MONTHS, formatLongDate, formatMonthYear, pickMonth, shiftMonth } from "@/lib/dates";
import { REMITTANCE_AGENCIES, dueDate, type DueRule, type RemittanceAgency } from "@/lib/due-dates";
import type { FormResult } from "@/lib/forms";
import { saveDueDateRules } from "./actions";

const label = "mb-1.5 block text-sm font-medium text-ink";
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const monthName = (month: string) => MONTHS[Number(month.slice(5, 7)) - 1];

// Due dates (PAY-21, Super Admin): one rule per agency and BIR, for every month.
// A quiet button in the title row of Reports & Exports and Government remittances.
// `month` (YYYY-MM-01) is the month on screen; each field shows when its rule puts that month's due date.
export function DueDateRules({ rules, month }: { rules: Partial<Record<RemittanceAgency, DueRule>>; month: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [result, action, pending] = useActionState<FormResult, FormData>(saveDueDateRules, {});

  useEffect(() => {
    if (result.ok) dialog.current?.close();
  }, [result]);

  return (
    <>
      <button type="button" onClick={() => dialog.current?.showModal()} className={btnSecondary}>
        <CalendarMonth width={16} height={16} aria-hidden="true" />
        Set due dates
      </button>
      <Dialog ref={dialog} narrow title="Set due dates" sub="The day each month's remittance or filing is due.">
        <form key={result.at ?? "initial"} action={action} className="mt-5 flex flex-col gap-4">
          <RuleFields rules={rules} month={month} typed={result.values ?? {}} />
          {result.error ? <p role="alert" className="text-sm text-danger">{result.error}</p> : null}
          <div className="mt-2 flex justify-end gap-2">
            <button type="button" onClick={() => dialog.current?.close()} className={btnSecondary}>Cancel</button>
            <button type="submit" disabled={pending} className={btnPrimary}>{pending ? "Saving…" : "Save"}</button>
          </div>
        </form>
      </Dialog>
    </>
  );
}

// Inside the keyed form, so a failed save starts again from what was sent.
function RuleFields({ rules, month, typed }: { rules: Partial<Record<RemittanceAgency, DueRule>>; month: string; typed: Record<string, string> }) {
  const id = useId();
  const [days, setDays] = useState<Record<string, string>>(() => ({
    ...Object.fromEntries(REMITTANCE_AGENCIES.map(({ key }) => [key, typed[key] ?? String(rules[key]?.day ?? "")])),
    december: typed.december ?? String(rules.bir?.decemberDay ?? ""),
  }));
  const set = (key: string) => (day: string) => setDays((d) => ({ ...d, [key]: day }));
  const asRule = (day: string, december = ""): DueRule => ({ day: day ? Number(day) : null, decemberDay: december ? Number(december) : null });
  const december = `${month.slice(0, 4)}-12-01`;

  return (
    <>
      {REMITTANCE_AGENCIES.map(({ key, label: name }) => (
        <DueDayPicker
          key={key}
          id={`${id}-${key}`}
          name={key}
          label={name}
          value={days[key]!}
          onChange={set(key)}
          month={shiftMonth(month.slice(0, 7), 1)}
          blank="Last day of the next month"
          text={(d) => `Day ${d} of the next month`}
          hint={`${monthName(month)}'s is due ${formatLongDate(dueDate(month, asRule(days[key]!)))}.`}
        />
      ))}
      <DueDayPicker
        id={`${id}-december`}
        name="december"
        label="BIR for December"
        value={days.december!}
        onChange={set("december")}
        month={shiftMonth(december.slice(0, 7), 1)}
        blank="Same day as other months"
        text={(d) => `January ${d}`}
        hint={`December's is due ${formatLongDate(dueDate(december, asRule(days.bir!, days.december)))}.`}
      />
    </>
  );
}

// A rule's day (PAY-21) on a calendar of the month it next lands in, so the weekday shows.
// Days 1 to 28 can be picked; 29 to 31 are struck through, since not every month has them.
// `blank` is the choice saved as no day: the last day, or December following BIR's other months.
function DueDayPicker(props: {
  id: string;
  name: string;
  label: string;
  value: string;
  onChange: (day: string) => void;
  month: string;
  blank: string;
  text: (day: string) => string;
  hint: string;
}) {
  const [open, setOpen] = useState(false);
  const [focus, setFocus] = useState(1);
  const [above, setAbove] = useState(false);
  const wrapper = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  const panel = useId();

  useEffect(() => {
    if (open) grid.current?.querySelector<HTMLButtonElement>(`[data-day="${focus}"]`)?.focus();
  }, [open, focus]);

  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      if (!wrapper.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);

  function show() {
    setFocus(Number(props.value) || 28);
    // Opens upwards when the calendar (about 380px) wouldn't fit below the field.
    const box = trigger.current?.getBoundingClientRect();
    setAbove(Boolean(box && window.innerHeight - box.bottom < 380 && box.top > window.innerHeight - box.bottom));
    setOpen(true);
  }
  function close() {
    setOpen(false);
    trigger.current?.focus();
  }
  function pick(day: string) {
    props.onChange(day);
    close();
  }
  function onKey(e: React.KeyboardEvent) {
    const step = ({ ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 } as Record<string, number>)[e.key];
    if (step && (e.target as HTMLElement).dataset.day) {
      e.preventDefault();
      setFocus(Math.min(28, Math.max(1, focus + step)));
    } else if (e.key === "Escape") {
      // Closes the calendar, not the dialog it sits in.
      e.preventDefault();
      e.stopPropagation();
      close();
    }
  }

  const { from, to } = pickMonth(props.month, props.month);
  const lead = new Date(`${from}T00:00:00Z`).getUTCDay();
  const last = Number(to.slice(8));
  const cells = [...Array<null>(lead).fill(null), ...Array.from({ length: last }, (_, i) => i + 1)];
  const weeks = Array.from({ length: Math.ceil(cells.length / 7) }, (_, w) => cells.slice(w * 7, w * 7 + 7));
  const chosenText = props.value ? props.text(props.value) : props.blank;

  return (
    <div ref={wrapper} className="relative">
      <label htmlFor={props.id} className={label}>{props.label}</label>
      <button
        ref={trigger}
        id={props.id}
        type="button"
        onClick={() => (open ? close() : show())}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? panel : undefined}
        aria-describedby={`${props.id}-hint`}
        className={`flex h-12 w-full items-center justify-between gap-2 rounded-md border bg-surface px-3 text-left text-sm text-ink hover:border-line-strong focus-visible:border-link focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-link ${open ? "border-link" : "border-line"}`}
      >
        <span className="truncate">{chosenText}</span>
        <CalendarMonth width={18} height={18} aria-hidden="true" className="shrink-0 text-slate" />
      </button>
      <input type="hidden" name={props.name} value={props.value} />
      <p id={`${props.id}-hint`} className="mt-1 text-xs text-slate">{props.hint}</p>

      {open ? (
        <div id={panel} role="dialog" aria-label={`${props.label} due day`} onKeyDown={onKey}
          className={`absolute left-0 z-10 w-full rounded-lg border border-hairline bg-surface p-3 shadow-float ${above ? "bottom-full mb-1.5" : "top-full mt-1.5"}`}
        >
          <p className="mb-2 text-center text-sm font-medium text-ink">{formatMonthYear(from)}</p>
          <div ref={grid} role="grid" aria-label={formatMonthYear(from)}>
            <div role="row" className="grid grid-cols-7">
              {WEEKDAYS.map((w) => (
                <span key={w} role="columnheader" aria-label={w} className="pb-1 text-center text-xs text-slate">{w.slice(0, 1)}</span>
              ))}
            </div>
            {weeks.map((week, w) => (
              <div key={w} role="row" className="grid grid-cols-7 gap-0.5 pt-0.5">
                {week.map((day, i) => {
                  if (day === null) return <span key={`blank-${i}`} role="gridcell" />;
                  const off = day > 28;
                  const chosen = String(day) === props.value;
                  return (
                    <span key={day} role="gridcell" aria-selected={chosen}>
                      <button
                        type="button"
                        data-day={off ? undefined : day}
                        tabIndex={day === focus ? 0 : -1}
                        onClick={() => (off ? undefined : pick(String(day)))}
                        aria-disabled={off || undefined}
                        aria-label={off ? `${day}, not in every month` : props.text(String(day))}
                        title={off ? "Not every month has this day. Use the last day instead." : undefined}
                        className={`h-10 w-full rounded-md text-sm tabular-nums ${chosen ? "bg-navy-800 text-on-navy hover:bg-navy-600" : off ? "cursor-not-allowed text-placeholder line-through" : "text-ink hover:bg-copy-2"}`}
                      >
                        {day}
                      </button>
                    </span>
                  );
                })}
              </div>
            ))}
          </div>
          <button
            type="button"
            onClick={() => pick("")}
            aria-pressed={!props.value}
            className={`mt-2 h-10 w-full rounded-md border text-sm ${props.value ? "border-line text-ink hover:bg-copy-2" : "border-navy-800 bg-navy-800 text-on-navy hover:bg-navy-600"}`}
          >
            {props.blank}
          </button>
        </div>
      ) : null}
    </div>
  );
}
