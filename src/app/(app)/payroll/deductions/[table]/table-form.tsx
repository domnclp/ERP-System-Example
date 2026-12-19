"use client";

import { useActionState, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useConfirm } from "@/components/confirm-dialog";
import { Add, Close } from "@material-symbols-svg/react/w300";
import { DatePicker } from "@/components/date-picker";
import { btnPrimary, btnRow, btnSecondary } from "@/components/ui";
import type { FormResult } from "@/lib/forms";
import type { TypedRow } from "@/lib/table-rows";

type Field = { key: string; label: string; kind?: string };

// The columns each kind of table has; a share is an amount with its kind
// (₱ or %) beside it.
const CONTRIBUTION: Field[] = [
  { key: "from", label: "Pay from" },
  { key: "to", label: "Pay to" },
  { key: "employee", label: "Employee share", kind: "employeeKind" },
  { key: "employer", label: "Employer share", kind: "employerKind" },
  { key: "ec", label: "EC" },
];
const WITHHOLDING: Field[] = [
  { key: "from", label: "Taxable pay from" },
  { key: "fixed", label: "Fixed tax" },
  { key: "percent", label: "% over" },
];
const cell = "h-9 w-full min-w-24 rounded-md border border-line bg-surface px-2 text-right text-sm text-ink tabular-nums hover:border-line-strong focus-visible:border-link focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-link";

// Edits a table version as a grid of fields (deductions-and-totals ticket 06):
// one row per bracket, add and remove rows, then save. The server runs the row
// checks and answers with row-numbered messages.
export function TableForm({
  action: serverAction,
  withholding,
  effectiveDate,
  rows: initialRows,
  today,
}: {
  action: (prev: FormResult, formData: FormData) => Promise<FormResult>;
  withholding: boolean;
  effectiveDate: string;
  rows: TypedRow[];
  today: string;
}) {
  const fields = withholding ? WITHHOLDING : CONTRIBUTION;
  const blank = (): TypedRow => Object.fromEntries(fields.flatMap((f) => (f.kind ? [[f.key, ""], [f.kind, "fixed"]] : [[f.key, ""]])));
  const [rows, setRows] = useState(initialRows.length ? initialRows : [blank()]);
  const [date, setDate] = useState(effectiveDate);
  const [opened] = useState(() => JSON.stringify([effectiveDate, rows]));
  const [result, action, pending] = useActionState<FormResult, FormData>(serverAction, {});
  const set = (i: number, key: string, value: string) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, [key]: value } : r)));
  const [dialog, confirm] = useConfirm();
  const router = useRouter();
  const dirty = JSON.stringify([date, rows]) !== opened;

  // Unsaved changes: leaving through a link (Cancel, the back link, the
  // sidebar) asks first, and so does reloading or closing the tab.
  // shortcut: the browser's Back button isn't caught, since the App Router has
  // no leave guard; add one if Next.js gains it.
  useEffect(() => {
    if (!dirty) return;
    const unload = (e: BeforeUnloadEvent) => e.preventDefault();
    const click = (e: MouseEvent) => {
      const a = (e.target as Element).closest<HTMLAnchorElement>("a[href]");
      if (!a || a.target || a.hasAttribute("download") || a.origin !== location.origin) return;
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      // Capture on the document runs before Link's own handler, so it never navigates.
      e.preventDefault();
      e.stopPropagation();
      confirm({
        title: "Leave without saving?",
        body: "Your changes to this table aren't saved yet.",
        confirmLabel: "Leave without saving",
        risky: true,
        pendingLabel: "Leaving…",
        run: async () => router.push(a.href),
      });
    };
    addEventListener("beforeunload", unload);
    document.addEventListener("click", click, true);
    return () => {
      removeEventListener("beforeunload", unload);
      document.removeEventListener("click", click, true);
    };
  }, [dirty, confirm, router]);

  return (
    <form action={action}>
      {dialog}
      <input type="hidden" name="rows" value={JSON.stringify(rows)} />
      <label className="mb-1.5 block text-sm font-medium text-ink" htmlFor="effectiveDate">Starts on</label>
      <div className="max-w-56">
        <DatePicker id="effectiveDate" name="effectiveDate" today={today} defaultValue={effectiveDate} onChange={setDate} />
      </div>

      <div className="mt-6 max-md:overflow-x-auto">
        <table className="w-full text-sm">
          <caption className="sr-only">Rows</caption>
          <thead className="text-xs text-slate">
            <tr className="border-b border-hairline">
              <th scope="col" className="h-9 w-10 pr-2 text-left font-normal">#</th>
              {fields.map((f) => (
                <th key={f.key} scope="col" className="h-9 px-1 text-right font-normal whitespace-nowrap">{f.label}</th>
              ))}
              <th scope="col" className="w-10"><span className="sr-only">Remove</span></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} className="border-b border-rule last:border-0">
                <th scope="row" className="pr-2 text-left font-normal text-slate tabular-nums">{i + 1}</th>
                {fields.map((f) => (
                  <td key={f.key} className="px-1 py-1">
                    <div className="flex gap-1">
                      <input
                        aria-label={`Row ${i + 1} ${f.label}`}
                        inputMode="decimal"
                        autoComplete="off"
                        value={r[f.key] ?? ""}
                        placeholder={f.key === "to" && i === rows.length - 1 ? "and up" : undefined}
                        onChange={(e) => set(i, f.key, e.target.value)}
                        className={cell}
                      />
                      {f.kind ? (
                        <select
                          aria-label={`Row ${i + 1} ${f.label} kind`}
                          value={r[f.kind] ?? "fixed"}
                          onChange={(e) => set(i, f.kind!, e.target.value)}
                          className="h-9 rounded-md border border-line bg-surface px-1 text-sm text-ink"
                        >
                          <option value="fixed">₱</option>
                          <option value="percent">%</option>
                        </select>
                      ) : null}
                    </div>
                  </td>
                ))}
                <td className="py-1 pl-1">
                  <button
                    type="button"
                    aria-label={`Remove row ${i + 1}`}
                    disabled={rows.length === 1}
                    onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))}
                    className={`${btnSecondary} size-9 justify-center px-0`}
                  >
                    <Close width={16} height={16} aria-hidden="true" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button type="button" onClick={() => setRows((rs) => [...rs, blank()])} className={`mt-2 ${btnRow}`}>
        <Add width={16} height={16} aria-hidden="true" />
        Add row
      </button>

      {result.error ? (
        <p role="alert" className="mt-5 rounded-md bg-danger-bg px-3 py-2.5 text-sm whitespace-pre-line text-danger">{result.error}</p>
      ) : null}
      <div className="mt-5 flex items-center gap-2 border-t border-hairline pt-5">
        <button type="submit" disabled={pending} className={btnPrimary}>{pending ? "Saving…" : "Save table"}</button>
        <Link href="/payroll/deductions" className={btnSecondary}>Cancel</Link>
      </div>
    </form>
  );
}
