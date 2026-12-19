"use client";

import { useActionState, useId, useState } from "react";
import { ChoiceSelect } from "@/components/choice-select";
import { useConfirm } from "@/components/confirm-dialog";
import { btnPrimary, btnSecondary, card, input } from "@/components/ui";
import { formatPeso } from "@/lib/money";
import type { FormResult } from "@/lib/forms";
import { ENTRY_KINDS } from "@/lib/adjustment-kinds";
import { addAdjustment, addRetirementPay, archiveAdjustment } from "../../../../run-actions";
import { ConsentStatus, RowMenu, useSignedOn } from "../../../../signed-on-form";

const label = "mb-1.5 block text-sm font-medium text-ink";
// The choice lists sit at the 48px height of the text fields beside them.
const tall = "h-12 text-sm";

const TYPES = [
  { value: "add", label: "Pay the employee", hint: "Adds to net pay." },
  { value: "deduct", label: "Deduct from pay", hint: "Comes off net pay." },
];

const TAX = {
  add: { box: "Taxable pay", boxHint: "Counts toward withholding tax, SSS and Pag-IBIG.", yes: "Counts as taxable pay.", no: "Doesn't count toward tax." },
  deduct: { box: "Lowers taxable pay", boxHint: "Comes off taxable pay and the SSS and Pag-IBIG base.", yes: "Lowers taxable pay.", no: "Doesn't change tax." },
};

// Type, then a kind that presets the tax choice (PAY-14). The kind is posted so
// a failed save keeps it; its `saves` is the kind the action saves (PAY-8, PAY-23).
function EntryFields({ id, typed, targets, thisOpen }: {
  id: string;
  typed: Record<string, string>;
  targets: { id: string; label: string }[];
  thisOpen: boolean;
}) {
  const [dir, setDir] = useState<"add" | "deduct">(typed.direction === "deduct" ? "deduct" : "add");
  const kinds = ENTRY_KINDS.filter((k) => k.dir === dir);
  const [kindValue, setKindValue] = useState(typed.kind ?? kinds[0].value);
  const kind = kinds.find((k) => k.value === kindValue) ?? kinds[0];
  const [taxable, setTaxable] = useState(typed.direction ? typed.taxable === "on" : Boolean(kind.taxable));
  const [changing, setChanging] = useState(Boolean(typed.direction) && taxable !== Boolean(kind.taxable));
  const [cutoffId, setCutoffId] = useState(typed.cutoffId ?? targets[0]?.id ?? "");
  const pick = (k: (typeof ENTRY_KINDS)[number]) => {
    setKindValue(k.value);
    setTaxable(Boolean(k.taxable));
    setChanging(false);
  };
  const tax = TAX[dir];
  const showBox = changing || kind.taxable === null;
  // These kinds have no Taxable tick: the payslip decides their tax (PAY-8, PAY-23).
  const fixed =
    kind.saves === "other_benefit"
      ? "Not taxed on this cutoff. The year-end tax adjustment taxes the part of the year's 13th month and other benefits over ₱90,000."
      : kind.saves === "basic_correction"
        ? `Counts as basic pay, like the days it ${dir === "add" ? "pays" : "takes back"}: in taxable pay, contributions and the 13th month.`
        : null;

  return (
    <>
      <input type="hidden" name="direction" value={dir} />
      <input type="hidden" name="kind" value={kind.value} />
      <input type="hidden" name="cutoffId" value={cutoffId} />
      <input type="hidden" name="taxable" value={taxable ? "on" : ""} />
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor={`${id}-dir`} className={label}>Type</label>
          <ChoiceSelect
            id={`${id}-dir`}
            label="Type"
            value={dir}
            choices={TYPES}
            className={tall}
            onChange={(v) => {
              const next = v === "deduct" ? "deduct" : "add";
              setDir(next);
              pick(ENTRY_KINDS.find((k) => k.dir === next)!);
            }}
          />
        </div>
        <div>
          <label htmlFor={`${id}-kind`} className={label}>Kind</label>
          <ChoiceSelect id={`${id}-kind`} label="Kind" value={kind.value} choices={kinds} className={tall} onChange={(v) => pick(kinds.find((k) => k.value === v)!)} />
        </div>
        <div>
          <label htmlFor={`${id}-cutoff`} className={label}>Paid or deducted in</label>
          <ChoiceSelect
            id={`${id}-cutoff`}
            label="Paid or deducted in"
            value={cutoffId}
            choices={targets.map((t) => ({ value: t.id, label: t.label, hint: thisOpen ? "This payslip" : "An open cutoff" }))}
            className={tall}
            onChange={setCutoffId}
          />
        </div>
        <div>
          <label htmlFor={`${id}-amount`} className={label}>Amount (₱)</label>
          <input id={`${id}-amount`} name="amount" required inputMode="decimal" autoComplete="off" placeholder="500.00" defaultValue={typed.amount} className={input} />
        </div>
      </div>
      <div>
        <label htmlFor={`${id}-reason`} className={label}>Reason</label>
        <input id={`${id}-reason`} name="reason" required autoComplete="off" placeholder={kind.example} defaultValue={typed.reason} className={input} />
      </div>
      {fixed ? (
        <p className="text-sm text-ink">{fixed}</p>
      ) : showBox ? (
        <label className="flex items-start gap-2 text-sm text-ink">
          <input type="checkbox" checked={taxable} autoFocus={changing} onChange={(e) => setTaxable(e.target.checked)} className="mt-1 size-4 accent-navy-800" />
          <span>
            {tax.box}
            <span className="block text-xs text-slate">
              {tax.boxHint}
              {kind.taxable !== null && taxable !== kind.taxable
                ? ` Usually ${kind.taxable ? "ticked" : "left off"} for ${kind.label.toLowerCase()}. You changed it.`
                : ""}
            </span>
          </span>
        </label>
      ) : (
        <p className="text-sm text-ink">
          {taxable ? tax.yes : tax.no} <span className="text-slate">Usual for {kind.label.toLowerCase()}.</span>{" "}
          <button type="button" onClick={() => setChanging(true)} className="text-link underline">Change</button>
        </p>
      )}
    </>
  );
}

/** The retirement pay calculator's result, worked out on the server (PAY-26). */
export type Retirement = { years: number; dailyRate: string; amount: string; note: string | null; added: boolean } | { reason: string };

// PAY-26: on a Retired employee's open final pay. Add saves a retirement pay
// adjustment, worked out again on the server; it's the only way that kind is saved.
function RetirementPay({ employeeId, cutoffId, r }: { employeeId: string; cutoffId: string; r: Retirement }) {
  const [result, action, pending] = useActionState<FormResult>(addRetirementPay.bind(null, { employeeId, cutoffId }), {});
  return (
    <div className="mt-4 rounded-md border border-rule px-4 py-3 text-sm text-ink">
      <h3 className="font-medium">Retirement pay (RA 7641)</h3>
      {"reason" in r ? (
        <p className="mt-0.5">
          Doesn&apos;t qualify: {r.reason}. Enter an adjustment by hand if retirement pay is still due.
        </p>
      ) : (
        <form action={action} className="mt-0.5 flex flex-wrap items-center gap-x-4 gap-y-2">
          <p className="flex-1">
            {r.years} years of service × 22.5 days × {formatPeso(r.dailyRate)} daily rate ={" "}
            <span className="font-medium tabular-nums">{formatPeso(r.amount)}</span>
          </p>
          {r.added ? (
            <span className="text-slate">Added to adjustments / others.</span>
          ) : (
            <button type="submit" disabled={pending} className={btnPrimary}>{pending ? "Adding…" : "Add"}</button>
          )}
          {r.note ? <p className="w-full text-slate">{r.note}</p> : null}
          {result.error ? <p role="alert" className="w-full text-danger">{result.error}</p> : null}
        </form>
      )}
    </div>
  );
}

// Corrections: on an open cutoff they're added to this payslip; on an approved
// or locked one they're carried into a later, open cutoff.
export function Adjustments({
  employeeId,
  thisCutoff,
  entries,
  openCutoffs,
  canEdit,
  retirement,
}: {
  employeeId: string;
  thisCutoff: { id: string; label: string; open: boolean };
  entries: { id: string; amount: string; reason: string; corrects: string | null; taxable: boolean; otherBenefit: boolean; signedOn: string | null }[];
  openCutoffs: { id: string; label: string }[];
  canEdit: boolean;
  /** Set on a Retired employee's final pay (PAY-26). */
  retirement?: Retirement | null;
}) {
  const [open, setOpen] = useState(false);
  const [result, action, pending] = useActionState<FormResult, FormData>(
    addAdjustment.bind(null, { employeeId, correctsCutoffId: thisCutoff.open ? null : thisCutoff.id }),
    {},
  );
  const [dialog, confirm] = useConfirm();
  const [signDialog, openSign] = useSignedOn();
  const [error, setError] = useState<string | null>(null);
  const id = useId();
  const typed = result.values ?? {};
  const targets = thisCutoff.open ? [thisCutoff] : openCutoffs;

  return (
    <section aria-labelledby={`${id}-title`} className={`${card} mt-5 px-6 py-5`}>
      <h2 id={`${id}-title`} className="text-base font-bold text-ink">Adjustments / others</h2>
      <p className="mt-0.5 text-sm text-ink">
        {thisCutoff.open
          ? "Add or deduct an amount on this payslip, after contributions. A reason is required."
          : "This payroll is final. A correction made here is paid or deducted in an open cutoff."}
      </p>
      {entries.length ? (
        <ul className="mt-2">
          {entries.map((a) => {
            // A deduction needs the employee's written consent (PAY-20, Art. 113).
            const deduction = a.amount.startsWith("-");
            const removable = canEdit && thisCutoff.open;
            return (
              <li key={a.id} className="flex items-center gap-3 border-b border-rule py-2 text-sm last:border-0">
                <span className="flex-1 text-ink">
                  {a.reason}
                  {a.corrects ? <span className="text-slate"> · corrects {a.corrects}</span> : null}
                  {a.taxable ? <span className="text-slate"> · taxable</span> : null}
                  {a.otherBenefit ? <span className="text-slate"> · other benefit</span> : null}
                  {deduction ? <span className="mt-1 block"><ConsentStatus signedOn={a.signedOn} /></span> : null}
                </span>
                <span className={`tabular-nums ${deduction ? "text-danger" : "text-ink"}`}>{formatPeso(a.amount)}</span>
                {deduction || removable ? (
                  <RowMenu
                    name={`${a.reason}, ${formatPeso(a.amount)}`}
                    consent={deduction ? {
                      href: `/payroll/consent/adjustment/${a.id}`,
                      sign: canEdit && !a.signedOn ? (from) => openSign({ kind: "adjustment", id: a.id }, from) : undefined,
                    } : undefined}
                    remove={removable ? () =>
                      confirm({
                        title: "Remove this from adjustments / others?",
                        body: `${a.reason}, ${formatPeso(a.amount)}. It comes off this payslip; it's archived, not deleted.`,
                        confirmLabel: "Remove it",
                        risky: true,
                        pendingLabel: "Removing…",
                        run: async () => setError((await archiveAdjustment(a.id)).error ?? null),
                      }) : undefined}
                  />
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}
      {canEdit && thisCutoff.open && retirement ? <RetirementPay employeeId={employeeId} cutoffId={thisCutoff.id} r={retirement} /> : null}
      {dialog}
      {signDialog}
      {error ? <p role="alert" className="mt-2 text-sm text-danger">{error}</p> : null}

      {canEdit && targets.length && !open ? (
        <button type="button" onClick={() => setOpen(true)} className={`mt-4 ${btnSecondary}`}>
          {thisCutoff.open ? "Add to adjustments / others" : "Correct in a later cutoff"}
        </button>
      ) : null}
      {canEdit && !thisCutoff.open && !targets.length ? (
        <p className="mt-3 text-sm text-ink">Create an open cutoff first. Corrections are paid or deducted there.</p>
      ) : null}
      {canEdit && open ? (
        <form key={result.at ?? "initial"} action={action} className="mt-4 flex flex-col gap-3">
          <EntryFields id={id} typed={typed} targets={targets} thisOpen={thisCutoff.open} />
          {result.error ? <p role="alert" className="text-sm text-danger">{result.error}</p> : null}
          {result.ok ? <p role="status" className="text-sm text-ink">{result.ok}</p> : null}
          <div className="flex gap-2">
            <button type="submit" disabled={pending} className={btnPrimary}>{pending ? "Saving…" : "Add"}</button>
            <button type="button" onClick={() => setOpen(false)} className={btnSecondary}>Close</button>
          </div>
        </form>
      ) : null}
    </section>
  );
}
