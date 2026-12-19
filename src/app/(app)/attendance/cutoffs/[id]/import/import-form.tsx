"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import Papa from "papaparse";
import { btnPrimary, btnSecondary, card, td, th } from "@/components/ui";
import { fieldRowProblem, importNextDay } from "@/lib/attendance-import";
import { importAttendance, type ImportOutcome } from "../../../actions";

type Times = { morningIn: string; morningOut: string; afternoonIn: string; afternoonOut: string };
type Row = { employeeNo: string; date: string; problem: string | null; nextDay: boolean; field: boolean } & Times;

const HEADERS = {
  employeeNo: ["employee_no", "employee no", "employee", "emp_no", "id"],
  date: ["date", "work_date", "day"],
};
// Each session's time in and out (ATT-6), in the order the columns go.
const TIMES = [
  ["morningIn", "morning_in", "Morning in"],
  ["morningOut", "morning_out", "Morning out"],
  ["afternoonIn", "afternoon_in", "Afternoon in"],
  ["afternoonOut", "afternoon_out", "Afternoon out"],
] as const;

// Accepts 2026-10-16 or 10/16/2026; times as 08:05, 8:05, or 8:05 AM.
function normalizeDate(v: string) {
  const s = v.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s);
  return m ? `${m[3]}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}` : s;
}
function normalizeTime(v: string) {
  const s = v.trim();
  if (!s) return "";
  const m = /^(\d{1,2}):(\d{2})(?::\d{2})?\s*(am|pm)?$/i.exec(s);
  if (!m) return s;
  let h = Number(m[1]);
  if (m[3]?.toLowerCase() === "pm" && h < 12) h += 12;
  if (m[3]?.toLowerCase() === "am" && h === 12) h = 0;
  return `${String(h).padStart(2, "0")}:${m[2]}`;
}

function check(r: Omit<Row, "problem" | "nextDay">, period: { start: string; end: string }): string | null {
  if (!r.employeeNo) return "No employee number";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(r.date)) return "Date not readable";
  if (r.date < period.start || r.date > period.end) return "Outside this cutoff";
  for (const [key, , label] of TIMES) if (r[key] && !/^\d{2}:\d{2}$/.test(r[key])) return `${label} not readable`;
  if (r.field) return fieldRowProblem(r);
  if (r.morningIn && r.morningOut && r.morningOut <= r.morningIn) return "Morning out isn't after morning in";
  if (r.afternoonIn && r.afternoonOut && r.afternoonOut === r.afternoonIn) return "Afternoon out isn't after afternoon in";
  if (importNextDay(r, false) && r.afternoonOut > "07:00") return "A next-day time out must be 07:00 or earlier.";
  return null;
}

export function ImportForm({ cutoffId, period, fieldStaff }: { cutoffId: string; period: { start: string; end: string }; fieldStaff: string[] }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<ImportOutcome | null>(null);
  const [pending, startTransition] = useTransition();

  function read(file: File) {
    setOutcome(null);
    setFileError(null);
    Papa.parse<Record<string, string>>(file, {
      header: true,
      skipEmptyLines: true,
      transformHeader: (h) => h.trim().toLowerCase(),
      complete: (parsed) => {
        const fields = parsed.meta.fields ?? [];
        const find = (names: string[]) => fields.find((f) => names.includes(f));
        const col = { employeeNo: find(HEADERS.employeeNo), date: find(HEADERS.date) };
        const times = TIMES.map(([key, header]) => [key, fields.includes(header) ? header : null] as const);
        if (!col.employeeNo || !col.date) {
          setRows(null);
          setFileError("The file needs an employee_no column and a date column, then morning_in, morning_out, afternoon_in and afternoon_out.");
          return;
        }
        if (times.every(([, header]) => !header) && fields.some((f) => f === "time_in" || f === "time_out")) {
          setRows(null);
          setFileError("This file has one time in and out a day. Change time_in and time_out to morning_in, morning_out, afternoon_in and afternoon_out: one time in and out for each session.");
          return;
        }
        setRows(
          parsed.data.map((raw) => {
            const r = {
              employeeNo: (raw[col.employeeNo!] ?? "").trim(),
              date: normalizeDate(raw[col.date!] ?? ""),
              ...(Object.fromEntries(times.map(([key, header]) => [key, header ? normalizeTime(raw[header] ?? "") : ""])) as Times),
            };
            const row = { ...r, field: fieldStaff.includes(r.employeeNo.toUpperCase()) };
            return { ...row, problem: check(row, period), nextDay: importNextDay(r, row.field) };
          }),
        );
      },
      error: () => setFileError("Couldn't read that file. Save it as CSV and try again."),
    });
  }

  const good = rows?.filter((r) => !r.problem) ?? [];
  const bad = rows?.filter((r) => r.problem) ?? [];

  function submit() {
    startTransition(async () =>
      setOutcome(await importAttendance(cutoffId, good.map((r) => ({ employeeNo: r.employeeNo, date: r.date, morningIn: r.morningIn, morningOut: r.morningOut, afternoonIn: r.afternoonIn, afternoonOut: r.afternoonOut })))),
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <section className={`${card} px-5 py-5`}>
        <label htmlFor="csv" className="mb-1.5 block text-sm font-medium text-ink">CSV file</label>
        <input
          id="csv"
          type="file"
          accept=".csv,text/csv"
          onChange={(e) => e.target.files?.[0] && read(e.target.files[0])}
          className="block w-full text-base text-ink file:mr-3 file:h-11 file:rounded-md file:border file:border-copy-edge file:bg-surface file:px-3.5 file:font-semibold file:text-ink"
        />
        <p className="mt-2 text-sm text-ink">
          Columns: <code>employee_no</code>, <code>date</code>, <code>morning_in</code>, <code>morning_out</code>,{" "}
          <code>afternoon_in</code>, <code>afternoon_out</code>. Leave a session empty for a half day. For field staff, put the time in under <code>morning_in</code> and the time
          out under <code>afternoon_out</code>. Days entered by hand
          are kept. Days from an earlier import are replaced.
        </p>
        {fileError ? <p role="alert" className="mt-2 text-sm text-danger">{fileError}</p> : null}
      </section>

      {rows ? (
        <section aria-labelledby="preview-title" className={`${card} overflow-x-auto`}>
          <div className="flex flex-wrap items-center gap-3 px-5 pt-4 pb-3">
            <h2 id="preview-title" className="flex-1 text-base font-bold text-ink">
              {good.length} {good.length === 1 ? "row" : "rows"} ready{bad.length ? `, ${bad.length} with problems (left out)` : ""}
            </h2>
            <button type="button" disabled={pending || !good.length} onClick={submit} className={btnPrimary}>
              {pending ? "Importing…" : `Import ${good.length} ${good.length === 1 ? "row" : "rows"}`}
            </button>
          </div>
          {outcome ? (
            <div className="border-t border-rule px-5 py-3 text-sm">
              {outcome.error ? <p role="alert" className="text-danger">{outcome.error}</p> : null}
              {outcome.ok ? (
                <p role="status" className="text-ink">
                  {outcome.ok}{" "}
                  <Link href={`/attendance/cutoffs/${cutoffId}`} className={`${btnSecondary} ml-2 h-9`}>Back to attendance</Link>
                </p>
              ) : null}
              {outcome.skipped?.length ? (
                <ul className="mt-2 list-disc pl-5 text-ink">
                  {outcome.skipped.map((s) => <li key={s}>{s}</li>)}
                </ul>
              ) : null}
            </div>
          ) : null}
          <table className="w-full text-sm">
            <thead className="border-y border-hairline">
              <tr>
                <th scope="col" className={th}>Employee</th>
                <th scope="col" className={th}>Date</th>
                {TIMES.map(([key, , label]) => <th key={key} scope="col" className={th}>{label}</th>)}
                <th scope="col" className={th}>Check</th>
              </tr>
            </thead>
            <tbody>
              {[...bad, ...good].slice(0, 200).map((r, i) => (
                <tr key={i} className="border-b border-rule last:border-0">
                  <td className={`${td} tabular-nums`}>{r.employeeNo || "—"}</td>
                  <td className={`${td} tabular-nums`}>{r.date || "—"}</td>
                  {TIMES.map(([key]) => <td key={key} className={`${td} tabular-nums`}>{r[key] || "—"}</td>)}
                  <td className={`${td} ${r.problem ? "text-danger" : "text-slate"}`}>{r.problem ?? ([r.field && "Flexible schedule", r.nextDay && "Next day"].filter(Boolean).join(", ") || "OK")}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length > 200 ? <p className="px-5 py-3 text-sm text-ink">Showing the first 200 of {rows.length} rows.</p> : null}
        </section>
      ) : null}
    </div>
  );
}
