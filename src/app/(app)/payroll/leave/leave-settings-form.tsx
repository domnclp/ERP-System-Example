"use client";

import { useActionState, useId, useState } from "react";
import { SettingsSection } from "@/components/settings-section";
import { btnPrimary, btnSecondary, input } from "@/components/ui";
import { differsFromSaved, type FormResult } from "@/lib/forms";
import { updateLeaveSettings } from "../yearly-actions";

const label = "mb-1.5 block text-sm font-medium text-ink";
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function LeaveSettingsForm({ initial, canEdit }: { initial: Record<string, string>; canEdit: boolean }) {
  const [result, action, pending] = useActionState<FormResult, FormData>(updateLeaveSettings, {});
  return <LeaveFields key={result.at ?? "initial"} {...{ initial, canEdit, result, action, pending }} />;
}

// Save and Cancel show only once a field differs from what's saved. Remounted
// after each save, so it starts again from the saved values; Cancel puts them back.
function LeaveFields({
  initial,
  canEdit,
  result,
  action,
  pending,
}: {
  initial: Record<string, string>;
  canEdit: boolean;
  result: FormResult;
  action: (f: FormData) => void;
  pending: boolean;
}) {
  const [cancelled, setCancelled] = useState(0);
  const [changed, setChanged] = useState(Boolean(result.error));
  const shown = cancelled ? {} : result;
  const v = { ...initial, ...(shown.values ?? {}) };
  const id = useId();

  return (
    <form key={cancelled} action={action} onChange={(e) => setChanged(differsFromSaved(new FormData(e.currentTarget), initial))}>
      <fieldset disabled={!canEdit} className="contents">
        <SettingsSection level={3} title="Days a year" sub="Each regular employee's service incentive leave and sick leave. They're two balances, and nobody can use more than they have.">
          <div className="grid max-w-md gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor={`${id}-annual`} className={label}>Service incentive leave</label>
              <input id={`${id}-annual`} name="annualDays" type="number" min={0} max={30} required defaultValue={v.annualDays} className={input} />
            </div>
            <div>
              <label htmlFor={`${id}-sick`} className={label}>Sick leave</label>
              <input id={`${id}-sick`} name="sickDays" type="number" min={0} max={30} required defaultValue={v.sickDays} className={input} />
            </div>
          </div>
        </SettingsSection>
        <SettingsSection
          level={3}
          title="Hired during the year"
          sub="Days of each kind for someone hired in that month. Never more than the days a year. Anyone hired in an earlier year gets the full days."
        >
          <div className="@container">
            <div className="grid max-w-2xl grid-cols-3 gap-3 @md:grid-cols-6">
              {MONTHS.map((month, i) => (
                <div key={month}>
                  <label htmlFor={`${id}-m${i}`} className={label}>{month}</label>
                  <input id={`${id}-m${i}`} name={`m${i}`} type="number" min={0} max={30} required defaultValue={v[`m${i}`]} className={input} />
                </div>
              ))}
            </div>
          </div>
        </SettingsSection>
      </fieldset>
      {shown.error || shown.ok || !canEdit || changed ? (
        <div className="flex flex-col items-start gap-3 border-t border-hairline px-6 py-5">
          {shown.error ? <p role="alert" className="rounded-md bg-danger-bg px-3 py-2.5 text-sm text-danger">{shown.error}</p> : null}
          {shown.ok ? <p role="status" className="rounded-md bg-mist px-3 py-2.5 text-sm text-ink">{shown.ok}</p> : null}
          {!canEdit ? (
            <p className="text-sm text-ink">You need Payroll Edit to change leave.</p>
          ) : changed ? (
            <div className="flex gap-2">
              <button type="submit" disabled={pending} className={btnPrimary}>{pending ? "Saving…" : "Save leave"}</button>
              <button
                type="button"
                onClick={() => {
                  setCancelled((n) => n + 1);
                  setChanged(false);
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
