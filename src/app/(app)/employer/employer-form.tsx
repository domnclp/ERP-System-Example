"use client";

import { useActionState, useId, useState } from "react";
import { GoogleMaps, GoogleMapsNote, PlaceField, PlaceView } from "@/components/google-place";
import { card, input } from "@/components/ui";
import type { FormResult } from "@/lib/forms";
import { Item, Section, type SectionEdit } from "../employees/employee-form";
import { updateEmployer } from "./actions";

const label = "mb-1.5 block text-sm font-medium text-ink";

// Like the employee details card: each section shows its values and opens with its own Edit.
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
  const section = (key: string): SectionEdit => ({
    key,
    open: editing === key,
    onEdit: canEdit ? () => edit(key) : undefined,
    onCancel: () => edit(null),
    pending,
    error: fresh && editing === key ? result.error : undefined,
    ok: fresh && last === key ? result.ok : undefined,
  });
  const field = (name: string, text: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}, span = false) => (
    <div className={span ? "lg:col-span-2" : undefined}>
      <label htmlFor={`${id}-${name}`} className={label}>{text}</label>
      <input id={`${id}-${name}`} name={name} defaultValue={v[name]} className={input} {...props} />
    </div>
  );
  const signer = (name: "approvedBy" | "preparedBy", text: string) => (
    <div>
      <label htmlFor={`${id}-${name}`} className={label}>{text}</label>
      <select id={`${id}-${name}`} name={name} defaultValue={v[name]} className={input}>
        <option value="">Nobody (a blank line)</option>
        {admins.map((a) => (
          <option key={a.id} value={a.id}>{a.name}</option>
        ))}
      </select>
    </div>
  );
  const signerName = (name: string) => (v[name] ? admins.find((a) => a.id === v[name])?.name : "Nobody (a blank line)");

  return (
    <GoogleMaps>
    <form key={`${result.at ?? "initial"}:${round}`} action={action} className={`${card} px-5 py-5`}>
      <Section
        title="Tax details"
        edit={section("tax")}
        view={
          <>
            <Item label="Registered name">{v.registeredName}</Item>
            <Item label="Business name">{v.businessName}</Item>
            <Item label="TIN" mono>{v.tin}</Item>
            <Item label="Registered address" span>{v.address}</Item>
            <Item label="ZIP code" mono>{v.zipCode}</Item>
            <Item label="RDO code" mono>{v.rdoCode}</Item>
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
        title="Agency numbers"
        edit={section("agency")}
        view={
          <>
            <Item label="SSS employer number" mono>{v.sssNo}</Item>
            <Item label="PhilHealth employer number" mono>{v.philhealthNo}</Item>
            <Item label="Pag-IBIG employer ID" mono>{v.pagibigNo}</Item>
          </>
        }
      >
        {field("sssNo", "SSS employer number", { inputMode: "numeric" })}
        {field("philhealthNo", "PhilHealth employer number", { inputMode: "numeric" })}
        {field("pagibigNo", "Pag-IBIG employer ID", { inputMode: "numeric" })}
      </Section>
      <Section
        title="Payslip signatures"
        hint="Signing gives no access; roles still decide that."
        narrow
        edit={section("signers")}
        view={
          <>
            <Item label="Approved by (Proprietress)">{signerName("approvedBy")}</Item>
            <Item label="Prepared by (Payroll Administrator)">{signerName("preparedBy")}</Item>
          </>
        }
      >
        {signer("approvedBy", "Approved by (Proprietress)")}
        {signer("preparedBy", "Prepared by (Payroll Administrator)")}
      </Section>
      <Section
        title="BIR 2316 signer"
        hint="Printed under the employer's signature line on each Certificate of Compensation (BIR 2316). They still sign by hand."
        narrow
        edit={section("certificate")}
        view={
          <>
            <Item label="Name">{v.signerName}</Item>
            <Item label="Title">{v.signerTitle}</Item>
          </>
        }
      >
        {field("signerName", "Name", { maxLength: 100, placeholder: "As they sign" })}
        {field("signerTitle", "Title", { maxLength: 100, placeholder: "Proprietress" })}
      </Section>
      <Section
        title="Office place"
        hint="Each new itinerary starts and ends here."
        narrow
        edit={section("office")}
        view={
          <div className="min-w-0 sm:col-span-2">
            <dt className="text-xs text-slate">Google place</dt>
            <dd className="mt-1">
              <GoogleMapsNote />
              {v.officePlace ? <PlaceView placeId={v.officePlace} /> : <span className="text-sm text-slate">Not set</span>}
            </dd>
          </div>
        }
      >
        <div className="grid gap-1.5 sm:col-span-2">
          <GoogleMapsNote />
          <PlaceField id={`${id}-officePlace`} name="officePlace" label="Office place" defaultValue={v.officePlace} />
        </div>
      </Section>
    </form>
    </GoogleMaps>
  );
}
