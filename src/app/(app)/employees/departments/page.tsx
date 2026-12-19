import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { BackLink } from "@/components/back-link";
import { DepartmentTag } from "@/components/department-tag";
import { EmptyState, PageHeader } from "@/components/page-header";
import { card, cardTd, cardTh, nameLink } from "@/components/ui";
import { getCurrentAdmin } from "@/lib/auth";
import { lastName } from "@/lib/names";
import { selectAll } from "@/lib/select-all";
import { createClient } from "@/lib/supabase/server";
import { loadDepartments } from "../data";
import { archiveDepartment, restoreDepartment, restoreDesignation } from "../actions";
import { AddDepartmentForm, AddDesignationForm, ArchiveButton, DeleteDepartmentButton, DepartmentColourPicker, DepartmentName, DesignationRow, RestoreButton } from "./controls";

export const metadata: Metadata = {
  title: "Departments · Example ERP",
};

export default function DepartmentsPage({ searchParams }: PageProps<"/employees/departments">) {
  return (
    <div className="mx-auto max-w-6xl">
      <BackLink href="/employees">Employees</BackLink>
      <PageHeader title="Departments" />
      <Suspense fallback={<div className={`${card} h-96`} />}>
        <Departments searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

// List and detail: the departments on the left, the chosen one (?department=<id>) on the right.
async function Departments({ searchParams }: Pick<PageProps<"/employees/departments">, "searchParams">) {
  const me = await getCurrentAdmin();
  if (!me.can("employees", "view")) {
    return <EmptyState title="You don't have access to Employees">Ask the Super Admin if you need it.</EmptyState>;
  }
  const canEdit = me.can("employees", "edit");
  const canArchive = me.can("employees", "delete");
  const canCreate = me.can("employees", "create");

  const supabase = await createClient();
  const [departments, staff, { data: designations }, { data: archivedDepartments }, chosen] = await Promise.all([
    loadDepartments(),
    selectAll((from, to) =>
      supabase.from("employees").select("department_id, job_designation_id, first_name, last_name, name_extension, status, archived_at").order("last_name").order("first_name").order("id").range(from, to),
    ),
    supabase.from("job_designations").select("id, name, department_id, archived_at, field_staff").order("name"),
    supabase.from("departments").select("id, name, colour").not("archived_at", "is", null).order("name"),
    searchParams.then((p) => p.department),
  ]);
  // Departments any employee belongs to, archived employees too: those can't be deleted (REC-1).
  const used = new Set<string>();
  // Who holds each job designation and how many work in each department: current staff only.
  const holders = new Map<string, Holder[]>();
  const headcount = new Map<string, number>();
  for (const s of staff.data) {
    if (!s.department_id) continue;
    used.add(s.department_id);
    if (s.archived_at || s.status === "separated") continue;
    headcount.set(s.department_id, (headcount.get(s.department_id) ?? 0) + 1);
    if (s.job_designation_id) holders.set(s.job_designation_id, [...(holders.get(s.job_designation_id) ?? []), { name: `${s.first_name} ${lastName(s)}`, initials: `${s.first_name[0] ?? ""}${s.last_name[0] ?? ""}` }]);
  }
  // Without the full employee list, offer no Delete.
  const unused = (id: string) => canArchive && !staff.error && !used.has(id);
  const d = departments.find((x) => x.id === chosen) ?? departments[0];

  return (
    <div className={`${card} grid md:grid-cols-[260px_1fr]`}>
      <nav aria-label="Departments" className="flex flex-col gap-0.5 border-b border-rule p-2 md:border-r md:border-b-0">
        {departments.map((x) => {
          const people = headcount.get(x.id) ?? 0;
          return (
            <Link
              key={x.id}
              href={`/employees/departments?department=${x.id}`}
              scroll={false}
              replace
              aria-current={x.id === d?.id ? "page" : undefined}
              className="flex min-h-11 items-center justify-between gap-2 rounded-md px-3 hover:bg-copy-2 aria-[current=page]:bg-mist aria-[current=page]:ring-1 aria-[current=page]:ring-rule aria-[current=page]:ring-inset"
            >
              <DepartmentTag name={x.name} colour={x.colour} />
              <span className="shrink-0 text-xs text-slate tabular-nums">{people}<span className="sr-only"> {people === 1 ? "employee" : "employees"}</span></span>
            </Link>
          );
        })}
        {canCreate ? <AddDepartmentForm /> : null}
        {archivedDepartments?.length ? (
          <details className="mt-3 px-3 pb-2">
            <summary className="cursor-pointer text-xs font-medium text-slate">Archived departments ({archivedDepartments.length})</summary>
            <ul className="mt-2 flex flex-col gap-2">
              {archivedDepartments.map((x) => (
                <li key={x.id} className="flex flex-wrap items-center gap-2">
                  <DepartmentTag name={x.name} colour={x.colour} />
                  {canArchive ? (
                    <>
                      <RestoreButton id={x.id} name={x.name} action={restoreDepartment} />
                      {unused(x.id) ? <DeleteDepartmentButton id={x.id} name={x.name} /> : null}
                    </>
                  ) : null}
                </li>
              ))}
            </ul>
          </details>
        ) : null}
      </nav>

      {d ? (
        <DepartmentDetail
          key={d.id}
          department={d}
          people={headcount.get(d.id) ?? 0}
          designations={(designations ?? []).filter((j) => j.department_id === d.id)}
          holders={holders}
          can={{ edit: canEdit, archive: canArchive, create: canCreate }}
        />
      ) : (
        <div className="p-5">
          <EmptyState title="No departments yet">{canCreate ? "Add the first one on the left." : "Ask the Super Admin to add one."}</EmptyState>
        </div>
      )}
    </div>
  );
}

function DepartmentDetail({
  department: d, people, designations, holders, can,
}: {
  department: { id: string; name: string; colour: string };
  people: number;
  designations: { id: string; name: string; archived_at: string | null; field_staff: boolean }[];
  holders: Map<string, Holder[]>;
  can: { edit: boolean; archive: boolean; create: boolean };
}) {
  const active = designations.filter((j) => !j.archived_at);
  const fieldStaff = active.filter((j) => j.field_staff).reduce((n, j) => n + (holders.get(j.id)?.length ?? 0), 0);
  const archived = designations.filter((j) => j.archived_at);
  return (
    <section aria-label={d.name} className="min-w-0 px-5 py-5">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <DepartmentName id={d.id} name={d.name} canEdit={can.edit}>
          {can.edit ? <DepartmentColourPicker id={d.id} colour={d.colour} /> : <DepartmentTag name={d.name} colour={d.colour} />}
        </DepartmentName>
      </div>
      <p className="mt-1 text-sm text-slate tabular-nums">
        {people} {people === 1 ? "employee" : "employees"} · {active.length} {active.length === 1 ? "job designation" : "job designations"}
      </p>

      <div className="mt-4 overflow-x-auto rounded-md border border-rule">
        <table className="w-full text-sm">
          <thead>
            <tr>
              <th className={cardTh}>Job designation</th>
              <th className={cardTh}>Held by</th>
              <th className={cardTh}>Field staff</th>
              {can.edit || can.archive ? <th className={cardTh}><span className="sr-only">Actions</span></th> : null}
            </tr>
          </thead>
          <tbody>
            {active.map((j) => (
              <DesignationRow key={j.id} id={j.id} name={j.name} heldBy={<HeldBy people={holders.get(j.id) ?? []} />} fieldStaff={j.field_staff} can={can} />
            ))}
            {active.length ? null : (
              <tr><td colSpan={can.edit || can.archive ? 4 : 3} className={`${cardTd} text-slate`}>No job designations yet.</td></tr>
            )}
          </tbody>
        </table>
      </div>
      {can.create ? <AddDesignationForm departmentId={d.id} /> : null}

      {archived.length ? (
        <div className="mt-6 flex flex-wrap items-center gap-2 text-sm text-slate">
          <span>Archived:</span>
          {archived.map((j) => (
            <span key={j.id} className="flex items-center gap-1">
              {j.name}
              {can.archive ? <RestoreButton id={j.id} name={j.name} action={restoreDesignation} /> : null}
            </span>
          ))}
        </div>
      ) : null}

      <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-rule pt-4 text-sm">
        <p className="text-slate tabular-nums">
          {fieldStaff} field staff · {people - fieldStaff} office
          {people ? <> · <Link href={`/employees?department=${encodeURIComponent(d.name)}`} className={nameLink}>See {people === 1 ? "the employee" : `all ${people} employees`}</Link></> : null}
        </p>
        {can.archive ? <ArchiveButton id={d.id} name={d.name} thing="department" action={archiveDepartment} /> : null}
      </div>
    </section>
  );
}

type Holder = { name: string; initials: string };

// Up to four initials, then "+n"; a click lists every name, and the count and first names are read out.
function HeldBy({ people }: { people: Holder[] }) {
  if (!people.length) return <span className="text-slate">Nobody yet</span>;
  const names = people.map((p) => p.name);
  const spoken = `${names.length} ${names.length === 1 ? "employee" : "employees"}: ${names.slice(0, 3).join(", ")}${names.length > 3 ? ` and ${names.length - 3} more` : ""}`;
  return (
    <details>
      <summary className="flex w-fit cursor-pointer list-none items-center rounded-md hover:opacity-80 [&::-webkit-details-marker]:hidden" title={names.join(", ")}>
        <span className="sr-only">{spoken}</span>
        <span aria-hidden="true" className="flex">
          {people.slice(0, 4).map((p, i) => (
            <span key={i} className="-ml-1.5 grid size-6 place-items-center rounded-full border-2 border-surface bg-tag-bg text-[10px] font-semibold text-tag-ink first:ml-0">
              {p.initials}
            </span>
          ))}
        </span>
        {names.length > 4 ? <span aria-hidden="true" className="ml-1.5 text-xs text-slate">+{names.length - 4}</span> : null}
      </summary>
      <p className="mt-1 max-w-64 text-xs whitespace-normal text-slate">{names.join(", ")}</p>
    </details>
  );
}
