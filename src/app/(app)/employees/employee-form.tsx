"use client";

import { createContext, use, useActionState, useEffect, useId, useRef, useState, useTransition } from "react";
import { ChoiceField, type Choice } from "@/components/choice-select";
import { DatePicker } from "@/components/date-picker";
import { FieldError } from "@/components/field-error";
import { Visibility, VisibilityOff } from "@material-symbols-svg/react/w300";
import { EMPLOYEE_STATUS_TONE, Status } from "@/components/status";
import { btnOutline, btnPrimary, btnRow, btnSecondary, card, input } from "@/components/ui";
import { formatDate } from "@/lib/dates";
import type { FormResult } from "@/lib/forms";
import { maskGovId } from "@/lib/gov-ids";
import { CIVIL_STATUS_LABEL, EMPLOYEE_STATUS_LABEL, EMPLOYMENT_TYPE_LABEL, SEPARATION_REASON_LABEL, SEX_LABEL } from "@/lib/labels";
import { SOLO_PARENT_CHOICE } from "@/lib/personal-details";
import { addDesignation } from "./actions";

export type EmployeeValues = Partial<Record<
  | "employeeNo" | "firstName" | "middleName" | "lastName" | "nameExtension" | "departmentId" | "jobDesignationId"
  | "birthDate" | "homeAddress" | "zipCode" | "contactNumber" | "hireDate" | "status" | "employmentType" | "sssNo" | "philhealthNo" | "pagibigNo" | "tin" | "rdoCode" | "dailyRate" | "rateFrom"
  | "separationReason" | "separatedOn" | "sex" | "civilStatus" | "soloParentIdNo" | "soloParentIdExpires",
  string
>>;

// Add and edit share this form. React resets a form after its action runs, so
// the server echoes what was typed and the `key` rebuilds the fields from it.
export function EmployeeForm({
  action: serverAction,
  initial,
  departments,
  designations,
  submitLabel,
  withRate = false,
  readOnly = false,
  bySection = false,
  canAddDesignation = false,
  today,
}: {
  action: (prev: FormResult, formData: FormData) => Promise<FormResult>;
  initial: EmployeeValues;
  departments: { id: string; name: string }[];
  /** Active designations of every department, plus the employee's own if it's archived. */
  designations: { id: string; name: string; department_id: string }[];
  submitLabel: string;
  withRate?: boolean;
  readOnly?: boolean;
  /** The employee page: each section shows its values and opens with its own Edit. */
  bySection?: boolean;
  /** Offers "Add new" in Job designation (Employees Create, REC-5). */
  canAddDesignation?: boolean;
  /** Manila's today, from the server: where the calendar opens. */
  today: string;
}) {
  // The section open for editing, and the last one opened (where "Saved." shows).
  const [editing, setEditing] = useState<string | null>(null);
  const [last, setLast] = useState<string | null>(null);
  const [result, action, pending] = useActionState<FormResult, FormData>(async (prev, formData) => {
    const next = await serverAction(prev, formData);
    if (next.ok) setEditing(null);
    return next;
  }, {});
  // Cancel drops what was typed and the last save's errors; `round` rebuilds the fields.
  const [dropped, setDropped] = useState<number | undefined>();
  const [round, setRound] = useState(0);
  const fresh = dropped !== result.at;
  const v: EmployeeValues = fresh ? { ...initial, ...(result.values ?? {}) } : initial;
  const [showIds, setShowIds] = useState(false);
  // Next.js keeps visited screens mounted but hidden, so the add and edit forms
  // can both be in the page; a per-form prefix keeps every id unique.
  const prefix = useId();
  const errors = fresh ? (result.fields ?? {}) : {};
  // Reason and Last day of work show only for Separated (REC-5).
  const [status, setStatus] = useState(v.status ?? "active");
  const [civil, setCivil] = useState(v.civilStatus ?? "");
  // Job designation lists the picked department's designations and clears when it changes (REC-5).
  const [department, setDepartment] = useState(v.departmentId ?? "");
  const [designation, setDesignation] = useState(v.jobDesignationId ?? "");
  // Designations added here with "Add new", until the page reloads its list.
  const [added, setAdded] = useState<typeof designations>([]);
  const [adding, setAdding] = useState(false);
  const [resets, setResets] = useState(0);
  const designationChoices = [...designations, ...added.filter((a) => !designations.some((d) => d.id === a.id))]
    .filter((d) => d.department_id === department)
    .map((d) => ({ value: d.id, label: d.name }));

  // After a failed save, move to the first field with an error.
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (result.fields) form.current?.querySelector<HTMLElement>('[aria-describedby$="-error"]')?.focus();
  }, [result]);
  useEffect(() => {
    if (editing) form.current?.querySelector<HTMLElement>(`[data-edit="${editing}"] :is(input:not([type=hidden]), button)`)?.focus();
  }, [editing, round]);

  // Opens one section (or none) with the saved values; anything typed elsewhere is dropped.
  function edit(key: string | null) {
    setDropped(result.at);
    setStatus(initial.status ?? "active");
    setCivil(initial.civilStatus ?? "");
    setDepartment(initial.departmentId ?? "");
    setDesignation(initial.jobDesignationId ?? "");
    setAdding(false);
    setRound((n) => n + 1);
    setEditing(key);
    if (key) setLast(key);
  }
  // A section opens for its Edit, or by itself when a save finds an error in it.
  const section = (key: string, fields: string[]): SectionEdit | undefined =>
    bySection
      ? {
          key,
          open: editing === key || fields.some((f) => errors[f]),
          onEdit: readOnly ? undefined : () => edit(key),
          onCancel: () => edit(null),
          pending,
          error: fresh && editing === key ? result.error : undefined,
          ok: fresh && last === key ? result.ok : undefined,
        }
      : undefined;
  const departmentName = departments.find((d) => d.id === v.departmentId)?.name;
  const designationName = designations.find((d) => d.id === v.jobDesignationId)?.name;
  const govId = (value?: string) => (value && !showIds ? maskGovId(value) : value);

  return (
    <FieldContext value={{ prefix, errors }}>
    {/* noValidate: every error comes back from the server and shows the same way, under its field. */}
    {/* With a rate, the form is two cards like the employee page: details, and the rate beside them. */}
    <form ref={form} key={`${result.at ?? "initial"}:${round}`} action={action} noValidate className={withRate ? "grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_380px]" : `${card} px-5 py-5`}>
      <fieldset disabled={readOnly} className={withRate ? `${card} min-w-0 px-5 py-5` : "contents"}>
        <Section
          title="Personal information"
          wide
          edit={section("personal", ["firstName", "middleName", "lastName", "nameExtension", "birthDate", "sex", "civilStatus", "soloParentIdNo", "soloParentIdExpires"])}
          view={
            <>
              <Item label="First name">{v.firstName}</Item>
              <Item label="Middle name">{v.middleName}</Item>
              <Item label="Last name">{v.lastName}</Item>
              <Item label="Name extension">{v.nameExtension}</Item>
              <Item label="Birthday">{v.birthDate && formatDate(v.birthDate)}</Item>
              <Item label="Sex">{labelOf(SEX_LABEL, v.sex)}</Item>
              <Item label="Civil status">{v.civilStatus === SOLO_PARENT_CHOICE ? "Solo parent" : labelOf(CIVIL_STATUS_LABEL, v.civilStatus)}</Item>
              {v.civilStatus === SOLO_PARENT_CHOICE ? (
                <>
                  <Item label="Solo parent ID number">{v.soloParentIdNo}</Item>
                  <Item label="ID expires on">{v.soloParentIdExpires && formatDate(v.soloParentIdExpires)}</Item>
                </>
              ) : null}
            </>
          }
        >
          <Field label="First name" name="firstName" required defaultValue={v.firstName} />
          <Field label="Middle name" name="middleName" defaultValue={v.middleName} />
          <Field label="Last name" name="lastName" required defaultValue={v.lastName} />
          <Field label="Name extension" name="nameExtension" maxLength={10} defaultValue={v.nameExtension} />
          <DateField label="Birthday" name="birthDate" today={today} defaultValue={v.birthDate} pickYear required />
          <SelectField
            label="Sex"
            name="sex"
            defaultValue={v.sex ?? ""}
            choices={[{ value: "", label: "Not set" }, ...Object.entries(SEX_LABEL).map(([value, label]) => ({ value, label }))]}
          />
          {/* Solo parent is a civil status here (REC-7); the ID fields show only for it. */}
          <SelectField
            label="Civil status"
            name="civilStatus"
            defaultValue={civil}
            onChange={setCivil}
            choices={[{ value: "", label: "Not set" }, ...Object.entries(CIVIL_STATUS_LABEL).map(([value, label]) => ({ value, label })), { value: SOLO_PARENT_CHOICE, label: "Solo parent" }]}
          />
          {civil === SOLO_PARENT_CHOICE ? (
            <>
              <Field label="Solo parent ID number" name="soloParentIdNo" maxLength={40} defaultValue={v.soloParentIdNo} />
              <DateField label="ID expires on" name="soloParentIdExpires" today={today} defaultValue={v.soloParentIdExpires} />
            </>
          ) : null}
        </Section>

        <Section
          title="Contact and residence"
          edit={section("contact", ["homeAddress", "zipCode", "contactNumber"])}
          view={
            <>
              <Item label="Home address" span>{v.homeAddress}</Item>
              <Item label="ZIP code" mono>{v.zipCode}</Item>
              <Item label="Contact number">{v.contactNumber}</Item>
            </>
          }
        >
          <Field label="Home address" name="homeAddress" span={bySection} required placeholder="12 Sumulong Highway, Sample City" defaultValue={v.homeAddress} />
          <Field label="ZIP code" name="zipCode" required placeholder="1000" inputMode="numeric" maxLength={4} defaultValue={v.zipCode} />
          <Field label="Contact number" name="contactNumber" required placeholder="+63 917 123 4567" type="tel" inputMode="tel" maxLength={20}
            defaultValue={v.contactNumber} />
        </Section>

        <Section
          title="Employment details"
          edit={section("employment", ["departmentId", "jobDesignationId", "employmentType", "hireDate", "status", "separationReason", "separatedOn"])}
          view={
            <>
              <Item label="Employee number" mono>{v.employeeNo}</Item>
              {/* The same order as the fields, so nothing moves on Edit. */}
              <Item label="Department">{departmentName}</Item>
              <Item label="Job designation">{designationName}</Item>
              <Item label="Employment type">{labelOf(EMPLOYMENT_TYPE_LABEL, v.employmentType)}</Item>
              <Item label="Hire date">{v.hireDate && formatDate(v.hireDate)}</Item>
              <Item label="Status">
                {v.status ? <Status tone={EMPLOYEE_STATUS_TONE[v.status] ?? "grey"} className="text-sm!">{labelOf(EMPLOYEE_STATUS_LABEL, v.status)}</Status> : null}
              </Item>
              {v.status === "separated" ? (
                <>
                  <Item label="Reason">{labelOf(SEPARATION_REASON_LABEL, v.separationReason)}</Item>
                  <Item label="Last day of work">{v.separatedOn && formatDate(v.separatedOn)}</Item>
                </>
              ) : null}
            </>
          }
        >
          {/* Typed or given only when adding; it never changes (REC-6). */}
          {bySection ? (
            <div>
              <p className={labelClass}>Employee number</p>
              <p className="py-2 text-sm tabular-nums text-ink">{v.employeeNo}</p>
            </div>
          ) : (
            <Field label="Employee number" name="employeeNo" placeholder="Blank gives the next, like AEP-2026-001" maxLength={20} defaultValue={v.employeeNo} />
          )}
          <SelectField
            label="Department"
            name="departmentId"
            defaultValue={department}
            placeholder="Choose a department"
            onChange={(d) => {
              setDepartment(d);
              setDesignation("");
            }}
            choices={departments.map((d) => ({ value: d.id, label: d.name }))}
          />
          <div>
            {/* The key rebuilds it empty when the department changes, and drops "Add new" once picked. */}
            <SelectField
              key={`${department}:${resets}`}
              label="Job designation"
              name="jobDesignationId"
              defaultValue={designation}
              placeholder={department ? "Choose a job designation" : "Choose a department first"}
              disabled={!department}
              onChange={(d) => {
                if (d !== ADD_NEW) return setDesignation(d);
                setAdding(true);
                setResets((n) => n + 1);
              }}
              choices={canAddDesignation && department ? [...designationChoices, { value: ADD_NEW, label: "Add new" }] : designationChoices}
            />
            {adding && department ? (
              <AddDesignation
                departmentId={department}
                onCancel={() => setAdding(false)}
                onAdded={(id, name) => {
                  setAdded((list) => [...list, { id, name, department_id: department }]);
                  setDesignation(id);
                  setAdding(false);
                  setResets((n) => n + 1);
                }}
              />
            ) : null}
          </div>
          {/* No default: the type decides tax and contributions, so it's always chosen (PAY-14). */}
          <SelectField
            label="Employment type"
            name="employmentType"
            defaultValue={v.employmentType ?? ""}
            placeholder="Choose a type"
            choices={Object.entries(EMPLOYMENT_TYPE_LABEL).map(([value, label]) => ({ value, label }))}
          />
          <DateField label="Hire date" name="hireDate" today={today} defaultValue={v.hireDate} required />
          {/* Adding: always Active (REC-5), set by the server. */}
          {bySection ? (
            <SelectField
              label="Status"
              name="status"
              defaultValue={status}
              onChange={setStatus}
              choices={[{ value: "active", label: "Active" }, { value: "on_leave", label: "On leave" }, { value: "separated", label: "Separated" }]}
            />
          ) : null}
          {bySection && status === "separated" ? (
            <>
              <SelectField
                label="Reason"
                name="separationReason"
                defaultValue={v.separationReason ?? ""}
                placeholder="Choose a reason"
                choices={Object.entries(SEPARATION_REASON_LABEL).map(([value, label]) => ({ value, label }))}
              />
              <DateField label="Last day of work" name="separatedOn" today={today} defaultValue={v.separatedOn} required />
            </>
          ) : null}
        </Section>

        <Section
          title="Government ID numbers"
          narrow
          hint="Type them with or without dashes."
          edit={section("government", ["sssNo", "philhealthNo", "pagibigNo", "tin", "rdoCode"])}
          actions={
            <button type="button" onClick={() => setShowIds((s) => !s)} aria-pressed={showIds} aria-label={showIds ? "Hide government ID numbers" : "Show government ID numbers"} className={`w-8 px-0! ${btnSecondary}`}>
              {showIds ? <VisibilityOff width={16} height={16} aria-hidden="true" /> : <Visibility width={16} height={16} aria-hidden="true" />}
            </button>
          }
          view={
            <>
              <Item label="SSS number" mono>{govId(v.sssNo)}</Item>
              <Item label="PhilHealth number" mono>{govId(v.philhealthNo)}</Item>
              <Item label="Pag-IBIG MID number" mono>{govId(v.pagibigNo)}</Item>
              <Item label="TIN" mono>{govId(v.tin)}</Item>
              <Item label="RDO code" mono>{v.rdoCode}</Item>
            </>
          }
        >
          <Field label="SSS number" name="sssNo" placeholder="34-1234567-8" inputMode="numeric" defaultValue={v.sssNo} />
          <Field label="PhilHealth number" name="philhealthNo" placeholder="12-345678901-2" inputMode="numeric" defaultValue={v.philhealthNo} />
          <Field label="Pag-IBIG MID number" name="pagibigNo" placeholder="1234-5678-9012" inputMode="numeric" defaultValue={v.pagibigNo} />
          <Field label="TIN" name="tin" placeholder="123-456-789-000" inputMode="numeric" defaultValue={v.tin} />
          <Field label="RDO code" name="rdoCode" placeholder="046" inputMode="numeric" maxLength={3} defaultValue={v.rdoCode} />
        </Section>

      </fieldset>

      <div className={withRate ? `${card} min-w-0 px-5 py-5` : "contents"}>
      {withRate ? (
        <Section title="Daily rate" hint="You can add or change a rate later." stacked>
          <Field label="Daily rate (₱)" name="dailyRate" required placeholder="650.00" inputMode="decimal" defaultValue={v.dailyRate} />
          <DateField label="Starting on" name="rateFrom" today={today} defaultValue={v.rateFrom} required />
        </Section>
      ) : null}

      {result.error && !bySection ? (
        <p role="alert" className="mt-5 rounded-md bg-danger-bg px-3 py-2.5 text-sm text-danger">{result.error}</p>
      ) : null}
      {result.ok && !bySection ? (
        <p role="status" className="mt-5 rounded-md bg-mist px-3 py-2.5 text-sm text-ink">{result.ok}</p>
      ) : null}

      {readOnly || bySection ? null : (
        <button type="submit" disabled={pending} className={`mt-5 ${btnPrimary}`}>
          {pending ? "Saving…" : submitLabel}
        </button>
      )}
      </div>
    </form>
    </FieldContext>
  );
}

const ADD_NEW = "add-new";

// "Add new" in Job designation (REC-5). It isn't a form of its own (forms can't
// nest), and its input has no name, so the employee form never sends it.
function AddDesignation({ departmentId, onAdded, onCancel }: { departmentId: string; onAdded: (id: string, name: string) => void; onCancel: () => void }) {
  const { prefix } = use(FieldContext);
  const id = `${prefix}-newDesignation`;
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const save = () =>
    !pending && startTransition(async () => {
      const result = await addDesignation(departmentId, name);
      if (result.id && result.name) onAdded(result.id, result.name);
      else setError(result.error ?? "Couldn't add job designations. Try again.");
    });
  return (
    <div className="mt-2">
      <label htmlFor={id} className="sr-only">New job designation</label>
      <div className="flex gap-2">
        <input
          id={id}
          autoFocus
          value={name}
          maxLength={80}
          placeholder="New job designation"
          onChange={(e) => setName(e.target.value)}
          // Enter adds the designation instead of saving the employee.
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              save();
            } else if (e.key === "Escape") onCancel();
          }}
          className={`min-w-0 ${input}`}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : undefined}
        />
        <button type="button" onClick={save} disabled={pending} className={`h-12 shrink-0 ${btnPrimary}`}>
          {pending ? "Adding…" : "Add"}
        </button>
        <button type="button" onClick={onCancel} className={`h-12 shrink-0 ${btnSecondary}`}>Cancel</button>
      </div>
      {error ? <FieldError id={`${id}-error`}>{error}</FieldError> : null}
    </div>
  );
}

// Lets each field build its id from the form's prefix and find its error.
const FieldContext = createContext<{ prefix: string; errors: Record<string, string> }>({ prefix: "", errors: {} });

const labelClass = "mb-1.5 block text-sm font-medium text-ink";

const labelOf = (labels: Record<string, string>, key?: string) => (key ? labels[key] : undefined);

export type SectionEdit = { key: string; open: boolean; onEdit?: () => void; onCancel: () => void; pending: boolean; error?: string; ok?: string; /** The button's word; Edit by default. */ label?: string };

// With `edit`, the section shows `view` and an Edit button until it's opened.
// Closed fields stay in the form, hidden, so a save always sends every field.
// `boxed` is the Employer page's look: its own card, one-line rows in `view`, the hint always shown.
export function Section({
  title, hint, stacked, wide, narrow, boxed, id, edit, view, actions, children,
}: { title: string; hint?: string; stacked?: boolean; wide?: boolean; narrow?: boolean; boxed?: boolean; id?: string; edit?: SectionEdit; view?: React.ReactNode; actions?: React.ReactNode; children: React.ReactNode }) {
  const open = !edit || edit.open;
  // The employee page: three columns from 1024px (two for Government ID numbers) and tighter spacing.
  const grid = `grid sm:grid-cols-2 ${stacked ? "xl:grid-cols-1" : ""} ${wide || (edit && !narrow) ? "lg:grid-cols-3" : ""}`;
  return (
    <div
      id={id}
      className={
        boxed
          ? `${card} scroll-mt-6 px-5 pt-4 ${open ? "pb-4" : "pb-2.5"}`
          : `border-b border-rule last-of-type:border-0 last-of-type:pb-0 ${edit ? "pb-4 not-first:pt-4" : "pb-5 not-first:pt-5"}`
      }
    >
      <div className={`flex min-h-8 gap-2 ${boxed ? "items-start" : "items-center"}`}>
        <div className="flex-1">
          <h2 className={boxed ? "text-lg font-semibold text-ink" : "text-base font-bold text-ink"}>{title}</h2>
          {hint && boxed ? <p className="mt-0.5 text-sm text-slate">{hint}</p> : null}
        </div>
        {open ? null : actions}
        {edit?.onEdit && !open ? (
          // The attendance sheet's Edit, text only.
          <button type="button" onClick={edit.onEdit} aria-label={`${edit.label ?? "Edit"} ${title}`} className={`${btnRow} text-link! hover:bg-tag-bg/50!`}>
            {edit.label ?? "Edit"}
          </button>
        ) : boxed && edit?.open ? (
          <span className="pt-1.5 text-xs text-slate">Editing</span>
        ) : null}
      </div>
      {hint && open && !boxed ? <p className="mt-0.5 text-sm text-ink">{hint}</p> : null}
      {open ? null : boxed ? <dl className="mt-2.5">{view}</dl> : <dl className={`mt-3 gap-x-4 gap-y-4 ${grid}`}>{view}</dl>}
      <div data-edit={edit?.key} hidden={!open} className={`gap-4 ${grid} ${boxed ? "mt-2.5 border-t border-rule pt-4" : "mt-4"}`}>{children}</div>
      {edit?.open ? (
        <>
          {edit.error ? <p role="alert" className="mt-4 rounded-md bg-danger-bg px-3 py-2.5 text-sm text-danger">{edit.error}</p> : null}
          <div className="mt-4 flex justify-end gap-2">
            <button type="button" onClick={edit.onCancel} className={btnOutline}>Cancel</button>
            <button type="submit" disabled={edit.pending} className={btnPrimary}>{edit.pending ? "Saving…" : "Save changes"}</button>
          </div>
        </>
      ) : edit?.ok ? (
        <p role="status" className="mt-3 text-sm text-slate">{edit.ok}</p>
      ) : null}
    </div>
  );
}

// One saved value in a closed section; an empty one reads "Not set".
export function Item({ label, mono, span, children }: { label: string; mono?: boolean; span?: boolean; children?: React.ReactNode }) {
  return (
    <div className={`min-w-0 ${span ? "lg:col-span-2" : ""}`}>
      <dt className="text-xs text-slate">{label}</dt>
      <dd className={`mt-1 text-sm font-medium break-words text-ink ${mono ? "tabular-nums" : ""}`}>
        {children || <span className="font-normal text-slate">Not set</span>}
      </dd>
    </div>
  );
}

function Field({
  label,
  name,
  span,
  ...props
}: { label: string; name: string; span?: boolean } & React.InputHTMLAttributes<HTMLInputElement>) {
  const { prefix, errors } = use(FieldContext);
  const id = `${prefix}-${name}`;
  const error = errors[name];
  return (
    <div className={span ? "lg:col-span-2" : undefined}>
      <label htmlFor={id} className={labelClass}>
        {label}
        {props.required ? null : <span className="font-normal text-slate"> (optional)</span>}
      </label>
      <input
        id={id}
        name={name}
        className={input}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : undefined}
        {...props}
      />
      {error ? <FieldError id={`${id}-error`}>{error}</FieldError> : null}
    </div>
  );
}

// The shared dropdown (ChoiceField), with the label and error of the other fields.
function SelectField({
  label, name, choices, defaultValue, placeholder, onChange, disabled,
}: { label: string; name: string; choices: Choice[]; defaultValue: string; placeholder?: string; onChange?: (value: string) => void; disabled?: boolean }) {
  const { prefix, errors } = use(FieldContext);
  const id = `${prefix}-${name}`;
  const error = errors[name];
  return (
    <div>
      <label htmlFor={id} className={labelClass}>{label}</label>
      <ChoiceField
        id={id}
        name={name}
        label={label}
        choices={choices}
        defaultValue={defaultValue}
        placeholder={placeholder}
        onChange={onChange}
        disabled={disabled}
        flag={Boolean(error)}
        describedBy={error ? `${id}-error` : undefined}
        // The same height and text size as the form's inputs and calendar button.
        className="h-12! text-sm!"
      />
      {error ? <FieldError id={`${id}-error`}>{error}</FieldError> : null}
    </div>
  );
}

// The shared calendar (DatePicker), like every other date in the app.
function DateField({
  label, name, today, defaultValue, required, pickYear,
}: { label: string; name: string; today: string; defaultValue?: string; required?: boolean; pickYear?: boolean }) {
  const { prefix, errors } = use(FieldContext);
  const id = `${prefix}-${name}`;
  const error = errors[name];
  return (
    <div>
      <label htmlFor={id} className={labelClass}>
        {label}
        {required ? null : <span className="font-normal text-slate"> (optional)</span>}
      </label>
      <DatePicker
        id={id}
        name={name}
        today={today}
        defaultValue={defaultValue}
        pickYear={pickYear}
        invalid={Boolean(error)}
        describedBy={error ? `${id}-error` : undefined}
      />
      {error ? <FieldError id={`${id}-error`}>{error}</FieldError> : null}
    </div>
  );
}
