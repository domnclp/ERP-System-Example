"use client";

import { useActionState, useId, useState } from "react";
import { CheckCircle, Lock, Warning } from "@material-symbols-svg/react/w300";
import { ChoiceField } from "@/components/choice-select";
import { GoogleMaps, GoogleMapsNote, PlaceField, PlaceView } from "@/components/google-place";
import { Status } from "@/components/status";
import { input } from "@/components/ui";
import type { FormResult } from "@/lib/forms";
import { Section, type SectionEdit } from "../employees/employee-form";
import { updateEmployer } from "./actions";

const label = "mb-1.5 block text-sm font-medium text-ink";
const NOBODY = "Nobody (a blank line)";

// The section index lists these; a section is Done once every field has a value.
const SECTIONS = [
  { key: "tax", title: "Tax details", fields: ["registeredName", "businessName", "tin", "address", "zipCode", "rdoCode"] },
  { key: "contacts", title: "Contacts", fields: ["phoneNumbers", "email"] },
  { key: "agency", title: "Agency numbers", fields: ["sssNo", "philhealthNo", "pagibigNo"] },
  { key: "signers", title: "Payslip signatures", fields: ["approvedBy", "preparedBy"] },
  { key: "certificate", title: "BIR 2316 signer", fields: ["signerName", "signerTitle"] },
  { key: "office", title: "Office place", fields: ["officePlace"] },
];

const NotSet = () => <Status tone="amber">Not set</Status>;

// One saved value on a line: the label left, the value right; an empty one reads "Not set".
function Row({ label, mono, children }: { label: string; mono?: boolean; children?: React.ReactNode }) {
  return (
    <div className="grid min-h-[42px] gap-x-4 gap-y-0.5 border-t border-rule py-2 text-sm sm:grid-cols-[minmax(140px,240px)_minmax(0,1fr)] sm:items-center">
      <dt className="text-slate">{label}</dt>
      <dd className={`min-w-0 break-words text-ink ${mono ? "tabular-nums" : ""}`}>{children || <NotSet />}</dd>
    </div>
  );
}

// A section index on the left, one card per section on the right; each section opens with its own Edit.
export function EmployerForm({
  initial,
  admins,
  canEdit,
}: {
  initial: Record<string, string>;
  /** Live admins to pick a signatory from; without Users View, just the current signers. */
  admins: { id: string; name: string }[];
  canEdit: boolean;
}) {
  const [editing, setEditing] = useState<string | null>(null);
  const [last, setLast] = useState<string | null>(null);
  const [result, action, pending] = useActionState<FormResult, FormData>(async (prev, formData) => {
    const next = await updateEmployer(prev, formData);
    if (next.ok) setEditing(null);
    return next;
  }, {});
  // Cancel or opening another section drops what was typed; `round` rebuilds the fields.
  const [dropped, setDropped] = useState<number | undefined>();
  const [round, setRound] = useState(0);
  const fresh = dropped !== result.at;
  const v = fresh ? { ...initial, ...(result.values ?? {}) } : initial;
  const id = useId();

  function edit(key: string | null) {
    setDropped(result.at);
    setRound((n) => n + 1);
    setEditing(key);
    if (key) setLast(key);
  }
  const section = (key: string) => ({
    id: `employer-${key}`,
    title: SECTIONS.find((s) => s.key === key)!.title,
    boxed: true,
    edit: {
      key,
      open: editing === key,
      onEdit: canEdit ? () => edit(key) : undefined,
      onCancel: () => edit(null),
      pending,
      error: fresh && editing === key ? result.error : undefined,
      ok: fresh && last === key ? result.ok : undefined,
      label: key === "office" && !initial.officePlace ? "Set" : undefined,
    } satisfies SectionEdit,
  });
  const field = (name: string, text: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}, span = false) => (
    <div className={span ? "lg:col-span-2" : undefined}>
      <label htmlFor={`${id}-${name}`} className={label}>{text}</label>
      <input id={`${id}-${name}`} name={name} defaultValue={v[name]} className={input} {...props} />
    </div>
  );
  const choices = [{ value: "", label: NOBODY }, ...admins.map((a) => ({ value: a.id, label: a.name }))];
  const signer = (name: "approvedBy" | "preparedBy", text: string) => (
    <div>
      <label htmlFor={`${id}-${name}`} className={label}>{text}</label>
      {/* The same height and text size as the form's inputs. */}
      <ChoiceField id={`${id}-${name}`} name={name} label={text} choices={choices} defaultValue={v[name]} className="h-12! text-sm!" />
    </div>
  );
  const signerName = (name: string) => (v[name] ? admins.find((a) => a.id === v[name])?.name : NOBODY);

  return (
    <GoogleMaps>
      {initial.officePlace ? null : (
        // ITIN-8: without the Office place, new itineraries have no start or end.
        <p role="status" className="mb-6 flex flex-wrap items-start gap-x-3.5 gap-y-1 rounded-md bg-notice-bg px-3 py-2.5 text-sm text-notice-ink">
          <span className="flex flex-[1_1_320px] items-start gap-2">
            <Warning width={16} height={16} aria-hidden="true" className="mt-0.5 shrink-0" />
            The Office place is not set. New itineraries have no start or end until you set it.
          </span>
          {canEdit ? (
            <a href="#employer-office" className="font-medium text-link hover:text-link-hover hover:underline">Set the Office place</a>
          ) : (
            <span>Ask the Super Admin to set it.</span>
          )}
        </p>
      )}
      <div className="grid gap-7 md:grid-cols-[230px_minmax(0,1fr)] md:items-start">
        <aside className="flex flex-col gap-4">
          <nav aria-label="Employer sections" className="flex flex-col gap-0.5">
            <p className="px-3 pb-1.5 text-xs text-slate">On this page</p>
            {SECTIONS.map((s) => (
              <a
                key={s.key}
                href={`#employer-${s.key}`}
                aria-current={editing === s.key ? "true" : undefined}
                className={`flex h-10 items-center justify-between gap-2 rounded-md px-3 text-sm text-ink hover:bg-active ${editing === s.key ? "bg-active" : ""}`}
              >
                {s.title}
                {s.fields.every((f) => initial[f]) ? <Status tone="green" icon={CheckCircle}>Done</Status> : <NotSet />}
              </a>
            ))}
          </nav>
          <p className="flex gap-2 border-t border-hairline px-3 pt-3.5 text-sm text-slate">
            <Lock width={16} height={16} aria-hidden="true" className="mt-0.5 shrink-0" />
            Only the Super Admin changes it.
          </p>
        </aside>
        <form key={`${result.at ?? "initial"}:${round}`} action={action} className="flex min-w-0 flex-col gap-5">
          <Section
            {...section("tax")}
            view={
              <>
                <Row label="Registered name">{v.registeredName}</Row>
                <Row label="Business name">{v.businessName}</Row>
                <Row label="TIN" mono>{v.tin}</Row>
                <Row label="Registered address">{v.address}</Row>
                <Row label="ZIP code" mono>{v.zipCode}</Row>
                <Row label="RDO code" mono>{v.rdoCode}</Row>
              </>
            }
          >
            {field("registeredName", "Registered name", { placeholder: "As on the BIR registration" })}
            {field("businessName", "Business name", { placeholder: "Example ERP" })}
            {field("tin", "TIN", { inputMode: "numeric", placeholder: "123-456-789-000" })}
            {field("address", "Registered address", {}, true)}
            {field("zipCode", "ZIP code", { inputMode: "numeric", maxLength: 4 })}
            {field("rdoCode", "RDO code", { inputMode: "numeric", maxLength: 3 })}
          </Section>
          <Section
            {...section("contacts")}
            hint="Printed on the letterhead of each certificate of employment."
            narrow
            view={
              <>
                <Row label="Phone numbers" mono>{v.phoneNumbers}</Row>
                <Row label="Email">{v.email}</Row>
              </>
            }
          >
            {field("phoneNumbers", "Phone numbers", { maxLength: 100, placeholder: "(02) 8123 4567 / 0917 123 4567" })}
            {field("email", "Email", { type: "email", maxLength: 254 })}
          </Section>
          <Section
            {...section("agency")}
            view={
              <>
                <Row label="SSS employer number" mono>{v.sssNo}</Row>
                <Row label="PhilHealth employer number" mono>{v.philhealthNo}</Row>
                <Row label="Pag-IBIG employer ID" mono>{v.pagibigNo}</Row>
              </>
            }
          >
            {field("sssNo", "SSS employer number", { inputMode: "numeric" })}
            {field("philhealthNo", "PhilHealth employer number", { inputMode: "numeric" })}
            {field("pagibigNo", "Pag-IBIG employer ID", { inputMode: "numeric" })}
          </Section>
          <Section
            {...section("signers")}
            hint="Signing gives no access; roles still decide that."
            narrow
            view={
              <>
                <Row label="Approved by (Proprietress)">{signerName("approvedBy")}</Row>
                <Row label="Prepared by (Payroll Administrator)">{signerName("preparedBy")}</Row>
              </>
            }
          >
            {signer("approvedBy", "Approved by (Proprietress)")}
            {signer("preparedBy", "Prepared by (Payroll Administrator)")}
          </Section>
          <Section
            {...section("certificate")}
            hint="Printed under the employer's signature line on each Certificate of Compensation (BIR 2316). They still sign by hand."
            narrow
            view={
              <>
                <Row label="Name">{v.signerName}</Row>
                <Row label="Title">{v.signerTitle}</Row>
              </>
            }
          >
            {field("signerName", "Name", { maxLength: 100, placeholder: "As they sign" })}
            {field("signerTitle", "Title", { maxLength: 100, placeholder: "Proprietress" })}
          </Section>
          <Section
            {...section("office")}
            hint="Each new itinerary starts and ends here."
            narrow
            view={
              <Row label="Google place">
                {v.officePlace ? (
                  <>
                    <GoogleMapsNote />
                    <PlaceView placeId={v.officePlace} />
                  </>
                ) : null}
              </Row>
            }
          >
            <div className="grid gap-1.5 sm:col-span-2">
              <GoogleMapsNote />
              <PlaceField id={`${id}-officePlace`} name="officePlace" label="Office place" defaultValue={v.officePlace} />
            </div>
          </Section>
        </form>
      </div>
    </GoogleMaps>
  );
}
