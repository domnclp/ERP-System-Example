import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { Add, Archive, Domain, MoreHoriz, VerifiedUser } from "@material-symbols-svg/react/w300";
import { EmptyState, PageHeader } from "@/components/page-header";
import { DataTable, type Column, type Row } from "@/components/data-table";
import { Menu } from "@/components/menu";
import { btnPrimary, card, menuItem } from "@/components/ui";
import { getCurrentAdmin } from "@/lib/auth";
import { fullName } from "@/lib/names";
import { todayInManila } from "@/lib/dates";
import { EMPLOYEE_STATUS_ORDER, EMPLOYEE_STATUS_PILLS, EMPLOYMENT_TYPE_COLOUR, EMPLOYMENT_TYPE_LABEL } from "@/lib/labels";
import { rateOn } from "@/lib/rates";
import { createClient } from "@/lib/supabase/server";
import { loadRates } from "./data";
import { EmployeeBand } from "./employee-band";

export const metadata: Metadata = {
  title: "Employees · Example ERP",
};

export default function EmployeesPage() {
  return (
    <Suspense
      fallback={
        <>
          <PageHeader title="Employees" sub="Loading employees…" />
          <div className={`${card} h-64`} />
        </>
      }
    >
      <EmployeeTable />
    </Suspense>
  );
}

async function EmployeeTable() {
  const me = await getCurrentAdmin();
  const seePay = me.can("payroll", "view");
  const supabase = await createClient();
  const [{ data, error }, rates] = await Promise.all([
    supabase
      .from("employees")
      .select("id, employee_no, first_name, middle_name, last_name, name_extension, ...job_designations(job_designation:name), hire_date, status, employment_type, department_id, departments(name, colour)")
      .is("archived_at", null)
      .order("last_name")
      .order("first_name")
      .order("id"),
    seePay ? loadRates() : null,
  ]);

  const actions = (
    <>
      <Menu label="Menu" icon={<MoreHoriz width={16} height={16} aria-hidden="true" />}>
        <Link href="/employees/departments" className={menuItem}>
          <Domain width={16} height={16} aria-hidden="true" className="text-slate" />
          Departments
        </Link>
        <Link href="/employees/archived" className={menuItem}>
          <Archive width={16} height={16} aria-hidden="true" className="text-slate" />
          Archived employees
        </Link>
        <hr className="my-1 border-rule" />
        <Link href="/employees/privacy-notice" className={menuItem}>
          <VerifiedUser width={16} height={16} aria-hidden="true" className="text-slate" />
          Privacy notice
        </Link>
      </Menu>
      {me.can("employees", "create") ? (
        <Link href="/employees/new" className={btnPrimary}>
          <Add width={16} height={16} aria-hidden="true" />
          Add employee
        </Link>
      ) : null}
    </>
  );

  if (error) {
    return (
      <>
        <PageHeader title="Employees" />
        <EmptyState title="Couldn't load employees">Refresh the page to try again.</EmptyState>
      </>
    );
  }

  const employees = [...data].sort((a, b) => EMPLOYEE_STATUS_ORDER[a.status] - EMPLOYEE_STATUS_ORDER[b.status]);
  const count = (status: keyof typeof EMPLOYEE_STATUS_ORDER) => employees.filter((e) => e.status === status).length;
  if (!employees.length) {
    return (
      <>
        <PageHeader title="Employees" actions={actions} />
        <EmptyState title="No employees yet">Add your first employee to get started.</EmptyState>
      </>
    );
  }

  // People on the payroll (not separated) per department, in name order.
  const counts = new Map<string | null, { name: string; colour: string; count: number }>();
  for (const e of employees) {
    if (e.status === "separated") continue;
    const key = e.departments?.name ?? null;
    const department = counts.get(key);
    if (department) department.count++;
    else counts.set(key, { name: key ?? "Unassigned", colour: e.departments ? `var(--chart-${e.departments.colour})` : "var(--line-strong)", count: 1 });
  }
  const byDepartment = [...counts].sort(([a], [b]) => a === null ? 1 : b === null ? -1 : a.localeCompare(b));
  const onPayroll = employees.length - count("separated");

  const today = todayInManila();
  const rateFor = (e: (typeof employees)[number]) =>
    (rates ? rateOn(today, rates.get(e.id) ?? []) : null);

  const columns: Column[] = [
    { key: "name", label: "Employee", kind: "employee", link: "href", muted: "inactive", colour: "colour", status: "status" },
    { key: "no", label: "Employee no.", hide: "lg" },
    { key: "job", label: "Job designation", filter: true, filterAll: "All job designations" },
    { key: "department", label: "Department", kind: "department", colour: "colour", filter: true, filterAll: "All departments" },
    { key: "type", label: "Employment type", kind: "department", colour: "typeColour", filter: true, filterAll: "All employment types" },
    { key: "status", label: "Status", kind: "pill", filter: true, filterOnly: true, filterAll: "All statuses", pills: EMPLOYEE_STATUS_PILLS },
    { key: "hired", label: "Hired", kind: "date", hide: "md" },
    ...(seePay ? [{ key: "rate", label: "Daily rate", kind: "money", align: "right" } satisfies Column] : []),
  ];
  const rows: Row[] = employees.map((e) => {
    const rate = rateFor(e);
    return {
      id: e.id,
      href: `/employees/${e.id}`,
      name: fullName({ ...e, middle_name: e.middle_name && `${e.middle_name.charAt(0)}.` }),
      no: e.employee_no,
      inactive: e.status !== "active",
      job: e.job_designation,
      department: e.departments?.name ?? null,
      colour: e.departments?.colour ?? null,
      type: EMPLOYMENT_TYPE_LABEL[e.employment_type],
      typeColour: EMPLOYMENT_TYPE_COLOUR[e.employment_type],
      status: e.status,
      hired: e.hire_date,
      rate: rate ? rate.dailyRate.toFixed(2) : null,
    };
  });

  return (
    <>
      <PageHeader title="Employees" actions={actions} />
      <EmployeeBand
        onPayroll={onPayroll}
        departments={byDepartment.map(([key, department]) => ({ ...department, key: key === null ? "unassigned" : `department:${key}` }))}
      />
      <DataTable
        columns={columns}
        rows={rows}
        rowKey="id"
        searchKeys={["name", "no", "job", "department"]}
        searchLabel="Search name, number, job"
        noun={["employee", "employees"]}
        caption="Employees"
        view="All employees"
      />
    </>
  );
}
