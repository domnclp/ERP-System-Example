"use client";

import { Fragment, useActionState, useEffect, useId, useRef, useState, useTransition } from "react";
import { Add, CalendarMonth, Cancel, CheckCircle, Edit, Schedule, Undo } from "@material-symbols-svg/react/w300";
import { ChoiceSelect } from "@/components/choice-select";
import { useConfirm } from "@/components/confirm-dialog";
import { EmptyState } from "@/components/page-header";
import { Status } from "@/components/status";
import { useReview, type Review, type ReviewChoice } from "@/components/review-dialog";
import { SlidingHighlight } from "@/components/sliding-highlight";
import { TimeField } from "@/components/time-field";
import { btnOutline, btnPrimary, btnRow, btnSecondary, card, input, td, th } from "@/components/ui";
import { overtimeMinutes } from "@/lib/attendance-requests";
import { dayLook, dayResult, formatMinutes, isLeave, isPickedLeave, LEAVE_KINDS, LEAVE_STATUSES, minutesOf, paidMinutes, pickedTimes, STATUS_LABEL, type AttendanceStatus, type LeaveStatus, type SessionTimes, type WorkDay } from "@/lib/attendance";
import { formatClock, formatDayMonth, formatFullDayMonth, formatLongDate, formatWeekday } from "@/lib/dates";
import type { FormResult } from "@/lib/forms";
import {
  addCashAdvance,
  archiveCashAdvance,
  approveEmptyDay,
  decideDayRequest,
  decideCashAdvance,
  decideOvertimeRequest,
  decideTimeRequest,
  checkDay,
  saveDays,
  type DayChange,
} from "../../../../actions";
import { ConsentStatus, RowMenu, useSignedOn } from "../../../../../payroll/signed-on-form";

// The line under each choice in the attendance list (ATT-6); leave adds its days left.
const STATUS_HINT: Record<Exclude<AttendanceStatus, LeaveStatus>, string> = {
  present: "Whole day", half_day: "Morning or afternoon only", absent: "No work, no pay", holiday: "Paid without work", rest_day: "Not a working day",
};
const EMPTY_HINT: Record<string, string> = { "No entry yet": "Nothing saved", "Rest day": "Not a working day", "Not worked": "No work, no pay" };
const SOURCE_LABEL = { manual: "Manual entry", import: "Imported", terminal: "Attendance terminal" } as const;
// The attendance in a muted text colour on the sheet: worked in green, partial in amber, missed in red.
const STATUS_TONE: Partial<Record<AttendanceStatus, string>> = { present: "text-att-present", half_day: "text-att-late", absent: "text-att-absent", holiday: "text-holiday-ink", rest_day: "text-slate" };
// Date, Attendance, Morning, Afternoon, Input, Notes, Edit. The table stays auto, so a long cell can still widen its column.
const COLUMNS = ["10%", "15%", "15%", "15%", "15%", "23%", "7%"];

type Entry = {
  status: AttendanceStatus;
  morningIn: string;
  morningOut: string;
  afternoonIn: string;
  afternoonOut: string;
  /** The afternoon time out is after midnight (ATT-6). */
  nextDay?: boolean;
  note: string;
  source: keyof typeof SOURCE_LABEL;
  /** Who last entered it by hand (ATT-6); null for rows saved before the trail. */
  enteredBy: string | null;
  /** Marked checked (ATT-8): who, and when, already formatted. */
  checked: { by: string; at: string } | null;
  /** Its rest day or holiday work has been approved or rejected (ATT-9). */
  dayOffDecided: boolean;
  /** Its half day, absence or leave has been decided (ATT-9). */
  dayDecided: boolean;
};

export type SheetDay = {
  date: string;
  label: string;
  /** "Rest day" or the holiday's kind; null on a working day. */
  dayKind: string | null;
  /** A working day, as payroll counts it (a special working day is one). */
  workDay: boolean;
  /** Before today, so an empty working day is flagged (not today or later). */
  past: boolean;
  /** An empty day (ATT-6): passed, nothing entered, active and hired by then; an absence waiting for a decision. */
  emptyDay: boolean;
  /** The holiday's name, or "Rest day · <name> (<kind>)" (dayChoices). */
  dayLabel: string | null;
  /** The statuses this day offers, and the empty choice's label (dayChoices). */
  choices: AttendanceStatus[];
  empty: string | null;
  /** A passed regular holiday with nothing entered: it counts as Holiday by itself (PAY-17). */
  auto: boolean;
  /** A passed regular holiday that isn't paid: absent on the working day before it (PAY-17). */
  unpaid: boolean;
  entry: Entry | null;
  editable: boolean;
  /** A field day (ATT-6): one time in and one time out. A saved day keeps its own; a new one follows the designation. */
  fieldDay: boolean;
};

type Values = Omit<DayChange, "date">;
type TimeKey = Exclude<keyof SessionTimes, "nextDay" | "fieldDay">;
const timed = (status: string): status is "present" | "half_day" => status === "present" || status === "half_day";
const SESSIONS = ["morning", "afternoon"] as const;

// What a day shows before any edit: its entry, or the empty choice.
function startValues(d: SheetDay): Values {
  const e = d.entry;
  if (!e) return { status: d.auto ? "holiday" : "", morningIn: "", morningOut: "", afternoonIn: "", afternoonOut: "", nextDay: false, note: "" };
  return {
    status: e.status,
    morningIn: e.morningIn,
    morningOut: e.morningOut,
    afternoonIn: e.afternoonIn,
    afternoonOut: e.afternoonOut,
    nextDay: e.nextDay ?? false,
    note: e.note,
  };
}

// A day counts as changed once it differs from what it showed before any edit;
// an entry set back to the empty choice is cleared on Save.
function changed(d: SheetDay, v: Values) {
  if (!d.editable || (!d.entry && !v.status)) return false;
  const start = startValues(d);
  return (Object.keys(start) as (keyof Values)[]).some((k) => (k === "note" ? v.note.trim() !== start.note : v[k] !== start[k]));
}

// The days of the cutoff for one employee, edited together: every change
// waits until Save, which writes them all at once; Cancel puts them back.
// The day is picked by hand (ATT-6); its late or undertime is worked out as you type.
export function DaySheet({ ctx, work, days, active, leaveLeft, statutory }: {
  ctx: { cutoffId: string; employeeId: string };
  work: WorkDay;
  days: SheetDay[];
  active: boolean;
  /** Leave days left in the year as saved (PAY-9). */
  leaveLeft: Partial<Record<LeaveStatus, number>>;
  /** Each statutory kind's days left on a day as saved, and why it's closed (PAY-27). */
  statutory: { date: string; status: LeaveStatus; left: number; reason: string | null }[];
}) {
  const [drafts, setDrafts] = useState<Record<string, { saved: string; values: Values }>>({});
  const saved = Object.fromEntries(days.map((d) => [d.date, startValues(d)]));
  const values = Object.fromEntries(days.map((d) => {
    const draft = drafts[d.date];
    const start = saved[d.date];
    return [d.date, draft?.saved === JSON.stringify(start) ? draft.values : start];
  }));
  const [result, setResult] = useState<FormResult | null>(null);
  const [pending, startTransition] = useTransition();
  const id = useId();
  const edits = days.filter((d) => changed(d, values[d.date]!));
  // Days left less the leave picked on the sheet but not saved yet. Special
  // leave for women's days left are the working days to its last day, which
  // other picks don't use up (PAY-27).
  const left = (k: LeaveStatus, date: string) =>
    (statutory.find((s) => s.date === date && s.status === k)?.left ?? leaveLeft[k] ?? 0) -
    (k === "special_leave_women" ? 0 : days.reduce((n, d) => n + Number(values[d.date]!.status === k) - Number(d.entry?.status === k), 0));
  const set = (date: string, patch: Partial<Values>) => {
    setResult(null);
    setDrafts((all) => ({ ...all, [date]: { saved: JSON.stringify(saved[date]), values: { ...values[date]!, ...patch } } }));
  };
  const [checking, startChecking] = useTransition();
  const mark = (date: string, checked: boolean) =>
    startChecking(async () => {
      const r = await checkDay(ctx, date, checked);
      setResult(r.error ? r : null);
    });
  const [dialog, confirm] = useConfirm();
  const write = async () => {
    const r = await saveDays(ctx, edits.map((d) => ({ date: d.date, ...values[d.date]!, fieldDay: d.fieldDay })));
    setResult(r);
    if (!r.error) setEditing(null);
  };
  // One day's edit panel at a time. Edits land in the drafts as they're typed;
  // Cancel puts the day back as it was when the panel opened.
  const [editing, setEditing] = useState<{ date: string; draft?: { saved: string; values: Values } } | null>(null);
  // Focus moves after the render that adds or removes the panel.
  const focusTo = useRef<string | null>(null);
  useEffect(() => {
    if (focusTo.current) document.getElementById(focusTo.current)?.focus();
    focusTo.current = null;
  });
  const focus = (elementId: string) => (focusTo.current = elementId);
  const openDay = (date: string, field = "status-edit") => {
    setEditing({ date, draft: drafts[date] });
    focus(`${id}-${date}-${field}`);
  };
  const closeDay = (date: string, undo: boolean) => {
    if (undo) {
      setDrafts((all) => {
        const next = { ...all };
        if (editing?.draft) next[date] = editing.draft;
        else delete next[date];
        return next;
      });
    }
    setEditing(null);
    focus(`${id}-${date}-edit`);
  };
  // Confirm leave before saving (ATT-6).
  const toConfirm = edits.flatMap((d) => {
    const v = values[d.date]!;
    const lines = [];
    if (isLeave(v.status) && d.entry?.status !== v.status) lines.push(`${d.label}: ${STATUS_LABEL[v.status]}`);
    return lines;
  });
  const save = () =>
    toConfirm.length
      ? confirm({
          title: `Save ${toConfirm.length === 1 ? "this" : "these"} with your name?`,
          body: (
            <>
              <ul className="list-disc pl-5">{toConfirm.map((l) => <li key={l}>{l}</li>)}</ul>
              <p className="mt-2 text-slate">Each is saved under your name, with the time.</p>
            </>
          ),
          confirmLabel: `Save ${edits.length} ${edits.length === 1 ? "day" : "days"}`,
          pendingLabel: "Saving…",
          run: write,
        })
      : startTransition(write);
  const cancel = () => {
    setResult(null);
    setDrafts({});
    setEditing(null);
  };
  const openTo = { morningIn: work.start, morningOut: work.morningEnd, afternoonIn: work.afternoonStart, afternoonOut: work.end };
  // Picking Present on a day with no times fills in the work schedule (ATT-6); a field day gets the start and
  // start + 8 hours, like Fill present, so no overtime waits (PAY-11). A start of 16:00 or later ends the next day.
  const fieldOut = minutesOf(work.start) + 8 * 60;
  const fieldTimes = { morningIn: work.start, afternoonOut: `${String(Math.floor(fieldOut / 60) % 24).padStart(2, "0")}:${String(fieldOut % 60).padStart(2, "0")}`, nextDay: fieldOut >= 24 * 60 };
  const pickStatus = (d: SheetDay, status: string) => {
    const v = values[d.date]!;
    const empty = !v.morningIn && !v.morningOut && !v.afternoonIn && !v.afternoonOut;
    if (status !== "present" || !empty) return set(d.date, { status });
    set(d.date, { status, ...(d.fieldDay ? fieldTimes : openTo) });
  };
  const head = "h-8 px-3 text-xs font-medium whitespace-nowrap text-slate";
  const cell = "border-y border-hairline px-3 py-3 align-middle first:rounded-l-lg first:border-l last:rounded-r-lg last:border-r";
  const label = "mb-1.5 block text-xs font-medium text-slate";
  const range = (a: string, b: string, nextDay?: boolean) =>
    a || b ? <>{a ? formatClock(a) : "—"} – {b ? formatClock(b) : "—"}{nextDay ? <span className="text-slate"> +1 day</span> : null}</> : <span className="text-slate">—</span>;

  return (
    <>
      {dialog}
      <div className="overflow-x-auto pb-2">
        {/* Separate borders so each row is its own soft card; spacer rows space them, so an open editor can join its row. */}
        <table className="w-full min-w-[56rem] border-separate border-spacing-0 text-sm">
          <colgroup>{COLUMNS.map((w, i) => <col key={i} style={{ width: w }} />)}</colgroup>
          <thead>
            <tr>
              <th scope="col" className={`${head} text-left`}>Date</th>
              <th scope="col" className={`${head} text-left`}>Attendance</th>
              {SESSIONS.map((s) => (
                <th key={s} scope="col" className={`${head} text-left`}>
                  {s === "morning" ? "Morning" : "Afternoon"}
                </th>
              ))}
              <th scope="col" className={`${head} text-left`}>Input</th>
              <th scope="col" className={`${head} text-left`}>Notes / remarks</th>
              <th scope="col" className={`${head} text-right`}><span className="sr-only">Edit</span></th>
            </tr>
          </thead>
          <tbody>
            {days.map((d) => {
              const v = values[d.date]!;
              const status = v.status;
              // The times are open only for a day worked, and only measure it.
              const on = timed(status);
              const sessions = { ...v, fieldDay: d.fieldDay };
              const { timeIn, timeOut } = pickedTimes(status, sessions);
              const preview = timed(status) ? dayResult({ date: d.date, status, timeIn: timeIn || null, timeOut: timeOut || null, excused: false, sessions }, work) : null;
              // As savedDay: overtime counts only when every session time is in (a field day: its time in and time out).
              const whole = (d.fieldDay ? [v.morningIn, v.afternoonOut] : [v.morningIn, v.morningOut, v.afternoonIn, v.afternoonOut]).every(Boolean);
              const overtime = whole ? overtimeMinutes(status as AttendanceStatus, timeIn, timeOut, work, v.nextDay, d.fieldDay) : 0;
              const f = `${id}-${d.date}`;
              // What the Attendance page's "Needs a look" is about on this day, in amber.
              // A mark counts only while the day shows what was checked.
              const start = saved[d.date]!;
              const asSaved = Boolean(d.entry) && (["status", "morningIn", "morningOut", "afternoonIn", "afternoonOut", "nextDay"] as const).every((k) => v[k] === start[k]);
              const mayCheck = status === "present" && (!timeIn || !timeOut);
              const checked = asSaved && mayCheck ? d.entry!.checked : null;
              const look = dayLook({ work: d.workDay, active, past: d.past, autoHoliday: d.auto && !d.entry, checked: Boolean(checked), dayOffDecided: asSaved && d.entry!.dayOffDecided }, { status, timeIn, timeOut });
              // Present needs both sessions, so it flags each empty time.
              const flag = (k: TimeKey) => Boolean(look?.timeIn || look?.timeOut) && status === "present" && !v[k];
              const morning = Boolean(v.morningIn || v.morningOut);
              const afternoon = Boolean(v.afternoonIn || v.afternoonOut);
              // A half day is one session; Save refuses both (ATT-6). A field day has no sessions.
              const twoSessions = !d.fieldDay && status === "half_day" && morning && afternoon;
              const half = !d.fieldDay && status === "half_day" && !twoSessions && (morning || afternoon) ? (morning ? "morning" : "afternoon") : null;
              // An empty working day before today is an absence waiting for a decision (ATT-6).
              const emptyDay = !status && d.emptyDay && !d.auto;
              const waits = emptyDay || ((status === "half_day" || status === "absent" || isPickedLeave(status)) && !(asSaved && d.entry!.dayDecided));
              const counts = emptyDay ? "Absent" : status === "present" ? "Present" : half ? `Half day · ${half}` : status === "half_day" ? "Half day" : status && !d.dayKind ? STATUS_LABEL[status as AttendanceStatus] : null;
              const shown = status ? STATUS_LABEL[status as AttendanceStatus] : d.empty;
              const statusTone = status ? STATUS_TONE[status as AttendanceStatus] ?? (isLeave(status) ? "text-tag-ink" : "text-ink") : "text-slate";
              const options = [
                  ...(d.empty ? [{ value: "", label: d.empty, hint: EMPTY_HINT[d.empty], tone: "text-slate" }] : []),
                  ...d.choices.flatMap((value) => {
                    if (!isLeave(value)) return { value, label: STATUS_LABEL[value], hint: d.fieldDay && value === "half_day" ? `${formatMinutes(Math.floor(paidMinutes(work) / 2))} expected` : STATUS_HINT[value], tone: STATUS_TONE[value] };
                    if (!isPickedLeave(value)) return { value, label: STATUS_LABEL[value], hint: "₱0 · set by the maternity leave period", tone: "text-tag-ink" };
                    const allowed = statutory.find((s) => s.date === d.date && s.status === value);
                    // A statutory kind they can't have isn't offered (PAY-27); a saved one stays.
                    if ("statutory" in LEAVE_KINDS[value] && !allowed && d.entry?.status !== value) return [];
                    const n = Math.max(left(value, d.date), 0);
                    const closed = allowed?.reason;
                    return {
                      value,
                      label: STATUS_LABEL[value],
                      tone: "text-tag-ink",
                      hint: `${LEAVE_KINDS[value].pay === "day" ? "Paid" : "₱0"} · ${n} ${n === 1 ? "day" : "days"} left`,
                      off: v.status === value ? undefined : (closed ?? (n <= 0 ? "No days left" : undefined)),
                    };
                  }),
              ];
              const extra = counts && counts !== shown ? counts : null;
              const open = editing?.date === d.date;
              const source = d.entry ? SOURCE_LABEL[d.entry.source] : d.auto ? "Automatic" : null;
              const tone = look ? "bg-notice-bg" : changed(d, v) ? "bg-active" : d.dayKind ? "bg-mist" : "bg-surface";
              // The open day shares the editor's white surface; square lower corners join them.
              const timeNotes = ([
                preview?.lateMinutes && [`${formatMinutes(preview.lateMinutes)} late`, "text-att-late"],
                preview?.undertimeMinutes && [`${formatMinutes(preview.undertimeMinutes)} undertime`, "text-att-late"],
                overtime && [`${formatMinutes(overtime)} overtime`, "text-att-overtime"],
              ].filter(Boolean) as [string, string][]);
              const c = `${cell} ${open ? "bg-surface first:rounded-bl-none last:rounded-br-none" : tone}`;
              const time = (k: TimeKey, name: string) => (
                <div>
                  <label htmlFor={`${f}-${k}`} className={label}>{name}</label>
                  <TimeField id={`${f}-${k}`} label={`${name} on ${d.label}`} value={on ? v[k] : ""} openTo={openTo[k]} disabled={!on || pending} onChange={(t) => set(d.date, { [k]: t })} flag={flag(k)} className="w-full [&>input.border-line:not(:focus-visible)]:border-hairline [&>input:disabled]:bg-surface" />
                  {/* Only the afternoon can end after midnight, up to 07:00 (ATT-6). */}
                  {k === "afternoonOut" && on ? (
                    <label className="mt-2 flex items-center gap-1.5 text-xs text-slate">
                      <input type="checkbox" checked={v.nextDay} disabled={pending} onChange={(e) => set(d.date, { nextDay: e.target.checked })} className="size-4 accent-navy-800" />
                      Next day: time out after midnight
                    </label>
                  ) : null}
                </div>
              );
              return (
                <Fragment key={d.date}>
                  <tr aria-hidden="true"><td colSpan={7} className="h-2 p-0" /></tr>
                  <tr>
                    <td className={c}>
                      <span className="block font-semibold whitespace-nowrap text-ink">{formatDayMonth(d.date)}</span>
                      <span className="block text-xs text-slate">{formatWeekday(d.date)}</span>
                      {d.dayLabel ? <span className="block text-xs leading-[22px] text-ink">{d.dayLabel}</span> : null}
                      {look ? <span className="block text-xs leading-[22px] font-medium text-notice-ink">{look.reasons.join(" · ")}</span> : null}
                      {mayCheck && !checked && asSaved && d.editable ? (
                        <button type="button" disabled={checking || pending} onClick={() => mark(d.date, true)} className="block text-xs leading-[22px] font-medium text-link hover:underline disabled:text-slate">
                          Mark as checked
                        </button>
                      ) : null}
                      {checked ? (
                        <span className="block text-xs leading-[22px] text-slate">
                          Checked by {checked.by}, {checked.at}
                          {d.editable ? (
                            <>
                              {" · "}
                              <button type="button" disabled={checking || pending} onClick={() => mark(d.date, false)} className="font-medium text-link hover:underline disabled:text-slate">
                                Undo
                              </button>
                            </>
                          ) : null}
                        </span>
                      ) : null}
                      {!d.entry && d.unpaid ? <span className="block text-xs leading-[22px] text-danger">Not paid: absent the working day before</span> : null}
                    </td>
                    <td className={`${c} whitespace-nowrap`}>
                      {d.editable ? (
                        <ChoiceSelect
                          id={`${f}-status`}
                          label={`Attendance on ${d.label}`}
                          value={v.status}
                          disabled={pending}
                          onChange={(status) => pickStatus(d, status)}
                          flag={Boolean(look?.status) || twoSessions}
                          compact
                          tone={`font-medium ${statusTone}`}
                          className="w-full max-w-40"
                          choices={options}
                        />
                      ) : <span className={`block font-medium ${status ? statusTone : "text-slate"}`}>{shown ?? "—"}</span>}
                      {twoSessions ? <span className="mt-1 block text-xs font-medium text-notice-ink">A half day has one session.</span> : null}
                      {extra || waits ? (
                        <span className="mt-1 block text-xs text-ink">
                          {extra}
                          {waits ? <span className="text-notice-ink">{extra ? " · waits" : "Waits"} for approval</span> : null}
                        </span>
                      ) : null}
                    </td>
                    {d.fieldDay ? (
                      // A field day's one time in and time out span both sessions (ATT-6).
                      <td colSpan={2} className={`${c} whitespace-nowrap text-ink tabular-nums`}>
                        {on ? range(v.morningIn, v.afternoonOut, v.nextDay) : <span className="text-slate">—</span>}
                        <span className="block text-xs text-slate">Flexible schedule</span>
                      </td>
                    ) : (
                      <>
                        <td className={`${c} whitespace-nowrap text-ink tabular-nums`}>{on ? range(v.morningIn, v.morningOut) : <span className="text-slate">—</span>}</td>
                        <td className={`${c} whitespace-nowrap text-ink tabular-nums`}>{on ? range(v.afternoonIn, v.afternoonOut, v.nextDay) : <span className="text-slate">—</span>}</td>
                      </>
                    )}
                    {/* How the day got here: a hand save always makes it "Manual entry". */}
                    <td className={`${c} whitespace-nowrap text-slate`}>
                      {source ?? <><span aria-hidden="true">—</span><span className="sr-only">Nothing saved</span></>}
                      {d.entry?.source === "manual" && d.entry.enteredBy ? <span className="block text-xs">by {d.entry.enteredBy}</span> : null}
                    </td>
                    {/* The day's late, undertime and overtime lead its remarks: "1h overtime | Rush delivery". */}
                    <td className={c}>
                      <span className="line-clamp-2">
                        {timeNotes.map(([text, tone]) => <Fragment key={text}><span className={tone}>{text}</span><span aria-hidden="true" className="text-hairline"> | </span></Fragment>)}
                        {v.note.trim() ? <span className="text-ink">{v.note}</span>
                          : d.editable && !open ? <button type="button" disabled={pending} onClick={() => openDay(d.date, "note")} aria-label={`Add a note for ${d.label}`} className="text-slate hover:text-ink hover:underline">Add note</button>
                            : <span className="text-slate">—</span>}
                      </span>
                    </td>
                    <td className={`${c} text-right`}>
                      {d.editable ? (
                        <button
                          id={`${f}-edit`}
                          type="button"
                          disabled={pending}
                          onClick={() => (open ? closeDay(d.date, false) : openDay(d.date))}
                          aria-expanded={open}
                          aria-controls={open ? `${f}-panel` : undefined}
                          aria-label={`${open ? "Close" : "Edit"} ${d.label}`}
                          className={open ? `${btnOutline} border-hairline!` : `${btnRow} text-link! hover:bg-tag-bg/50!`}
                        >
                          {open ? null : <Edit width={14} height={14} aria-hidden="true" />}
                          {open ? "Close" : "Edit"}
                        </button>
                      ) : null}
                    </td>
                  </tr>
                  {open ? (
                    <tr>
                      <td colSpan={7} className="rounded-b-lg border-x border-b border-hairline bg-surface px-4 pt-1 pb-4">
                        <div
                          id={`${f}-panel`}
                          role="group"
                          aria-labelledby={`${f}-title`}
                          onKeyDown={(e) => {
                            // The attendance list and the time picker close themselves first.
                            if (e.key === "Escape" && !e.defaultPrevented) closeDay(d.date, true);
                          }}
                        >
                          <h3 id={`${f}-title`} className="border-t border-transparent pt-3 text-sm font-semibold text-ink">Edit attendance · {formatFullDayMonth(d.date)}</h3>
                          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-[1.3fr_repeat(4,1fr)]">
                            <div>
                              <p aria-hidden="true" className={label}>Attendance</p>
                              <ChoiceSelect
                                id={`${f}-status-edit`}
                                label={`Attendance on ${d.label}`}
                                value={v.status}
                                disabled={pending}
                                onChange={(status) => pickStatus(d, status)}
                                flag={Boolean(look?.status) || twoSessions}
                                choices={options}
                                className="[&.border-line:not(:focus-visible)]:border-hairline disabled:bg-surface!"
                              />
                            </div>
                            {d.fieldDay ? (
                              <>
                                {time("morningIn", "Time in")}
                                {time("afternoonOut", "Time out")}
                              </>
                            ) : (
                              <>
                                {time("morningIn", "Morning in")}
                                {time("morningOut", "Morning out")}
                                {time("afternoonIn", "Afternoon in")}
                                {time("afternoonOut", "Afternoon out")}
                              </>
                            )}
                          </div>
                          <label htmlFor={`${f}-note`} className={`${label} mt-3`}>Notes / remarks</label>
                          <textarea
                            id={`${f}-note`}
                            value={v.note}
                            disabled={pending}
                            onChange={(e) => set(d.date, { note: e.target.value })}
                            rows={2}
                            placeholder="Add a reason or attendance remark"
                            className={`${input} h-auto w-full border-hairline! py-2 hover:border-line-strong! focus-visible:border-link!`}
                          />
                          <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
                            <p className="mr-auto text-xs text-slate">Changes are pending until saved.</p>
                            <button type="button" onClick={() => closeDay(d.date, true)} disabled={pending} className={`${btnOutline} border-hairline!`}>Cancel</button>
                            <button type="button" onClick={() => closeDay(d.date, false)} disabled={pending} className={btnPrimary}>Apply changes</button>
                          </div>
                        </div>
                      </td>
                    </tr>
                  ) : null}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>

      {days.some((d) => d.editable) ? (
        // Stays at the bottom of the window while the sheet scrolls under it.
        // Solid surface: the card colour is see-through, and the sheet scrolls under this bar.
        <div className="sticky bottom-3 flex flex-wrap items-center justify-end gap-2 rounded-lg border border-hairline bg-surface px-4 py-3">
          <p className="mr-auto text-sm">
            {result?.error ? (
              <span role="alert" className="text-danger">{result.error}</span>
            ) : result?.ok && !edits.length ? (
              <span role="status" className="text-ink">{result.ok}</span>
            ) : (
              <span className="text-slate">{edits.length ? `${edits.length} ${edits.length === 1 ? "day" : "days"} changed` : "No changes"}</span>
            )}
          </p>
          <button type="button" onClick={cancel} disabled={pending || !edits.length} className={btnSecondary}>Cancel</button>
          <button type="button" onClick={save} disabled={pending || !edits.length} aria-busy={pending} className={`${btnPrimary} disabled:aria-[busy=false]:cursor-default`}>
            {pending ? "Saving…" : "Save"}
          </button>
        </div>
      ) : null}
    </>
  );
}

// ---------------------------------------------------------------------------
// Requests: two cards (Attendance requests, Leave requests), a tab per kind, each
// request a row of date, duration, reason, decision and actions. A waiting row has one
// Review request button; a decided row has Undo. Every decision asks first, and the
// Decision column shows who decided and when (ATT-5, PAY-13, Super Admin 2026-11-12).
// ---------------------------------------------------------------------------

/** Who did it and when, already formatted. `who` is null for rows saved before the trail. */
export type Trail = { who: string | null; at: string } | null;
export type RequestKind = "overtime" | "undertime" | "late" | "half_day" | "absent" | LeaveStatus | "day_off_work";
export type RequestRow = {
  kind: RequestKind;
  /** The overtime's id, or the day's for the rest. */
  id: string;
  date: string;
  label: string;
  minutes: number | null;
  note: string | null;
  /** Overtime: pending, approved, rejected. Undertime: approved, not_approved, or null while waiting. */
  status: string | null;
  entered: Trail;
  decided: Trail;
  /** A half day worked out from one session's times. */
  session?: "Morning" | "Afternoon";
  timeRequest?: { updatedAt: string; reason: string | null; waiting: boolean };
  overtimeRequest?: { updatedAt: string; approvedMinutes: number | null; reason: string | null };
  /** fromTimes: a half day worked out from the session times, which can only be turned down as Absent. */
  dayRequest?: { updatedAt: string; replacement: AttendanceStatus | null; waiting: boolean; allowAbsent: boolean; fromTimes?: boolean };
  /** An empty working day before today: an absence nobody has saved yet (ATT-6). */
  emptyDay?: true;
};
export type BaleRow = {
  id: string;
  days: number;
  note: string | null;
  entered: Trail;
  decided: Trail;
  updatedAt: string;
  badge: "waiting" | "approved" | "rejected" | null;
  signedOn: string | null;
};

const LEAVE_ABOUT = (key: LeaveStatus) => `Entered on the attendance sheet above. ${LEAVE_KINDS[key].pay === "none" ? "₱0, not an absence." : "statutory" in LEAVE_KINDS[key] ? "Paid like a day worked, for those who qualify." : "Paid from the leave balance."}`;
const ATTENDANCE_TABS: { key: RequestKind | "bale"; label: string; about: string }[] = [
  { key: "overtime", label: "Overtime", about: "Overtime counts only once approved." },
  { key: "undertime", label: "Undertime", about: "Undertime is deducted unless allowed without deduction." },
  { key: "late", label: "Late", about: "Late past the grace period is deducted unless excused." },
  { key: "half_day", label: "Half days", about: "Entered on the attendance sheet above." },
  { key: "absent", label: "Absent", about: "Entered on the attendance sheet above." },
  { key: "day_off_work", label: "Rest day or holiday work", about: "Present and Half day entries on rest days and holidays need a decision." },
  { key: "bale", label: "Cash advance", about: "An advance is deducted this cutoff at the daily rate unless rejected." },
];
const LEAVE_TABS = LEAVE_STATUSES.filter(isPickedLeave).map((key) => ({ key, label: LEAVE_KINDS[key].label, about: LEAVE_ABOUT(key) }));
// Decisions read as an outline icon and a label (design/components.md › Status).
const BADGE = {
  waiting: { label: "Waiting", tone: "amber", icon: Schedule },
  approved: { label: "Approved", tone: "navy", icon: CheckCircle },
  rejected: { label: "Rejected", tone: "grey", icon: Cancel },
  not_approved: { label: "Not approved", tone: "grey", icon: Cancel },
  waived: { label: "Allowed without deduction", tone: "navy", icon: CheckCircle },
  with_deduction: { label: "Allowed with deduction", tone: "navy", icon: CheckCircle },
  excused: { label: "Excused", tone: "navy", icon: CheckCircle },
} as const;
const badgeOf = (r: RequestRow): keyof typeof BADGE | null =>
  r.kind === "overtime"
    ? r.status === "pending" || r.status === null ? "waiting" : (r.status as "approved" | "rejected")
    : r.timeRequest
      ? r.status === "waived" ? (r.kind === "late" ? "excused" : "waived")
        : r.status === "approved" ? "with_deduction"
          : (r.status as "with_deduction" | "not_approved" | null) ?? (r.timeRequest.waiting ? "waiting" : null)
      : r.dayRequest ? (r.status as "approved" | "rejected" | null) ?? (r.dayRequest.waiting ? "waiting" : null)
        : null;
const noun = (kind: RequestKind) => (kind === "half_day" ? "half day" : kind === "day_off_work" ? "rest day or holiday work" : isLeave(kind) ? LEAVE_KINDS[kind].label.toLowerCase() : kind);
// "1 hour 30 minutes", for the review dialog.
const inWords = (total: number) => {
  const h = Math.floor(total / 60);
  const m = total % 60;
  return [h && `${h} ${h === 1 ? "hour" : "hours"}`, m && `${m} ${m === 1 ? "minute" : "minutes"}`].filter(Boolean).join(" ") || "0 minutes";
};
const isTimed = (r: RequestRow) => r.kind === "overtime" || r.kind === "undertime" || r.kind === "late";
// The Duration column's heading and the row's value.
const heading = (kind: RequestKind | "bale") => (kind === "half_day" ? "Session" : kind === "absent" || kind === "day_off_work" ? "Day" : kind === "bale" ? "Amount" : "Duration");
const durationOf = (r: RequestRow) => (isTimed(r) ? formatMinutes(r.minutes ?? 0) : r.kind === "half_day" ? r.session ?? "Half day" : isLeave(r.kind) ? "1 day" : "Whole day");

const logLine = (verb: string, t: NonNullable<Trail>) => (
  <p className="mt-0.5 text-xs text-slate">
    {verb}
    {t.who ? <> by <span className="font-medium text-ink">{t.who}</span>,</> : null} {t.at}
  </p>
);
// The day's note, then the approver's reason when it says something else (it starts as the note).
function Reason({ note, decision }: { note: string | null; decision?: string | null }) {
  if (!note && !decision) return <span className="text-slate">No reason given</span>;
  return (
    <>
      {note ? <p>{note}</p> : null}
      {decision && decision !== note ? <p className={note ? "mt-1 text-xs text-slate" : undefined}>{note ? "Approver: " : ""}{decision}</p> : null}
    </>
  );
}

/** One row of a request table, whatever it came from. */
type Line = {
  key: string;
  date: string;
  trail: React.ReactNode;
  duration: string;
  reason: React.ReactNode;
  badge: keyof typeof BADGE | null;
  decided: Trail;
  replacement?: AttendanceStatus | null;
  approved?: string | null;
  review?: () => void;
  undo?: () => void;
  remove?: () => void;
  /** The consent form PDF, when it was signed, and entering that date (PAY-6). */
  consent?: { href: string; signedOn: string | null; sign?: (back: HTMLElement | null) => void };
};
type Tab = { key: string; label: string; about: string; heading: string; lines: Line[] };

export function RequestsPanel({
  ctx,
  rows,
  bale,
  baleOnly,
  can,
  statutory,
}: {
  ctx: { cutoffId: string; employeeId: string };
  rows: RequestRow[];
  /** Null without Payroll View: bale stays Payroll (S5). */
  bale: BaleRow[] | null;
  /** On fixed pay no attendance is kept, so only the bale shows (PAY-28). */
  baleOnly?: boolean;
  can: { approve: boolean; addBale: boolean; approveBale: boolean; removeBale: boolean; signBale: boolean };
  /** The statutory kinds they can have (statutory_leave_open, PAY-27). */
  statutory: string[];
}) {
  const [dialog, confirm] = useConfirm();
  const [reviewDialog, openReview] = useReview();
  const [signDialog, openSign] = useSignedOn();
  const [message, setMessage] = useState<{ card: string; result: FormResult } | null>(null);
  const reason = useRef<HTMLTextAreaElement>(null);
  const approvedMinutes = useRef<HTMLInputElement>(null);
  const replacement = useRef<HTMLSelectElement>(null);
  const validateReason = () => {
    const field = reason.current;
    if (!field) return false;
    field.setCustomValidity(field.value.trim() ? "" : "Enter a reason.");
    return field.reportValidity();
  };
  const field = "mt-1 w-full";

  // Each decision, as the action it already was; `card` says where its result shows.
  const decide = (r: RequestRow, decision: string): Promise<FormResult> => {
    if (r.dayRequest) {
      return decideDayRequest({
        cutoffId: ctx.cutoffId, dayId: r.id, updatedAt: r.dayRequest.updatedAt, decision: decision as "approved" | "rejected" | "undo",
        replacement: decision === "rejected" ? replacement.current?.value as "present" | "half_day" | "absent" : undefined,
        dayOff: decision === "undo" ? undefined : r.kind === "day_off_work",
      });
    }
    if (r.overtimeRequest) {
      return decideOvertimeRequest({
        cutoffId: ctx.cutoffId, dayId: r.id, updatedAt: r.overtimeRequest.updatedAt, decision: decision as "approved" | "rejected" | "undo",
        minutes: decision === "approved" && approvedMinutes.current ? approvedMinutes.current.valueAsNumber : undefined,
        reason: decision === "approved" ? reason.current?.value : undefined,
      });
    }
    return decideTimeRequest({
      cutoffId: ctx.cutoffId, dayId: r.id, updatedAt: r.timeRequest!.updatedAt, kind: r.kind as "late" | "undertime",
      decision: decision as "waived" | "with_deduction" | "not_approved" | "undo",
      reason: decision === "waived" ? reason.current?.value : undefined,
    });
  };

  const reviewOf = (r: RequestRow, card: string): Review => {
    const done = async (run: () => Promise<FormResult>) => setMessage({ card, result: await run() });
    const choice = (title: string, hint: string, tone: ReviewChoice["tone"], run: () => Promise<FormResult>, more?: Pick<ReviewChoice, "extra" | "validate">): ReviewChoice => ({ title, hint, tone, run: () => done(run), ...more });
    const amount = isTimed(r)
      ? { label: r.kind === "overtime" ? "Overtime from the times" : `${r.kind === "late" ? "Late" : "Undertime"} duration`, value: inWords(r.minutes ?? 0) }
      : { label: heading(r.kind), value: durationOf(r) };
    const base = { title: `Review ${noun(r.kind)} request`, date: `${formatWeekday(r.date)}, ${formatLongDate(r.date)}`, amount, reason: r.note };
    const reasonField = (
      <label className="block">
        Reason
        <textarea ref={reason} defaultValue={r.note ?? ""} rows={2} maxLength={300} className={`${input} ${field}`} />
      </label>
    );
    if (r.emptyDay) {
      return { ...base, choices: [choice("Approve", "The day is saved as Absent and decided.", "green", () => approveEmptyDay(ctx, r.date), { extra: <p>To turn it down, enter the times on the sheet.</p> })] };
    }
    if (r.dayRequest) {
      const dayOff = r.kind === "day_off_work";
      const reject = dayOff ? "The day returns to its scheduled attendance." : r.dayRequest.fromTimes ? "The day is saved as Absent." : "Save the day as something else.";
      const extra = dayOff ? undefined : r.dayRequest.fromTimes ? (
        <>
          <p>If they did work the other session, cancel and enter its times on the sheet instead: the day becomes Present by itself.</p>
          <select ref={replacement} hidden defaultValue="absent"><option value="absent">Absent</option></select>
        </>
      ) : (
        <label className="block">
          What was the day?
          <select ref={replacement} className={`${input} ${field}`}>
            <option value="present">Present</option>
            <option value="half_day">Half day</option>
            {r.dayRequest.allowAbsent ? <option value="absent">Absent</option> : null}
          </select>
        </label>
      );
      return { ...base, choices: [choice("Approve", "Save the day as entered.", "green", () => decide(r, "approved")), choice("Reject", reject, "red", () => decide(r, "rejected"), { extra })] };
    }
    if (r.overtimeRequest) {
      return {
        ...base,
        choices: [
          choice("Approve", "Pay the overtime this cutoff.", "green", () => decide(r, "approved"), {
            extra: (
              <>
                <label className="block">
                  Approved minutes
                  <input type="number" min={0} max={r.minutes ?? 0} step={1} required ref={approvedMinutes} defaultValue={r.minutes ?? 0} className={`${input} ${field}`} />
                </label>
                <div className="mt-2">{reasonField}</div>
              </>
            ),
            validate: () => Boolean(approvedMinutes.current?.reportValidity() && validateReason()),
          }),
          choice("Reject", "The overtime will not be paid.", "red", () => decide(r, "rejected")),
        ],
      };
    }
    const late = r.kind === "late";
    return {
      ...base,
      choices: [
        choice(late ? "Excuse" : "Allow without deduction", "Approve with no payroll deduction.", "green", () => decide(r, "waived"), { extra: reasonField, validate: validateReason }),
        choice("Allow with deduction", `Approve and deduct the ${late ? "late" : "undertime"} from pay.`, "navy", () => decide(r, "with_deduction")),
        choice("Don't approve", "The deduction still applies.", "red", () => decide(r, "not_approved")),
      ],
    };
  };

  const undoAsk = (card: string, what: string, body: string, run: () => Promise<FormResult>) =>
    confirm({ title: `Undo the decision on ${what}?`, body: <p>{body}</p>, confirmLabel: "Undo decision", pendingLabel: "Saving…", run: async () => setMessage({ card, result: await run() }) });

  const lineOf = (r: RequestRow, card: string): Line => {
    const badge = badgeOf(r);
    const actionable = can.approve && (r.emptyDay || r.dayRequest || r.overtimeRequest || r.timeRequest);
    return {
      key: `${r.kind}-${r.id}`,
      date: r.label,
      trail: r.entered ? logLine(r.kind === "overtime" ? "Recorded" : "Entered", r.entered) : null,
      duration: durationOf(r),
      reason: <Reason note={r.note} decision={r.timeRequest?.reason ?? r.overtimeRequest?.reason} />,
      badge,
      decided: r.decided,
      replacement: r.dayRequest?.replacement,
      approved: r.overtimeRequest?.approvedMinutes != null ? `${formatMinutes(r.overtimeRequest.approvedMinutes)} approved` : null,
      review: actionable && badge === "waiting" ? () => openReview(reviewOf(r, card)) : undefined,
      undo: actionable && badge !== "waiting" ? () => undoAsk(card, `${noun(r.kind)} on ${r.label}`, "The request goes back to Waiting.", () => decide(r, "undo")) : undefined,
    };
  };

  const baleLine = (b: BaleRow, card: string): Line => {
    const what = `the ${b.days}-day cash advance`;
    const call = (decision: "approved" | "rejected" | "undo") => decideCashAdvance({ cutoffId: ctx.cutoffId, id: b.id, updatedAt: b.updatedAt, decision });
    const done = async (run: () => Promise<FormResult>) => setMessage({ card, result: await run() });
    return {
      key: b.id,
      date: b.entered?.at ?? "Cash advance",
      trail: b.entered?.who ? <p className="mt-0.5 text-xs text-slate">Added by <span className="font-medium text-ink">{b.entered.who}</span></p> : null,
      duration: `${b.days} ${b.days === 1 ? "day" : "days"}`,
      reason: <Reason note={b.note} />,
      badge: b.badge,
      decided: b.decided,
      review: can.approveBale && b.badge === "waiting" ? () => openReview({
        title: "Review cash advance request",
        date: b.entered?.at ?? "",
        amount: { label: "Amount", value: `${b.days} ${b.days === 1 ? "day" : "days"}` },
        reason: b.note,
        choices: [
          { title: "Approve", hint: "The advance was given. It will be deducted this cutoff.", tone: "green", run: () => done(() => call("approved")) },
          { title: "Reject", hint: "Only if the advance was never handed out. It won't be deducted.", tone: "red", run: () => done(() => call("rejected")) },
        ],
      }) : undefined,
      undo: can.approveBale && (b.badge === "approved" || b.badge === "rejected") ? () => undoAsk(card, what, "The advance goes back to Waiting.", () => call("undo")) : undefined,
      // A rejected advance isn't deducted, so it needs no consent.
      consent: b.badge === "rejected" ? undefined : {
        href: `/payroll/consent/bale/${b.id}`,
        signedOn: b.signedOn,
        sign: can.signBale && !b.signedOn ? (from) => openSign({ kind: "bale", id: b.id }, from) : undefined,
      },
      remove: can.removeBale && b.badge === "waiting" ? () => confirm({ title: `Remove ${what}?`, body: <p>It won&apos;t be deducted this cutoff.</p>, confirmLabel: "Remove", pendingLabel: "Saving…", run: async () => setMessage({ card, result: await archiveCashAdvance(ctx.cutoffId, b.id) }) }) : undefined,
    };
  };

  const tabsOf = (card: string, tabs: { key: string; label: string; about: string }[]): Tab[] =>
    tabs.map((t) => ({
      ...t,
      heading: heading(t.key as RequestKind | "bale"),
      lines: t.key === "bale" ? (bale ?? []).map((b) => baleLine(b, card)) : rows.filter((r) => r.kind === t.key).map((r) => lineOf(r, card)),
    }));

  return (
    <>
      {dialog}
      {reviewDialog}
      {signDialog}
      <RequestCard title={baleOnly ? "Cash advance" : "Attendance requests"} dateHeading="Request date" tabs={tabsOf("attendance", ATTENDANCE_TABS.filter((t) => (t.key === "bale" ? bale !== null : !baleOnly)))} message={message?.card === "attendance" ? message.result : null} onTab={() => setMessage(null)}>
        {can.addBale ? <BaleForm ctx={ctx} /> : null}
      </RequestCard>
      {baleOnly ? null : <RequestCard title="Leave requests" dateHeading="Leave date" tabs={tabsOf("leave", LEAVE_TABS.filter((t) => !("statutory" in LEAVE_KINDS[t.key]) || statutory.includes(t.key) || rows.some((r) => r.kind === t.key)))} message={message?.card === "leave" ? message.result : null} onTab={() => setMessage(null)} />}
    </>
  );
}

const waitingIn = (t: Tab) => t.lines.filter((l) => l.badge === "waiting").length;

function RequestCard({ title, dateHeading, tabs, message, onTab, children }: {
  title: string;
  dateHeading: string;
  tabs: Tab[];
  message: FormResult | null;
  onTab: () => void;
  /** Shown under the cash advance tab. */
  children?: React.ReactNode;
}) {
  const [on, setOn] = useState((tabs.find(waitingIn) ?? tabs.find((t) => t.lines.length) ?? tabs[0]).key);
  const uid = useId();
  const tab = tabs.find((t) => t.key === on)!;
  const waiting = tabs.reduce((n, t) => n + waitingIn(t), 0);
  const pick = (key: string) => { setOn(key); onTab(); };

  return (
    <section aria-labelledby={`${uid}-title`} className={card}>
      <div className="flex items-center justify-between gap-3 px-5 pt-4 pb-1">
        <h2 id={`${uid}-title`} className="text-base font-bold text-ink">{title}</h2>
        {waiting ? (
          <p className="flex items-center gap-1.5 text-xs text-leave-ink">
            <span aria-hidden="true" className="size-1.5 rounded-full bg-[var(--chart-saffron)]" />
            {waiting} awaiting review
          </p>
        ) : <p className="text-xs text-slate">No pending requests</p>}
      </div>
      <div role="tablist" aria-labelledby={`${uid}-title`} className="relative isolate flex gap-1 overflow-x-auto overflow-y-hidden border-b border-hairline px-3 [scrollbar-width:none]">
        {tabs.map((t, index) => (
          <button
            key={t.key}
            id={`${uid}-tab-${t.key}`}
            role="tab"
            type="button"
            aria-selected={on === t.key}
            aria-controls={`${uid}-panel`}
            tabIndex={on === t.key ? 0 : -1}
            onClick={() => pick(t.key)}
            onKeyDown={(event) => {
              const next = event.key === "ArrowRight" ? (index + 1) % tabs.length
                : event.key === "ArrowLeft" ? (index + tabs.length - 1) % tabs.length
                  : event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1 : null;
              if (next === null) return;
              event.preventDefault();
              pick(tabs[next].key);
              (event.currentTarget.parentElement?.children[next] as HTMLElement | undefined)?.focus();
            }}
            className={`-mb-px flex h-10 shrink-0 items-center gap-1.5 border-b-2 px-3 text-sm transition-colors duration-150 motion-reduce:transition-none max-md:h-11 ${on === t.key ? "border-transparent font-semibold text-ink" : "border-transparent text-slate hover:text-ink"}`}
          >
            {t.label}
            {t.lines.length ? <span className={`text-xs tabular-nums ${waitingIn(t) ? "font-semibold text-leave-ink" : "text-slate"}`}>{t.lines.length}</span> : null}
            {waitingIn(t) ? <span className="sr-only">, {waitingIn(t)} waiting</span> : null}
          </button>
        ))}
        <SlidingHighlight bar className="bg-ink" />
      </div>

      <div id={`${uid}-panel`} role="tabpanel" aria-labelledby={`${uid}-tab-${on}`}>
        <p className="border-b border-hairline px-5 py-2.5 text-sm text-ink">{tab.about}</p>
        {tab.lines.length ? (
          <table className="w-full text-sm">
            <thead className="bg-mist max-md:hidden">
              <tr className="border-b border-hairline">
                <th scope="col" className={th}>{dateHeading}</th>
                <th scope="col" className={th}>{tab.heading}</th>
                <th scope="col" className={th}>Reason</th>
                <th scope="col" className={th}>Decision</th>
                <th scope="col" className={`${th} text-right`}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {tab.lines.map((l) => (
                <tr key={l.key} className="border-b border-hairline max-md:grid max-md:grid-cols-[1fr_auto] max-md:py-2 [&>td]:max-md:py-1">
                  <td className={td}>
                    <p className="font-semibold text-ink">{l.date}</p>
                    {l.trail}
                  </td>
                  <td className={`${td} font-semibold text-ink`}>{l.duration}</td>
                  <td className={`${td} min-w-40`}>{l.reason}</td>
                  <td className={td}>
                    {l.badge ? (
                      <>
                        <Status tone={BADGE[l.badge].tone} icon={BADGE[l.badge].icon}>{BADGE[l.badge].label}</Status>
                        {l.replacement ? <p className="mt-0.5 text-xs text-slate">Saved as {STATUS_LABEL[l.replacement]}</p> : null}
                        {l.approved ? <p className="mt-0.5 text-xs text-slate">{l.approved}</p> : null}
                        {l.decided ? (
                          <p className="mt-0.5 text-xs text-slate">
                            {l.badge === "waiting" ? "Decision undone at " : l.decided.who ? <><span className="font-medium text-ink">{l.decided.who}</span>, </> : null}
                            {l.decided.at}
                          </p>
                        ) : null}
                      </>
                    ) : <span className="text-slate">No decision recorded</span>}
                    {l.consent ? <div className="mt-1.5"><ConsentStatus signedOn={l.consent.signedOn} /></div> : null}
                  </td>
                  <td className={`${td} max-md:col-start-2 max-md:row-span-4 max-md:row-start-1 max-md:self-center`}>
                    <div className="flex flex-wrap items-center justify-end gap-1">
                      {l.review ? <button type="button" onClick={l.review} className={btnPrimary}>Review request</button> : null}
                      {l.undo ? <button type="button" onClick={l.undo} className={`${btnSecondary} text-link`}><Undo width={14} height={14} aria-hidden="true" />Undo</button> : null}
                      {l.consent || l.remove ? <RowMenu name={`${tab.label}, ${l.date}`} consent={l.consent} remove={l.remove} /> : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <EmptyState flat icon={CalendarMonth} title={`No ${tab.label.toLowerCase()} requests`}>Requests show here once they&apos;re entered.</EmptyState>
        )}
        <p className="px-5 py-2.5 text-xs text-slate">{tab.lines.length} {tab.lines.length === 1 ? "request" : "requests"}</p>
        {message?.error ? <p role="alert" className="px-5 pb-3 text-sm text-danger">{message.error}</p> : null}
        {message?.ok ? <p role="status" className="px-5 pb-3 text-sm text-ink">{message.ok}</p> : null}
        {tab.key === "bale" ? children : null}
      </div>
    </section>
  );
}


function BaleForm({ ctx }: { ctx: { cutoffId: string; employeeId: string } }) {
  const [open, setOpen] = useState(false);
  const [result, action, pending] = useActionState<FormResult, FormData>(addCashAdvance.bind(null, ctx), {});
  const id = useId();
  if (!open) return <div className="px-3 py-2"><button type="button" onClick={() => setOpen(true)} className={btnRow}><Add width={16} height={16} aria-hidden="true" />Add cash advance</button></div>;
  return (
    <form key={result.at ?? "initial"} action={action} className="flex flex-col gap-3 px-5 py-4">
      <div className="grid grid-cols-[110px_1fr] gap-3">
        <div>
          <label htmlFor={`${id}-days`} className="mb-1.5 block text-sm font-medium text-ink">Days</label>
          <input id={`${id}-days`} name="days" required inputMode="decimal" placeholder="1" defaultValue={result.values?.days} className={input} />
        </div>
        <div>
          <label htmlFor={`${id}-note`} className="mb-1.5 block text-sm font-medium text-ink">Note <span className="font-normal text-slate">(optional)</span></label>
          <input id={`${id}-note`} name="note" placeholder="Requested Oct 20" defaultValue={result.values?.note} className={input} />
        </div>
      </div>
      {result.error ? <p role="alert" className="text-sm text-danger">{result.error}</p> : null}
      {result.ok ? <p role="status" className="text-sm text-ink">{result.ok}</p> : null}
      <div className="flex gap-2">
        <button type="submit" disabled={pending} className={btnPrimary}>{pending ? "Adding…" : "Add"}</button>
        <button type="button" onClick={() => setOpen(false)} className={btnSecondary}>Close</button>
      </div>
    </form>
  );
}
