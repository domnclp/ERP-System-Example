import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { BackLink } from "@/components/back-link";
import { EmptyState, PageHeader } from "@/components/page-header";
import { DepartmentTag } from "@/components/department-tag";
import { card, nameLink, td, th } from "@/components/ui";
import { getCurrentAdmin } from "@/lib/auth";
import { fullName, lastName } from "@/lib/names";
import { formatStampDate } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";
import { DeleteEmployeeButton, RestoreEmployeeButton } from "./restore-button";

export const metadata: Metadata = {
  title: "Archived employees · Example ERP",
};

export default function ArchivedEmployeesPage() {
  return (
    <>
      <BackLink href="/employees">Employees</BackLink>
      <PageHeader
        title="Archived employees"
        sub="Not on the employee list or in payroll. Their records and pay history are kept."
      />
      <Suspense fallback={<div className={`${card} h-40`} />}>
        <ArchivedTable />
      </Suspense>
    </>
  );
}

async function ArchivedTable() {
  const me = await getCurrentAdmin();
  if (!me.can("employees", "view")) {
    return <EmptyState title="You don't have access to Employees">Ask the Super Admin if you need it.</EmptyState>;
  }

  const supabase = await createClient();
  const { data } = await supabase
    .from("employees")
    .select("id, employee_no, first_name, last_name, name_extension, ...job_designations(job_designation:name), archived_at, departments(name, colour)")
    .not("archived_at", "is", null)
    .order("archived_at", { ascending: false });
  const archived = data ?? [];

  if (!archived.length) {
    return <EmptyState title="No archived employees">Employees you archive will show up here.</EmptyState>;
  }

  const canRestore = me.can("employees", "delete");
  return (
    <div className="relative overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="border-b border-hairline">
          <tr>
            <th scope="col" className={th}>Employee</th>
            <th scope="col" className={th}>Job designation</th>
            <th scope="col" className={th}>Department</th>
            <th scope="col" className={`${th} text-right`}>Archived</th>
            {canRestore ? <th scope="col" className={th}><span className="sr-only">Actions</span></th> : null}
          </tr>
        </thead>
        <tbody>
          {archived.map((e) => (
            <tr key={e.id} className="border-b border-rule">
              <th scope="row" className={`${td} font-normal`}>
                <Link href={`/employees/${e.id}`} className={nameLink}>
                  {fullName(e)}
                </Link>
                <span className="ml-2 text-xs text-slate tabular-nums">{e.employee_no}</span>
              </th>
              <td className={td}>{e.job_designation ?? <span className="text-slate">—</span>}</td>
              <td className={td}>
                {e.departments ? <DepartmentTag name={e.departments.name} colour={e.departments.colour} /> : <span className="text-slate">—</span>}
              </td>
              <td className={`${td} text-right text-slate tabular-nums`}>
                {e.archived_at ? formatStampDate(e.archived_at) : "—"}
              </td>
              {canRestore ? (
                <td className={`${td} text-right`}>
                  <div className="flex justify-end gap-1">
                    <RestoreEmployeeButton id={e.id} name={`${e.first_name} ${lastName(e)}`} />
                    <DeleteEmployeeButton id={e.id} name={`${e.first_name} ${lastName(e)}`} />
                  </div>
                </td>
              ) : null}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
