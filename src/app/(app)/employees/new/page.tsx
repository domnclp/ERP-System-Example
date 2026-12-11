import { Suspense } from "react";
import type { Metadata } from "next";
import { BackLink } from "@/components/back-link";
import { EmptyState, PageHeader } from "@/components/page-header";
import { card } from "@/components/ui";
import { getCurrentAdmin } from "@/lib/auth";
import { todayInManila } from "@/lib/dates";
import { createEmployee } from "../actions";
import { loadDepartments, loadDesignations } from "../data";
import { EmployeeForm } from "../employee-form";

export const metadata: Metadata = {
  title: "Add employee · Acme Enterprises",
};

export default function NewEmployeePage() {
  return (
    <>
      <BackLink href="/employees">Employees</BackLink>
      <PageHeader title="Add employee" sub="They're included in payroll from their hire date." />
      <Suspense fallback={<div className={`${card} h-96`} />}>
        <NewEmployee />
      </Suspense>
    </>
  );
}

async function NewEmployee() {
  const me = await getCurrentAdmin();
  if (!me.can("employees", "create")) {
    return <EmptyState title="You can't add employees">Ask the Super Admin for the Employees Create permission.</EmptyState>;
  }

  const [departments, designations] = await Promise.all([loadDepartments(), loadDesignations()]);

  return (
    <EmployeeForm
      today={todayInManila()}
      action={createEmployee}
      departments={departments}
      designations={designations}
      submitLabel="Add employee"
      withRate={me.can("payroll", "edit")}
      canAddDesignation
      initial={{
        status: "active",
        rateFrom: todayInManila(),
      }}
    />
  );
}
