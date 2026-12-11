"use client";

import { useActionState, useId, useState } from "react";
import { SettingsSection } from "@/components/settings-section";
import { btnPrimary, btnSecondary, input } from "@/components/ui";
import { formatMinutes, minutesOf } from "@/lib/attendance";
import { differsFromSaved, type FormResult } from "@/lib/forms";
import { updateWorkSchedule } from "../actions";

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const label = "mb-1.5 block text-sm text-slate";

type Values = {
  restDays: string;
  workStart: string;
  morningEnd: string;
  morningBreakStart: string;
  morningBreakEnd: string;
  afternoonStart: string;
  workEnd: string;
  afternoonBreakStart: string;
  afternoonBreakEnd: string;
  graceMinutes: string;
  nightDifferentialPercent: string;
};
type Name = Exclude<keyof Values, "restDays" | "graceMinutes" | "nightDifferentialPercent">;

// Each session's start and end, then its short break (ATT-7). The dot tells
// the sessions apart at a glance.
const SESSIONS = [
  { legend: "Morning", dot: "bg-notice-line", times: ["workStart", "morningEnd"], short: ["morningBreakStart", "morningBreakEnd"] },
  { legend: "Afternoon", dot: "bg-navy-200", times: ["afternoonStart", "workEnd"], short: ["afternoonBreakStart", "afternoonBreakEnd"] },
] as const;
const FIELD_LABEL: Record<Name, string> = {
  workStart: "Starts at",
  morningEnd: "Ends at",
  afternoonStart: "Starts at",
  workEnd: "Ends at",
  morningBreakStart: "Short break from",
  afternoonBreakStart: "Short break from",
  morningBreakEnd: "Until",
  afternoonBreakEnd: "Until",
};

// A session's paid time: start to end less its short break (ATT-7: the two
// sessions less both breaks make the 8 paid hours). Blank while a time is half typed.
function sessionPaid(v: Values, s: (typeof SESSIONS)[number]) {
  const span = (a: Name, b: Name) => minutesOf(v[b]) - minutesOf(v[a]);
  const m = span(s.times[0], s.times[1]) - span(s.short[0], s.short[1]);
  return Number.isFinite(m) && m > 0 ? `${formatMinutes(m)} paid` : "";
}

export function WorkScheduleForm({ initial, canEdit }: { initial: Values; canEdit: boolean }) {
  const [result, action, pending] = useActionState<FormResult, FormData>(updateWorkSchedule, {});
  return <ScheduleFields key={result.at ?? "initial"} {...{ initial, canEdit, result, action, pending }} />;
}

// Save and Cancel show only once a field differs from what's saved. Remounted
// after each save, so it starts again from the saved values; Cancel puts them back.
function ScheduleFields({
  initial,
  canEdit,
  result,
  action,
  pending,
}: {
  initial: Values;
  canEdit: boolean;
  result: FormResult;
  action: (f: FormData) => void;
  pending: boolean;
}) {
  const [cancelled, setCancelled] = useState(0);
  const [changed, setChanged] = useState(Boolean(result.error));
  const shown = cancelled ? {} : result;
  const v = { ...initial, ...(shown.values ?? {}) };
  // The times as typed, for each session's paid hours.
  const [typed, setTyped] = useState(v);
  const rest = new Set(v.restDays.split(",").filter(Boolean).map(Number));
  const id = useId();

  return (
    <form
      key={cancelled}
      action={action}
      onChange={(e) => {
        const data = new FormData(e.currentTarget);
        setChanged(differsFromSaved(data, initial));
        setTyped({ ...typed, ...(Object.fromEntries(data) as Partial<Values>) });
      }}
    >
      <fieldset disabled={!canEdit} className="contents">
        <SettingsSection level={3} title="Rest days" sub="No work, and not counted as working days.">
          <fieldset>
            <legend className="sr-only">Rest days</legend>
            <div className="flex flex-wrap gap-1.5">
              {WEEKDAYS.map((day, i) => (
                <label key={day} className="cursor-pointer has-disabled:cursor-default">
                  <input type="checkbox" name="restDays" value={i} defaultChecked={rest.has(i)} className="peer sr-only" />
                  <span className="sr-only">{day}</span>
                  {/* A day toggle: navy when it's a rest day. */}
                  <span
                    aria-hidden="true"
                    className="inline-grid h-11 w-14 place-items-center rounded-md border border-copy-edge bg-surface text-sm font-medium text-ink hover:bg-copy-2 peer-checked:border-navy-800 peer-checked:bg-navy-800 peer-checked:text-on-navy peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-link peer-disabled:opacity-60"
                  >
                    {day.slice(0, 3)}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        </SettingsSection>
        <SettingsSection level={3} title="Work day and breaks" sub="Two sessions with an unpaid lunch between them. Nobody times in or out for the short breaks.">
          <div className="divide-y divide-hairline">
            {SESSIONS.map((s) => (
              <fieldset key={s.legend} className="@container py-4 first:pt-0 last:pb-0">
                <legend className="float-left mb-2 flex w-full items-center gap-2 text-sm">
                  <span aria-hidden="true" className={`size-2 rounded-full ${s.dot}`} />
                  <span className="font-semibold text-ink">{s.legend}</span>
                  <span className="text-slate tabular-nums">{sessionPaid(typed, s)}</span>
                </legend>
                {/* Start and end, then the short break after a hairline. */}
                <div className="clear-both grid max-w-3xl grid-cols-2 gap-3 @xl:grid-cols-4">
                  {[...s.times, ...s.short].map((name, i) => (
                    <div key={name} className={i === 2 ? "@xl:border-l @xl:border-hairline @xl:pl-3" : undefined}>
                      <label htmlFor={`${id}-${name}`} className={label}>{FIELD_LABEL[name]}</label>
                      <input id={`${id}-${name}`} name={name} type="time" required defaultValue={v[name]} className={input} />
                    </div>
                  ))}
                </div>
              </fieldset>
            ))}
          </div>
        </SettingsSection>
        <SettingsSection level={3} title="Grace period" sub="Arrivals within it aren't late. After it, lateness counts from the session's start time.">
          <label htmlFor={`${id}-grace`} className="sr-only">Grace period in minutes</label>
          <div className="relative w-40">
            <input id={`${id}-grace`} name="graceMinutes" type="number" min={0} max={60} required defaultValue={v.graceMinutes} className={`${input} pr-20`} />
            <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-slate">minutes</span>
          </div>
        </SettingsSection>
        <SettingsSection level={3} title="Night differential" sub="Added to each overtime hour worked from 10 PM to 6 AM, as a share of the hour's rate. DOLE's minimum is 10%.">
          <label htmlFor={`${id}-night`} className="sr-only">Night differential in percent</label>
          <div className="relative w-40">
            <input id={`${id}-night`} name="nightDifferentialPercent" type="number" min={10} max={100} step="any" required defaultValue={v.nightDifferentialPercent} className={`${input} pr-10`} />
            <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-slate">%</span>
          </div>
        </SettingsSection>
      </fieldset>
      {shown.error || shown.ok || !canEdit || changed ? (
        <div className="flex flex-col items-start gap-3 border-t border-hairline px-6 py-5">
          {shown.error ? <p role="alert" className="rounded-md bg-danger-bg px-3 py-2.5 text-sm text-danger">{shown.error}</p> : null}
          {shown.ok ? <p role="status" className="rounded-md bg-mist px-3 py-2.5 text-sm text-ink">{shown.ok}</p> : null}
          {!canEdit ? (
            <p className="text-sm text-ink">You need Payroll Edit to change the work schedule.</p>
          ) : changed ? (
            <div className="flex gap-2">
              <button type="submit" disabled={pending} className={btnPrimary}>{pending ? "Saving…" : "Save work schedule"}</button>
              <button
                type="button"
                onClick={() => {
                  setCancelled((n) => n + 1);
                  setChanged(false);
                  setTyped(initial);
                }}
                className={btnSecondary}
              >
                Cancel
              </button>
            </div>
          ) : null}
        </div>
      ) : null}
    </form>
  );
}
