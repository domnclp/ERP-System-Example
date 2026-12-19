"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentAdmin } from "@/lib/auth";
import { explainDbError, isId, typedValues, type FormResult } from "@/lib/forms";
import { normalizeGovId, RDO_CODE, ZIP_CODE } from "@/lib/gov-ids";
import { isPlaceId } from "@/lib/itinerary";
import { createClient } from "@/lib/supabase/server";

// Database checks this action can hit, in words an admin can act on.
const KNOWN_ERRORS = {
  employer_tin_check: "Enter the TIN as 123-456-789 or 123-456-789-000.",
  employer_zip_code_check: ZIP_CODE.error,
  employer_rdo_code_check: RDO_CODE.error,
  employer_registered_name_check: "The registered name can be at most 150 characters.",
  employer_business_name_check: "The business name can be at most 150 characters.",
  employer_address_check: "The address can be at most 300 characters.",
  employer_phone_numbers_check: "The phone numbers can be at most 100 characters.",
  employer_email_check: "Enter the email as name@example.com.",
  employer_sss_no_check: "Enter the SSS employer number as digits and dashes.",
  employer_philhealth_no_check: "Enter the PhilHealth employer number as digits and dashes.",
  employer_pagibig_no_check: "Enter the Pag-IBIG employer ID as digits and dashes.",
  employer_office_place_id: "Pick the Office place again from Google Maps.",
  employer_certificate_signer_name_check: "The BIR 2316 signer's name can be at most 100 characters.",
  employer_certificate_signer_title_check: "The BIR 2316 signer's title can be at most 100 characters.",
};

const FIELDS = ["registeredName", "businessName", "tin", "address", "phoneNumbers", "email", "zipCode", "rdoCode", "sssNo", "philhealthNo", "pagibigNo", "approvedBy", "preparedBy", "officePlace", "signerName", "signerTitle"];
const text = (max: number, label: string) =>
  z.string().trim().max(max, `${label} can be at most ${max} characters.`).transform((v) => v || null);
// The agencies print these in different shapes, so any digits with dashes (PAY-10).
const agencyNo = (label: string) =>
  z.string().trim().refine((v) => !v || /^\d[\d-]{0,18}\d$/.test(v), `Enter the ${label} as digits and dashes.`).transform((v) => v || null);
const signatory = z.string().refine((v) => !v || isId(v), "Choose an admin from the list.").transform((v) => v || null);

const EmployerInput = z.object({
  registeredName: text(150, "The registered name"),
  businessName: text(150, "The business name"),
  address: text(300, "The address"),
  // PAY-25: printed on the certificate of employment's letterhead.
  phoneNumbers: text(100, "The phone numbers"),
  email: z.string().trim().refine((v) => !v || (v.length <= 254 && z.regexes.email.test(v)), "Enter the email as name@example.com.").transform((v) => v || null),
  zipCode: z.string().trim().refine((v) => !v || ZIP_CODE.pattern.test(v), ZIP_CODE.error).transform((v) => v || null),
  rdoCode: z.string().trim().refine((v) => !v || RDO_CODE.pattern.test(v), RDO_CODE.error).transform((v) => v || null),
  sssNo: agencyNo("SSS employer number"),
  philhealthNo: agencyNo("PhilHealth employer number"),
  pagibigNo: agencyNo("Pag-IBIG employer ID"),
  approvedBy: signatory,
  preparedBy: signatory,
  // ITIN-8. A Google place ID only, never a name or an address.
  officePlace: z.string().refine((v) => !v || isPlaceId(v), "Pick the Office place again from Google Maps.").transform((v) => v || null),
  // PAY-21: printed under the employer's signature on each BIR 2316.
  signerName: text(100, "The BIR 2316 signer's name"),
  signerTitle: text(100, "The BIR 2316 signer's title"),
});

// The Employer's tax details and payslip signatories (employer spec). Only the
// Super Admin can change them; the database refuses anyone else too.
export async function updateEmployer(_prev: FormResult, formData: FormData): Promise<FormResult> {
  const typed = typedValues(formData, FIELDS);
  if (!(await getCurrentAdmin()).isSuperAdmin) return { error: "Only the Super Admin can change the Employer.", values: typed, at: Date.now() };
  const parsed = EmployerInput.safeParse(typed);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message, values: typed, at: Date.now() };
  const tin = normalizeGovId("tin", typed.tin ?? "");
  if ("error" in tin) return { error: tin.error, values: typed, at: Date.now() };

  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const d = parsed.data;
  const { data, error } = await supabase
    .from("employer")
    .update({
      registered_name: d.registeredName,
      business_name: d.businessName,
      tin: tin.value,
      address: d.address,
      phone_numbers: d.phoneNumbers,
      email: d.email,
      zip_code: d.zipCode,
      rdo_code: d.rdoCode,
      sss_no: d.sssNo,
      philhealth_no: d.philhealthNo,
      pagibig_no: d.pagibigNo,
      approved_by: d.approvedBy,
      prepared_by: d.preparedBy,
      office_place_id: d.officePlace,
      certificate_signer_name: d.signerName,
      certificate_signer_title: d.signerTitle,
      updated_by: claims?.claims.sub ?? null,
    })
    .eq("id", true)
    .select("id");
  if (error || !data?.length) {
    return { error: error ? explainDbError(error, "change the Employer", KNOWN_ERRORS) : "Only the Super Admin can change the Employer.", values: typed, at: Date.now() };
  }
  revalidatePath("/employer");
  revalidatePath("/payroll", "layout");
  revalidatePath("/itinerary", "layout");
  return { ok: "Employer saved.", at: Date.now() };
}
