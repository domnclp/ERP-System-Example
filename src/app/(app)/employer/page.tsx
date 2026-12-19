import { Suspense } from "react";
import type { Metadata } from "next";
import { EmptyState, PageHeader } from "@/components/page-header";
import { card } from "@/components/ui";
import { getCurrentAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { EmployerForm } from "./employer-form";

export const metadata: Metadata = {
  title: "Employer · Example ERP",
};

export default function EmployerPage() {
  return (
    <div className="max-w-5xl">
      <PageHeader title="Employer" sub="The business's tax details and contacts, who signs payslips and BIR 2316 forms, and the Office place." />
      <Suspense fallback={<div className={`${card} h-72`} />}>
        <Employer />
      </Suspense>
    </div>
  );
}

async function Employer() {
  const me = await getCurrentAdmin();
  // Users View or Payroll View opens it; only the Super Admin changes it (ACC-5).
  const canUsers = me.can("users", "view");
  if (!canUsers && !me.can("payroll", "view")) {
    return <EmptyState title="You don't have access to the Employer">Ask the Super Admin if you need it.</EmptyState>;
  }
  const supabase = await createClient();
  // Reading the admin list needs Users View (the Super Admin always has it);
  // anyone else only sees the current signers' names.
  const [{ data: e }, { data: signers }, { data: accounts }] = await Promise.all([
    supabase.from("employer").select("registered_name, business_name, tin, address, phone_numbers, email, zip_code, rdo_code, sss_no, philhealth_no, pagibig_no, approved_by, prepared_by, office_place_id, certificate_signer_name, certificate_signer_title").maybeSingle(),
    canUsers ? Promise.resolve({ data: null }) : supabase.rpc("payslip_signatories"),
    canUsers
      ? supabase.from("admin_accounts").select("user_id, display_name, archived_at").is("deleted_at", null).order("display_name")
      : Promise.resolve({ data: null }),
  ]);
  if (!e) return <EmptyState title="The Employer record is missing">Run the database migrations.</EmptyState>;

  // Without the admin list, the current signers are the only choices shown.
  const current = (id: string | null, kind: string) =>
    id ? [{ id, name: signers?.find((s) => s.role_name === kind)?.display_name ?? "An archived admin" }] : [];
  // Live admins, plus a saved signer who's since been archived, so saving the
  // form never clears them without anyone choosing to.
  const admins = accounts
    ? accounts
        .filter((a) => !a.archived_at || a.user_id === e.approved_by || a.user_id === e.prepared_by)
        .map((a) => ({ id: a.user_id, name: a.archived_at ? `${a.display_name} (archived)` : a.display_name }))
    : [...current(e.approved_by, "approved_by"), ...(e.prepared_by === e.approved_by ? [] : current(e.prepared_by, "prepared_by"))];

  return (
    <EmployerForm
      canEdit={me.isSuperAdmin}
      admins={admins}
      initial={{
        registeredName: e.registered_name ?? "",
        businessName: e.business_name ?? "",
        tin: e.tin ?? "",
        address: e.address ?? "",
        phoneNumbers: e.phone_numbers ?? "",
        email: e.email ?? "",
        zipCode: e.zip_code ?? "",
        rdoCode: e.rdo_code ?? "",
        sssNo: e.sss_no ?? "",
        philhealthNo: e.philhealth_no ?? "",
        pagibigNo: e.pagibig_no ?? "",
        approvedBy: e.approved_by ?? "",
        preparedBy: e.prepared_by ?? "",
        officePlace: e.office_place_id ?? "",
        signerName: e.certificate_signer_name ?? "",
        signerTitle: e.certificate_signer_title ?? "",
      }}
    />
  );
}
