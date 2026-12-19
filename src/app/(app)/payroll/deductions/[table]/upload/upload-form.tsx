"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { Download } from "@material-symbols-svg/react/w300";
import { DatePicker } from "@/components/date-picker";
import { btnOutline, btnPrimary, btnSecondary } from "@/components/ui";
import type { ContributionRow } from "@/lib/contributions";
import type { FormResult } from "@/lib/forms";
import { formatPeso } from "@/lib/money";
import { CSV_COLUMNS, csvTemplate, rowsFromCsv, shareText, typedContributionRows, typedWithholdingRows, withholdingRowsFromPdf } from "@/lib/table-rows";
import type { WithholdingRow } from "@/lib/withholding";

type Read = { contribution: ContributionRow[] } | { withholding: WithholdingRow[] } | { errors: string[] };
// pdf.js is big, so it loads only when a PDF is chosen.
async function readPdf(file: File) {
  try {
    const { extractText } = await import("unpdf");
    return withholdingRowsFromPdf((await extractText(new Uint8Array(await file.arrayBuffer()))).text);
  } catch {
    return { errors: ["Couldn't open that PDF. Upload the table as CSV instead."] };
  }
}

const cell = "h-9 px-3 text-right font-normal whitespace-nowrap first:pl-0 first:text-left border-l border-rule first:border-l-0";

// Upload a table as CSV (deductions-and-totals ticket 07), or the withholding
// table as the BIR's PDF (ticket 08): read the file in the browser, show the
// rows as they'll be saved, then save them as a new version. The server runs
// the same checks again before it saves.
export function UploadForm({
  action: serverAction,
  withholding,
  today,
}: {
  action: (prev: FormResult, formData: FormData) => Promise<FormResult>;
  withholding: boolean;
  today: string;
}) {
  const shape = withholding ? "withholding" : "contribution";
  const [read, setRead] = useState<Read | null>(null);
  const [result, action, pending] = useActionState<FormResult, FormData>(serverAction, {});

  async function pick(file: File) {
    const pdf = withholding && (file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf"));
    const r = pdf ? await readPdf(file) : withholding ? rowsFromCsv(await file.text(), "withholding") : rowsFromCsv(await file.text(), "contribution");
    setRead("errors" in r ? r : withholding ? { withholding: r.rows as WithholdingRow[] } : { contribution: r.rows as ContributionRow[] });
  }

  const typed = !read ? [] : "contribution" in read ? typedContributionRows(read.contribution) : "withholding" in read ? typedWithholdingRows(read.withholding) : [];

  return (
    <form action={action}>
      <input type="hidden" name="rows" value={JSON.stringify(typed)} />
      <div className="flex flex-wrap items-end gap-x-6 gap-y-4">
        <div>
          <label className="mb-1.5 block text-sm font-medium text-ink" htmlFor="effectiveDate">Starts on</label>
          <div className="w-56">
            <DatePicker id="effectiveDate" name="effectiveDate" today={today} />
          </div>
        </div>
        <div>
          <label htmlFor="csv" className="mb-1.5 block text-sm font-medium text-ink">{withholding ? "CSV or PDF file" : "CSV file"}</label>
          <input
            id="csv"
            type="file"
            accept={withholding ? ".csv,text/csv,.pdf,application/pdf" : ".csv,text/csv"}
            onChange={(e) => e.target.files?.[0] && pick(e.target.files[0])}
            className="block text-sm text-ink file:mr-3 file:h-9 file:rounded-md file:border file:border-copy-edge file:bg-surface file:px-2.5 file:font-medium file:text-ink"
          />
        </div>
        <a
          href={`data:text/csv;charset=utf-8,${encodeURIComponent(csvTemplate(shape))}`}
          download={`${shape}-table-template.csv`}
          className={btnOutline}
        >
          <Download width={16} height={16} aria-hidden="true" />
          Download template
        </a>
      </div>
      <p className="mt-3 text-sm text-slate">
        {withholding
          ? "Upload the BIR's withholding table PDF (Annex E) and its semi-monthly rows are read, or a CSV with columns Taxable pay from, Fixed tax, Percent over: one row per bracket, lowest first, starting at 0."
          : "Columns: Pay from, Pay to, Employee share, Employer share, EC. One row per bracket, lowest first, starting at 0; leave Pay to empty on the last row. Write a percent share with a %, like 5%."}{" "}
        Row 1 is the first row under the headings.
      </p>

      {read && "errors" in read ? (
        <p role="alert" className="mt-5 rounded-md bg-danger-bg px-3 py-2.5 text-sm whitespace-pre-line text-danger">
          {read.errors.join("\n")}
          {"\n"}Nothing is saved.
        </p>
      ) : null}

      {read && !("errors" in read) ? (
        <section aria-labelledby="preview-title" className="mt-6">
          <h2 id="preview-title" className="text-sm font-medium text-ink">
            Preview: {typed.length} {typed.length === 1 ? "row" : "rows"}, as they&apos;ll be saved
          </h2>
          <div className="mt-2 max-md:overflow-x-auto">
            <table className="w-full text-sm tabular-nums">
              <thead className="text-xs text-slate">
                <tr className="border-b border-hairline">
                  <th scope="col" className={cell}>#</th>
                  {CSV_COLUMNS[shape].map((h) => (
                    <th key={h} scope="col" className={cell}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {"contribution" in read
                  ? read.contribution.map((r, i) => (
                      <tr key={i} className="border-b border-rule last:border-0">
                        <th scope="row" className={`${cell} text-slate`}>{i + 1}</th>
                        <td className={`${cell} text-ink`}>{formatPeso(r.from)}</td>
                        <td className={`${cell} text-ink`}>{r.to === null ? "and up" : formatPeso(r.to)}</td>
                        <td className={`${cell} text-ink`}>{shareText(r.employee)}</td>
                        <td className={`${cell} text-ink`}>{shareText(r.employer)}</td>
                        <td className={`${cell} text-ink`}>{formatPeso(r.ec)}</td>
                      </tr>
                    ))
                  : read.withholding.map((r, i) => (
                      <tr key={i} className="border-b border-rule last:border-0">
                        <th scope="row" className={`${cell} text-slate`}>{i + 1}</th>
                        <td className={`${cell} text-ink`}>{formatPeso(r.from)}</td>
                        <td className={`${cell} text-ink`}>{formatPeso(r.fixed)}</td>
                        <td className={`${cell} text-ink`}>{shareText({ kind: "percent", value: r.percent })}</td>
                      </tr>
                    ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {result.error ? (
        <p role="alert" className="mt-5 rounded-md bg-danger-bg px-3 py-2.5 text-sm whitespace-pre-line text-danger">{result.error}</p>
      ) : null}
      <div className="mt-5 flex items-center gap-2 border-t border-hairline pt-5">
        <button type="submit" disabled={pending || !typed.length} className={btnPrimary}>{pending ? "Saving…" : "Save as new version"}</button>
        <Link href="/payroll/deductions" className={btnSecondary}>Cancel</Link>
      </div>
    </form>
  );
}
